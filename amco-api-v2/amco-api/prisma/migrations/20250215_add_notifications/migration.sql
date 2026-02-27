-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('PR_STAGE', 'PR_REJECTED', 'GENERAL');

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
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
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Notification_recipientUserId_idx" ON "Notification"("recipientUserId");
CREATE INDEX "Notification_recipientRole_idx" ON "Notification"("recipientRole");

-- AddForeignKey
ALTER TABLE "Notification"
  ADD CONSTRAINT "Notification_prId_fkey"
  FOREIGN KEY ("prId") REFERENCES "PurchaseRequisition"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Notification"
  ADD CONSTRAINT "Notification_triggeredById_fkey"
  FOREIGN KEY ("triggeredById") REFERENCES "User"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
