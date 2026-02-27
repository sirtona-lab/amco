-- Create table for vendor-specific payment slips per PR
CREATE TABLE "PaymentSlip" (
  "id" TEXT PRIMARY KEY,
  "prId" TEXT NOT NULL,
  "vendorId" TEXT NOT NULL,
  "filename" TEXT NOT NULL,
  "original" TEXT NOT NULL,
  "mimeType" TEXT NOT NULL,
  "size" INTEGER NOT NULL,
  "url" TEXT NOT NULL,
  "caption" TEXT,
  "createdById" TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "PaymentSlip_prId_fkey" FOREIGN KEY ("prId") REFERENCES "PurchaseRequisition"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "PaymentSlip_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "PaymentSlip_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- Ensure one slip per vendor per PR
CREATE UNIQUE INDEX "PaymentSlip_prId_vendorId_key" ON "PaymentSlip"("prId", "vendorId");

-- Helpful index for vendor lookups
CREATE INDEX "PaymentSlip_vendorId_idx" ON "PaymentSlip"("vendorId");
