ALTER TABLE "PRLine" ADD COLUMN IF NOT EXISTS "inventoryItemId" TEXT;

DO $$
BEGIN
  ALTER TABLE "PRLine"
    ADD CONSTRAINT "PRLine_inventoryItemId_fkey"
    FOREIGN KEY ("inventoryItemId") REFERENCES "InventoryItem"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS "PRLine_inventoryItemId_idx" ON "PRLine"("inventoryItemId");
