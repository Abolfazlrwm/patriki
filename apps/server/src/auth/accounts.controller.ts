import {
  Body,
  Controller,
  Headers,
  HttpCode,
  Param,
  Post,
  Req,
  Res,
  UseGuards,
  Header,
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { displayNameSchema } from '@patriki/protocol';
import { z } from 'zod';
import { clientAddress } from '../common/client-address.js';
import { ApiError } from '../common/errors.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { AuthGuard, CurrentUser, type AuthenticatedUser } from './auth.guard.js';
import { AccountsService, FAMILY_MS } from './accounts.service.js';

const email = z
  .string()
  .trim()
  .max(254)
  .regex(/^[\x21-\x7e]+$/)
  .pipe(z.email())
  .transform((s) => s.toLowerCase());
// Passwords are exact Unicode strings (no folding, trimming or truncation).
const password = z
  .string()
  .min(1)
  .max(512)
  .refine((s) => Buffer.byteLength(s, 'utf8') <= 512);
const login = z.object({ email, password }).strict();
const register = login.extend({ displayName: displayNameSchema });
const forgot = z.object({ email }).strict();
const code = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
const reset = z.object({ code, password }).strict();
const cookieName = '__Host-patriki-refresh';
interface Response {
  setHeader(name: string, value: string): void;
}
function cookie(res: Response, value: string) {
  res.setHeader(
    'Set-Cookie',
    `${cookieName}=${value}; Path=/; Max-Age=${value ? FAMILY_MS / 1000 : 0}; HttpOnly; Secure; SameSite=Strict`,
  );
}
function cookieToken(header?: string): string {
  const matches = (header ?? '')
    .split(';')
    .map((s) => s.trim())
    .filter((s) => s.startsWith(`${cookieName}=`));
  const value = matches[0]?.slice(cookieName.length + 1);
  if (matches.length !== 1 || !code.safeParse(value).success || !value)
    throw new ApiError(401, 'auth.invalid');
  return value;
}
/** Cross-origin forms cannot supply this header; no credentialed cross-origin CORS is enabled. */
@Injectable()
export class AccountRequestGuard implements CanActivate {
  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest<{ headers: Record<string, unknown> }>();
    if (req.headers['x-patriki-client'] !== 'web') throw new ApiError(403, 'forbidden');
    return true;
  }
}
@Controller('auth')
@UseGuards(AccountRequestGuard)
export class AccountsController {
  constructor(private readonly accounts: AccountsService) {}
  @Post('register')
  @HttpCode(202)
  async register(@Req() req: { ip?: string }, @Body(new ZodPipe(register)) body: z.output<typeof register>) {
    await this.accounts.register(clientAddress(req), body.email, body.password, body.displayName);
  }
  @Post('login')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async login(
    @Req() req: { ip?: string },
    @Body(new ZodPipe(login)) body: z.output<typeof login>,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { refresh, ...access } = await this.accounts.login(clientAddress(req), body.email, body.password);
    cookie(res, refresh);
    return access;
  }
  @Post('session/refresh')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async refresh(
    @Req() req: { ip?: string },
    @Headers('cookie') header: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    const session = await this.accounts.session(clientAddress(req), cookieToken(header), false);
    if (!session) throw new ApiError(401, 'auth.invalid');
    const { refresh, ...access } = session;
    cookie(res, refresh);
    return access;
  }
  @Post('session/logout')
  @HttpCode(204)
  async logout(
    @Req() req: { ip?: string },
    @Headers('cookie') header: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    try {
      await this.accounts.session(clientAddress(req), cookieToken(header), true);
    } catch (error) {
      if (!(error instanceof ApiError && error.getStatus() === 401)) throw error;
    }
    cookie(res, '');
  }
  @Post('session/revoke-all')
  @UseGuards(AuthGuard)
  @HttpCode(204)
  async revokeAll(@CurrentUser() user: AuthenticatedUser, @Res({ passthrough: true }) res: Response) {
    await this.accounts.revokeAll(user.id);
    cookie(res, '');
  }
  @Post('session/:id/revoke')
  @UseGuards(AuthGuard)
  @HttpCode(204)
  async revokeDevice(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ZodPipe(z.uuid())) id: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (!user.sessionId) throw new ApiError(403, 'forbidden');
    await this.accounts.revokeDevice(user.id, id);
    if (id === user.sessionId) cookie(res, '');
  }
  @Post('account/delete')
  @UseGuards(AuthGuard)
  @HttpCode(204)
  async erase(
    @Req() req: { ip?: string },
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodPipe(z.object({ password, confirm: z.literal(true) }).strict()))
    body: { password: string; confirm: true },
    @Res({ passthrough: true }) res: Response,
  ) {
    if (!user.sessionId) throw new ApiError(403, 'forbidden');
    await this.accounts.erase(clientAddress(req), user.id, body.password);
    cookie(res, '');
  }
  @Post('email/request')
  @HttpCode(202)
  async requestVerification(
    @Req() req: { ip?: string },
    @Body(new ZodPipe(forgot)) body: z.output<typeof forgot>,
  ) {
    await this.accounts.requestVerification(clientAddress(req), body.email);
  }
  @Post('email/verify')
  @HttpCode(204)
  async verifyEmail(@Req() req: { ip?: string }, @Body(new ZodPipe(reset)) body: z.output<typeof reset>) {
    await this.accounts.verifyEmail(clientAddress(req), body.code, body.password);
  }
  @Post('password/forgot')
  @HttpCode(202)
  async forgot(@Req() req: { ip?: string }, @Body(new ZodPipe(forgot)) body: z.output<typeof forgot>) {
    await this.accounts.requestReset(clientAddress(req), body.email);
  }
  @Post('password/reset')
  @HttpCode(204)
  async reset(@Req() req: { ip?: string }, @Body(new ZodPipe(reset)) body: z.output<typeof reset>) {
    await this.accounts.reset(clientAddress(req), body.code, body.password);
  }
}
