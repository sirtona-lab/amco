-- Create enum for material request workflow
CREATE TYPE "MaterialRequestStage" AS ENUM (
  'Submitted',
  'StoreReviewed',
  'AwaitingLogistics',
  'AwaitingPlantApproval',
  'AwaitingProcurement',
  'Completed',
  'Cancelled'
);

-- Link Purchase Requisitions -> Material Requests
ALTER TABLE "PurchaseRequisition"
ADD COLUMN "mrId" TEXT;

-- Material Request header
CREATE TABLE "MaterialRequest" (
  "id" TEXT PRIMARY KEY,
  "refNo" TEXT NOT NULL UNIQUE,
  "site" TEXT NOT NULL,
  "requester" TEXT NOT NULL,
  "requesterRole" "Roles",
  "purpose" TEXT,
  "stage" "MaterialRequestStage" NOT NULL DEFAULT 'Submitted',
  "triageNote" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Material Request line items
CREATE TABLE "MaterialRequestItem" (
  "id" TEXT PRIMARY KEY,
  "mrId" TEXT NOT NULL REFERENCES "MaterialRequest"("id") ON DELETE CASCADE,
  "name" TEXT NOT NULL,
  "quantity" DECIMAL(18,3) NOT NULL,
  "unit" TEXT NOT NULL,
  "note" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Material Request approvals / history
CREATE TABLE "MaterialRequestApproval" (
  "id" TEXT PRIMARY KEY,
  "mrId" TEXT NOT NULL REFERENCES "MaterialRequest"("id") ON DELETE CASCADE,
  "role" "Roles" NOT NULL,
  "action" TEXT NOT NULL,
  "comment" TEXT,
  "fromStage" "MaterialRequestStage",
  "toStage" "MaterialRequestStage" NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX "MaterialRequestItem_mrId_idx" ON "MaterialRequestItem"("mrId");
CREATE INDEX "MaterialRequestApproval_mrId_idx" ON "MaterialRequestApproval"("mrId");

-- Foreign key from PR -> MR
ALTER TABLE "PurchaseRequisition"
ADD CONSTRAINT "PurchaseRequisition_mrId_fkey"
FOREIGN KEY ("mrId") REFERENCES "MaterialRequest"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
