import { createHash, randomBytes } from 'node:crypto';
import { Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { ApiError } from '../common/errors.js';
import { APP_CONFIG, type AppConfig } from '../config/config.js';
import { AuditService } from '../database/audit.service.js';
import { PrismaService } from '../database/prisma.service.js';
import { Prisma } from '../generated/prisma/client.js';
import { AccountLimits } from './account-limits.js';
import { hashPassword, matchesPassword } from './password.js';
import { ResetMailer } from './reset-mailer.js';
import { SessionEvents } from './session-events.js';
import { TokenService } from './token.service.js';

const opaque = () => randomBytes(32).toString('base64url');
const digest = (value: string) => createHash('sha256').update(value).digest('hex');
const invalid = () => new ApiError(401, 'auth.invalid');
const active = { status: 'active', deletedAt: null } as const;
export const FAMILY_MS = 30 * 24 * 3600 * 1000;
// All credential/session mutations for a user serialize here. Never hold a DB connection during a KDF or mail handoff.
async function lock(tx: Prisma.TransactionClient, userId: string) {
  await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId}::uuid FOR UPDATE`;
  await tx.$queryRaw`SELECT user_id FROM email_credentials WHERE user_id = ${userId}::uuid FOR UPDATE`;
}
@Injectable()
export class AccountsService implements OnModuleDestroy {
  private readonly pending = new Set<Promise<void>>();
  private readonly logger = new Logger('AccountRecovery');
  constructor(
    private readonly db: PrismaService,
    private readonly limits: AccountLimits,
    private readonly tokens: TokenService,
    private readonly events: SessionEvents,
    private readonly audit: AuditService,
    private readonly mail: ResetMailer,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  private minimum(): number {
    const min = this.config.auth.verifiedAccounts ? 15 : this.config.auth.sandboxMin;
    if (min === undefined) throw new ApiError(503, 'auth.unavailable');
    return min;
  }
  private checkNew(password: string) {
    if ([...password].length < this.minimum()) throw new ApiError(400, 'auth.password-policy');
  }
  async register(ip: string, email: string, password: string, displayName: string) {
    this.checkNew(password);
    await this.limits.take('register:ip', ip, 12, 600);
    if (this.config.auth.verifiedAccounts) await this.limits.take('verification:email', email, 3, 600);
    const passwordHash = await hashPassword(password);
    try {
      await this.db.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: {
            kind: 'registered',
            profile: { create: { displayName } },
            credential: { create: { email, passwordHash } },
          },
          select: { id: true },
        });
        await this.audit.record({ action: 'auth.registered', actorUserId: user.id }, tx);
      });
    } catch (error) {
      // Unique email is the only caller-controlled unique key. Never replace an existing credential.
      if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')) throw error;
    }
    if (this.config.auth.verifiedAccounts) this.enqueue(() => this.deliverVerification(email));
  }
  private eligibleCredential() {
    return this.config.auth.verifiedAccounts ? { emailVerifiedAt: { not: null } } : {};
  }
  async login(ip: string, email: string, password: string) {
    this.minimum();
    await this.limits.take('login:ip', ip, 60, 60);
    await this.limits.take('login:email', email, 8, 60);
    const cred = await this.db.emailCredential.findFirst({
      where: { email, user: active, ...this.eligibleCredential() },
    });
    const match = await matchesPassword(password, cred?.passwordHash);
    if (!cred || !match) throw invalid();
    const refresh = opaque();
    const session = await this.db.$transaction(async (tx) => {
      await lock(tx, cred.userId);
      // A reset or suspension may have committed while we were hashing.
      if (
        !(await tx.emailCredential.findFirst({
          where: {
            userId: cred.userId,
            passwordHash: cred.passwordHash,
            user: active,
            ...this.eligibleCredential(),
          },
          select: { userId: true },
        }))
      )
        throw invalid();
      const family = await tx.authSession.create({
        data: {
          userId: cred.userId,
          expiresAt: new Date(Date.now() + FAMILY_MS),
          tokens: { create: { digest: digest(refresh) } },
        },
      });
      await this.audit.record({ action: 'auth.login', actorUserId: cred.userId }, tx);
      return family;
    });
    return { ...(await this.tokens.issue(cred.userId, session.id)), refresh, userId: cred.userId };
  }
  async session(ip: string, raw: string, logout: boolean) {
    this.minimum();
    await this.limits.take('session:ip', ip, 120, 60);
    const key = digest(raw);
    const grant = await this.db.refreshGrant.findUnique({
      where: { digest: key },
      include: { session: true },
    });
    if (!grant) throw invalid();
    const { id, userId } = grant.session;
    const next = opaque();
    const result = await this.db.$transaction(async (tx) => {
      await lock(tx, userId);
      const current = await tx.refreshGrant.findFirst({
        where: {
          digest: key,
          session: {
            revokedAt: null,
            expiresAt: { gt: new Date() },
            user: { ...active, credential: this.eligibleCredential() },
          },
        },
      });
      if (!current) return 'invalid';
      if (logout || current.consumedAt) {
        await tx.authSession.update({ where: { id }, data: { revokedAt: new Date() } });
        await this.audit.record(
          { action: current.consumedAt ? 'auth.refresh.reuse' : 'auth.logout', actorUserId: userId },
          tx,
        );
        return 'revoked';
      }
      await tx.refreshGrant.update({ where: { digest: key }, data: { consumedAt: new Date() } });
      await tx.refreshGrant.create({ data: { digest: digest(next), sessionId: id } });
      return 'rotated';
    });
    if (result === 'revoked') this.events.revoked(`auth:session:${id}`);
    if (result === 'revoked' && logout) return null;
    if (result !== 'rotated') throw invalid();
    return { ...(await this.tokens.issue(userId, id)), refresh: next, userId };
  }
  async revokeAll(userId: string) {
    this.minimum();
    await this.db.$transaction(async (tx) => {
      await lock(tx, userId);
      if (!(await tx.emailCredential.findUnique({ where: { userId }, select: { userId: true } }))) {
        throw new ApiError(403, 'forbidden');
      }
      await tx.authSession.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await this.audit.record({ action: 'auth.logout.all', actorUserId: userId }, tx);
    });
    this.events.revoked(`auth:user:${userId}`);
  }
  async revokeDevice(userId: string, sessionId: string) {
    await this.db.$transaction(async (tx) => {
      await lock(tx, userId);
      const changed = await tx.authSession.updateMany({
        where: { userId, id: sessionId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      if (!changed.count) throw new ApiError(404, 'auth.session-not-found');
      await this.audit.record({ action: 'auth.device.revoked', actorUserId: userId }, tx);
    });
    this.events.revoked(`auth:session:${sessionId}`);
  }
  async erase(ip: string, userId: string, password: string) {
    await this.limits.take('erase:ip', ip, 12, 600);
    await this.limits.take('erase:user', userId, 4, 600);
    const cred = await this.db.emailCredential.findFirst({
      where: { userId, user: active },
      select: { passwordHash: true },
    });
    if (!cred || !(await matchesPassword(password, cred.passwordHash))) throw invalid();
    await this.db.$transaction(
      async (tx) => {
        await lock(tx, userId);
        if (
          !(await tx.emailCredential.count({
            where: { userId, passwordHash: cred.passwordHash, user: active },
          }))
        ) {
          throw invalid();
        }
        const busy = await tx.roomMember.count({
          where: {
            userId,
            leftAt: null,
            room: { OR: [{ status: 'in_game' }, { status: 'open', expiresAt: { gt: new Date() } }] },
          },
        });
        if (busy || (await tx.gamePlayer.count({ where: { userId, session: { status: 'active' } } }))) {
          throw new ApiError(409, 'account.leave-first');
        }
        const now = new Date();
        await tx.user.update({
          where: { id: userId },
          data: { status: 'deleted', deletedAt: now, lastSeenAt: null },
        });
        await tx.emailCredential.delete({ where: { userId } });
        await tx.authSession.deleteMany({ where: { userId } });
        await tx.userProfile.deleteMany({ where: { userId } });
        await tx.friendship.deleteMany({ where: { OR: [{ lowId: userId }, { highId: userId }] } });
        await tx.userBlock.deleteMany({ where: { OR: [{ blockerId: userId }, { blockedId: userId }] } });
        await tx.roomPermission.deleteMany({ where: { userId } });
        await tx.notification.deleteMany({ where: { OR: [{ ownerId: userId }, { actorId: userId }] } });
        await tx.roomMember.deleteMany({ where: { userId } });
        await tx.rating.deleteMany({ where: { userId } });
        // Seat, outcome, action order and game-state hash are unchanged. Match participants do not
        // carry account identity inside engine state. Rewrite only the server snapshot player list.
        await tx.$executeRaw`
        UPDATE game_sessions AS s
           SET checkpoint = jsonb_set(s.checkpoint, '{snapshot,players}', (
             SELECT jsonb_agg(CASE WHEN p.player->>'ref' = ${userId}
                          THEN p.player || jsonb_build_object('displayName', '—', 'ref', 'deleted:' || (p.player->>'seat'))
                          ELSE p.player END ORDER BY p.n)
               FROM jsonb_array_elements(s.checkpoint #> '{snapshot,players}') WITH ORDINALITY AS p(player,n)
           ))
         WHERE s.id IN (SELECT session_id FROM game_players WHERE user_id = ${userId}::uuid)`;
        await tx.gamePlayer.updateMany({ where: { userId }, data: { userId: null, displayName: '—' } });
        await this.audit.record({ action: 'auth.account.deleted', actorUserId: userId }, tx);
      },
      { maxWait: 5000, timeout: 30000 },
    );
    this.events.revoked(`auth:user:${userId}`);
  }
  async requestReset(ip: string, email: string) {
    this.minimum();
    await this.limits.take('forgot:ip', ip, 20, 600);
    await this.limits.take('forgot:email', email, 3, 600);
    if (!this.mail.configured) throw new ApiError(503, 'auth.mail-unavailable');
    this.enqueue(() => this.deliverReset(email));
  }
  private enqueue(work: () => Promise<void>) {
    if (this.pending.size >= 8) throw new ApiError(503, 'auth.busy');
    // Queue both known and unknown addresses. Do not expose delivery timing or mailbox existence.
    const task = work()
      .catch(() => this.logger.error('Recovery handoff failed'))
      .finally(() => this.pending.delete(task));
    this.pending.add(task);
  }
  async onModuleDestroy() {
    await Promise.allSettled(this.pending);
  }
  async requestVerification(ip: string, email: string) {
    if (!this.config.auth.verifiedAccounts) throw new ApiError(503, 'auth.unavailable');
    await this.limits.take('verification:ip', ip, 20, 600);
    await this.limits.take('verification:email', email, 3, 600);
    this.enqueue(() => this.deliverVerification(email));
  }
  private async deliverVerification(email: string) {
    const code = opaque();
    const key = digest(code);
    const changed = await this.db.emailCredential.updateMany({
      where: { email, emailVerifiedAt: null, user: active },
      data: { verificationHash: key, verificationExpiresAt: new Date(Date.now() + 900_000) },
    });
    if (!changed.count) return;
    try {
      await this.mail.send(email, code, 'verify');
    } catch (error) {
      await this.db.emailCredential.updateMany({
        where: { email, verificationHash: key },
        data: { verificationHash: null, verificationExpiresAt: null },
      });
      throw error;
    }
  }
  /** Mailbox possession binds a password chosen by the recipient, never a pre-claimed password. */
  async verifyEmail(ip: string, code: string, password: string) {
    if (!this.config.auth.verifiedAccounts) throw new ApiError(503, 'auth.unavailable');
    this.checkNew(password);
    await this.limits.take('verify:ip', ip, 30, 600);
    const key = digest(code);
    const where = () => ({
      verificationHash: key,
      verificationExpiresAt: { gt: new Date() },
      emailVerifiedAt: null,
      user: active,
    });
    const cred = await this.db.emailCredential.findFirst({ where: where(), select: { userId: true } });
    if (!cred) throw invalid();
    const passwordHash = await hashPassword(password);
    await this.db.$transaction(async (tx) => {
      await lock(tx, cred.userId);
      const changed = await tx.emailCredential.updateMany({
        where: { userId: cred.userId, ...where() },
        data: {
          emailVerifiedAt: new Date(),
          passwordHash,
          verificationHash: null,
          verificationExpiresAt: null,
          resetHash: null,
          resetExpiresAt: null,
        },
      });
      if (!changed.count) throw invalid();
      await tx.authSession.updateMany({
        where: { userId: cred.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await this.audit.record({ action: 'auth.email.verified', actorUserId: cred.userId }, tx);
    });
    this.events.revoked(`auth:user:${cred.userId}`);
  }
  private async deliverReset(email: string) {
    const code = opaque();
    const key = digest(code);
    const updated = await this.db.emailCredential.updateMany({
      where: { email, user: active },
      data: { resetHash: key, resetExpiresAt: new Date(Date.now() + 900_000) },
    });
    if (!updated.count) return;
    try {
      await this.mail.send(email, code);
    } catch (error) {
      await this.db.emailCredential.updateMany({
        where: { email, resetHash: key },
        data: { resetHash: null, resetExpiresAt: null },
      });
      throw error;
    }
  }
  async reset(ip: string, code: string, password: string) {
    this.checkNew(password);
    await this.limits.take('reset:ip', ip, 30, 600);
    const key = digest(code);
    const where = () => ({ resetHash: key, resetExpiresAt: { gt: new Date() }, user: active });
    const candidate = await this.db.emailCredential.findFirst({ where: where(), select: { userId: true } });
    if (!candidate) throw invalid();
    const passwordHash = await hashPassword(password);
    const userId = candidate.userId;
    await this.db.$transaction(async (tx) => {
      await lock(tx, userId);
      const changed = await tx.emailCredential.updateMany({
        where: { userId, ...where() },
        data: { passwordHash, resetHash: null, resetExpiresAt: null },
      });
      if (!changed.count) throw invalid();
      await tx.authSession.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await this.audit.record({ action: 'auth.password.reset', actorUserId: userId }, tx);
    });
    this.events.revoked(`auth:user:${userId}`);
  }
}
