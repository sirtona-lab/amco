ALTER TABLE "PurchaseRequisition"
ADD COLUMN "sivNo" TEXT,
ADD COLUMN "sivIssuedAt" TIMESTAMP(3),
ADD COLUMN "sivIssuedBy" TEXT;

CREATE UNIQUE INDEX "PurchaseRequisition_sivNo_key" ON "PurchaseRequisition"("sivNo");
