ALTER TABLE "PurchaseRequisition"
ADD COLUMN "grnNo" TEXT,
ADD COLUMN "grnIssuedAt" TIMESTAMP(3),
ADD COLUMN "grnIssuedBy" TEXT;

CREATE UNIQUE INDEX "PurchaseRequisition_grnNo_key" ON "PurchaseRequisition"("grnNo");
