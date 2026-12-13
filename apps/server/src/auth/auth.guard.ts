import {
  HttpStatus,
  Injectable,
  createParamDecorator,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { ApiError } from '../common/errors.js';
import { UsersService } from '../users/users.service.js';
import { InvalidTokenError, TokenService } from './token.service.js';

export interface AuthenticatedUser {
  readonly id: string;
  readonly displayName: string;
  readonly sessionId?: string;
}

interface AuthenticatedRequest {
  readonly headers: Readonly<Record<string, string | string[] | undefined>>;
  user?: AuthenticatedUser;
}

/** Requires `Authorization: Bearer <token>` for an active account. */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly tokens: TokenService,
    private readonly users: UsersService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const header = request.headers['authorization'];
    const match = typeof header === 'string' ? /^Bearer ([A-Za-z0-9._-]+)$/.exec(header) : null;
    if (!match?.[1]) throw new ApiError(HttpStatus.UNAUTHORIZED, 'auth.required');
    let claims: Awaited<ReturnType<TokenService['inspect']>>;
    try {
      claims = await this.tokens.inspect(match[1]);
    } catch (error) {
      if (error instanceof InvalidTokenError) throw new ApiError(HttpStatus.UNAUTHORIZED, 'auth.invalid');
      throw error;
    }
    const user = await this.users.findActive(claims.userId);
    if (!user) throw new ApiError(HttpStatus.UNAUTHORIZED, 'auth.invalid');
    request.user = claims.sessionId ? { ...user, sessionId: claims.sessionId } : user;
    return true;
  }
}

/** The authenticated user of a request protected by AuthGuard. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthenticatedUser => {
    const user = context.switchToHttp().getRequest<AuthenticatedRequest>().user;
    if (!user) throw new ApiError(HttpStatus.UNAUTHORIZED, 'auth.required');
    return user;
  },
);
