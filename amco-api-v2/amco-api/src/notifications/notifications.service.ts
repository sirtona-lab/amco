import { ForbiddenException, Injectable } from '@nestjs/common';
import {
  Notification,
  NotificationType,
  PRStage,
  Prisma,
  PurchaseRequisition,
  Roles,
} from '@prisma/client';
import { PrismaService } from '../prisma.service';
import { NotificationsGateway } from './notifications.gateway';
import { StageRole } from '../pr/workflow';

type AuthedUser = { id?: string; role?: Roles; site?: string };
type Recipient = { userId?: string | null; role?: Roles | null; site?: string | null };

@Injectable()
export class NotificationsService {
  private readonly schemaReady: Promise<void>;
  constructor(private prisma: PrismaService, private gateway: NotificationsGateway) {
    this.schemaReady = this.ensureSchema();
  }

  async listForUser(user: AuthedUser) {
    await this.schemaReady;
    const where = this.buildRecipientFilter(user);
    if (!where) return [];
    return this.prisma.notification.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async markRead(id: string, user: AuthedUser) {
    await this.schemaReady;
    const filter = this.buildRecipientFilter(user);
    if (!filter) throw new ForbiddenException('Missing identity');
    const notification = await this.prisma.notification.findFirst({
      where: { id, ...filter },
    });
    if (!notification) throw new ForbiddenException('Notification not available');
    if (notification.readAt) return notification;
    const updated = await this.prisma.notification.update({
      where: { id },
      data: { readAt: new Date() },
    });
    this.gateway.emitNotification(updated);
    return updated;
  }

  async markAllAsRead(user: AuthedUser) {
    await this.schemaReady;
    const filter = this.buildRecipientFilter(user);
    if (!filter) throw new ForbiddenException('Missing identity');
    const result = await this.prisma.notification.updateMany({
      where: filter,
      data: { readAt: new Date() },
    });
    return result;
  }

  async notifyPrStageChange(input: {
    pr: PurchaseRequisition;
    fromStage: PRStage;
    toStage: PRStage;
    action: 'approve' | 'reject';
    triggeredById?: string;
    triggeredByRole?: Roles;
  }) {
    await this.schemaReady;
    const { pr, fromStage, toStage, action, triggeredById, triggeredByRole } = input;
    const recipients: Recipient[] = [];
    if (pr.createdById) recipients.push({ userId: pr.createdById });
    const nextOwner = StageRole[toStage];
    if (nextOwner) recipients.push({ role: nextOwner });
    if (!recipients.length) return;

    const message =
      action === 'approve'
        ? `PR ${pr.refNo} advanced to ${this.prettyStage(toStage)}`
        : `PR ${pr.refNo} was sent back to ${this.prettyStage(toStage)}`;

    await this.createNotifications({
      prId: pr.id,
      type: action === 'reject' ? NotificationType.PR_REJECTED : NotificationType.PR_STAGE,
      title: `Purchase Request ${pr.refNo}`,
      message,
      triggeredById: triggeredById ?? null,
      recipients,
      meta: {
        prId: pr.id,
        refNo: pr.refNo,
        fromStage,
        toStage,
        action,
        triggeredByRole: triggeredByRole ?? null,
      },
    });
  }

  async createNotifications(input: {
    prId?: string | null;
    type?: NotificationType;
    title?: string | null;
    message: string;
    triggeredById?: string | null;
    recipients: Recipient[];
    meta?: Prisma.JsonValue;
  }): Promise<Notification[]> {
    await this.schemaReady;
    const rows = this.dedupeRecipients(input.recipients)
      .map((recipient) => ({
        type: input.type ?? NotificationType.GENERAL,
        title: input.title ?? null,
        message: input.message,
        prId: input.prId ?? null,
        triggeredById: input.triggeredById ?? null,
        recipientUserId: recipient.userId ?? null,
        recipientRole: recipient.role ?? null,
        recipientSite: recipient.site ?? null,
        meta: input.meta ?? Prisma.JsonNull,
      }))
      .filter((row) => row.recipientUserId || row.recipientRole);

    if (!rows.length) return [];

    const created: Notification[] = [];
    for (const data of rows) {
      const record = await this.prisma.notification.create({ data });
      created.push(record);
      this.gateway.emitNotification(record);
    }
    return created;
  }

  private async ensureSchema(): Promise<void> {
    // Best-effort DDL to keep environments in sync even if migration wasn't applied.
    await this.prisma.$executeRawUnsafe(`
      DO $$ BEGIN
        CREATE TYPE "NotificationType" AS ENUM ('PR_STAGE', 'PR_REJECTED', 'GENERAL');
      EXCEPTION
        WHEN duplicate_object THEN NULL;
      END $$;
    `);

    // Notifications can be read before PRService warms the schema, so ensure newer Roles exist.
    for (const label of ['OfficeManager', 'InventoryManager', 'LogisticsManager']) {
      await this.prisma.$executeRawUnsafe(`
        DO $$ BEGIN
          IF NOT EXISTS (
            SELECT 1
            FROM pg_enum e
            JOIN pg_type t ON e.enumtypid = t.oid
            WHERE t.typname = 'Roles' AND e.enumlabel = '${label}'
          ) THEN
            ALTER TYPE "Roles" ADD VALUE '${label}';
          END IF;
        EXCEPTION
          WHEN duplicate_object THEN NULL;
        END $$;
      `);
    }

    await this.prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "Notification" (
        "id" TEXT PRIMARY KEY,
        "type" "NotificationType" NOT NULL DEFAULT 'PR_STAGE',
        "title" TEXT,
        "message" TEXT NOT NULL,
        "prId" TEXT,
        "triggeredById" TEXT,
        "recipientUserId" TEXT,
        "recipientRole" "Roles",
        "recipientSite" TEXT,
        "meta" JSONB,
        "readAt" TIMESTAMP(3),
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await this.prisma.$executeRawUnsafe(`
      CREATE INDEX IF NOT EXISTS "Notification_recipientUserId_idx" ON "Notification"("recipientUserId");
    `);
    await this.prisma.$executeRawUnsafe(`
      CREATE INDEX IF NOT EXISTS "Notification_recipientRole_idx" ON "Notification"("recipientRole");
    `);

    await this.prisma.$executeRawUnsafe(`
      DO $$ BEGIN
        ALTER TABLE "Notification"
          ADD CONSTRAINT "Notification_prId_fkey"
          FOREIGN KEY ("prId") REFERENCES "PurchaseRequisition"("id") ON DELETE CASCADE ON UPDATE CASCADE;
      EXCEPTION
        WHEN duplicate_object THEN NULL;
      END $$;
    `);

    await this.prisma.$executeRawUnsafe(`
      DO $$ BEGIN
        ALTER TABLE "Notification"
          ADD CONSTRAINT "Notification_triggeredById_fkey"
          FOREIGN KEY ("triggeredById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
      EXCEPTION
        WHEN duplicate_object THEN NULL;
      END $$;
    `);
  }

  private dedupeRecipients(recipients: Recipient[]): Recipient[] {
    const seen = new Set<string>();
    const result: Recipient[] = [];
    for (const rec of recipients) {
      const key = `${rec.userId ?? '-'}|${rec.role ?? '-'}`;
      if (seen.has(key)) continue;
      seen.add(key);
      result.push(rec);
    }
    return result;
  }

  private buildRecipientFilter(user: AuthedUser): Prisma.NotificationWhereInput | null {
    const clauses: Prisma.NotificationWhereInput[] = [];
    if (user.id) clauses.push({ recipientUserId: user.id });
    if (user.role) clauses.push({ recipientRole: user.role });
    if (!clauses.length) return null;
    if (clauses.length === 1) return clauses[0];
    return { OR: clauses };
  }

  private prettyStage(stage: PRStage) {
    return stage.replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2');
  }
}
