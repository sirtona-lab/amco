-- CreateTable
CREATE TABLE "InventoryMovement" (
    "id" TEXT NOT NULL,
    "itemId" TEXT,
    "date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "type" TEXT NOT NULL,
    "department" TEXT,
    "reference" TEXT,
    "sku" TEXT,
    "name" TEXT NOT NULL,
    "bin" TEXT,
    "qtyIn" DECIMAL(18,3),
    "qtyOut" DECIMAL(18,3),
    "balance" DECIMAL(18,3),
    "status" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "InventoryMovement_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "InventoryMovement_date_idx" ON "InventoryMovement"("date");
CREATE INDEX "InventoryMovement_itemId_idx" ON "InventoryMovement"("itemId");

-- AddForeignKey (conditionally, so shadow DB without InventoryItem won't fail)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'InventoryItem'
  ) THEN
    ALTER TABLE "InventoryMovement"
      ADD CONSTRAINT "InventoryMovement_itemId_fkey"
      FOREIGN KEY ("itemId") REFERENCES "InventoryItem"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
