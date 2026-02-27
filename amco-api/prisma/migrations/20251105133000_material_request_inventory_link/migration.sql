ALTER TABLE "MaterialRequestItem"
ADD COLUMN IF NOT EXISTS "inventoryItemId" TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.table_constraints
    WHERE constraint_name = 'MaterialRequestItem_inventoryItemId_fkey'
      AND table_name = 'MaterialRequestItem'
  ) THEN
    ALTER TABLE "MaterialRequestItem"
    ADD CONSTRAINT "MaterialRequestItem_inventoryItemId_fkey"
    FOREIGN KEY ("inventoryItemId") REFERENCES "InventoryItem"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END
$$;

CREATE INDEX IF NOT EXISTS "MaterialRequestItem_inventory_idx"
ON "MaterialRequestItem"("inventoryItemId");
