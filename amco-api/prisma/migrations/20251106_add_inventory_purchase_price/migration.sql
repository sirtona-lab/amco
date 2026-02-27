ALTER TABLE "InventoryItem"
ADD COLUMN IF NOT EXISTS "lastPurchasePrice" DECIMAL(18,2);
