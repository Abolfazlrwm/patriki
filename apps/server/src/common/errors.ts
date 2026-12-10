import { HttpException, type HttpStatus } from '@nestjs/common';

/** Every error response has this shape. `error` is a stable code; `message` is safe to show. */
export interface ErrorBody {
  readonly error: string;
  readonly message?: string;
}

/** An HTTP error with a stable machine-readable code. */
export class ApiError extends HttpException {
  constructor(status: HttpStatus, code: string, message?: string) {
    super(message === undefined ? { error: code } : { error: code, message }, status);
  }
}
