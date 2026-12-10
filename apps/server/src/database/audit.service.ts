import { Injectable, Logger } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from './prisma.service.js';

export interface AuditEntry {
  readonly action: string;
  readonly actorUserId?: string | null;
  readonly targetType?: string;
  readonly targetId?: string;
  /** Small, non-sensitive details only: never tokens, secrets or raw addresses. */
  readonly metadata?: Prisma.InputJsonObject;
}

/** Append-only audit trail for security-relevant actions (SECURITY.md). */
@Injectable()
export class AuditService {
  readonly #logger = new Logger('Audit');

  constructor(private readonly prisma: PrismaService) {}

  async record(entry: AuditEntry, transaction?: Prisma.TransactionClient): Promise<void> {
    const client = transaction ?? this.prisma;
    await client.auditLog.create({
      data: {
        action: entry.action,
        actorUserId: entry.actorUserId ?? null,
        targetType: entry.targetType ?? null,
        targetId: entry.targetId ?? null,
        metadata: entry.metadata ?? {},
      },
    });
    this.#logger.log(
      `${entry.action} actor=${entry.actorUserId ?? '-'} target=${entry.targetType ?? '-'}:${entry.targetId ?? '-'}`,
    );
  }
}
