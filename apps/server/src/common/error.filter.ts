import { Catch, HttpException, Logger, type ArgumentsHost, type ExceptionFilter } from '@nestjs/common';
import { ApiError, type ErrorBody } from './errors.js';

interface HttpResponse {
  status(code: number): HttpResponse;
  json(body: unknown): void;
  readonly headersSent: boolean;
}

const CODES: Readonly<Record<number, string>> = {
  400: 'request.invalid',
  401: 'auth.required',
  403: 'forbidden',
  404: 'not-found',
  405: 'method-not-allowed',
  409: 'conflict',
  413: 'request.too-large',
  415: 'request.unsupported-media-type',
  429: 'rate-limited',
};

/**
 * Turns every HTTP error into `{ error, message? }`. Unexpected errors become a bare 500 with
 * code `internal`: neither logs nor responses include SQL, request bodies or driver diagnostics.
 */
@Catch()
export class ErrorFilter implements ExceptionFilter {
  readonly #logger = new Logger('HTTP');

  catch(exception: unknown, host: ArgumentsHost): void {
    if (host.getType() !== 'http') {
      this.#logger.error(
        'Unhandled non-HTTP exception',
        exception instanceof Error ? exception.stack : String(exception),
      );
      return;
    }
    const response = host.switchToHttp().getResponse<HttpResponse>();
    if (response.headersSent) return;
    const status = statusOf(exception);
    if (status >= 500) this.#logger.error(`Request failed (${status})`); // Driver diagnostics can contain credential inputs.
    response.status(status).json(bodyOf(exception, status));
  }
}

function statusOf(exception: unknown): number {
  if (exception instanceof HttpException) return exception.getStatus();
  // Errors raised by Express middleware (for example body-parser) carry a status of their own.
  const status = (exception as { status?: unknown } | null)?.status;
  return typeof status === 'number' && status >= 400 && status < 500 ? status : 500;
}

function bodyOf(exception: unknown, status: number): ErrorBody {
  if (exception instanceof ApiError && status === 503)
    return { error: (exception.getResponse() as ErrorBody).error };
  if (status >= 500) return { error: 'internal' };
  if (exception instanceof HttpException) {
    const payload = exception.getResponse();
    if (
      typeof payload === 'object' &&
      payload !== null &&
      typeof (payload as { error?: unknown }).error === 'string'
    ) {
      const { error, message } = payload as { error: string; message?: unknown };
      // Nest's built-in exceptions put the HTTP reason phrase in `error`; prefer stable codes.
      if (/^[a-z][a-z0-9.-]*$/.test(error))
        return typeof message === 'string' ? { error, message } : { error };
    }
  }
  return { error: CODES[status] ?? 'request.failed' };
}
