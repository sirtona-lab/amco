-- CreateEnum
CREATE TYPE "InventoryLocation" AS ENUM ('STORE', 'WAREHOUSE_A', 'WAREHOUSE_B', 'SHOWROOM', 'RECEIVING');

-- AlterTable
ALTER TABLE "InventoryItem" ADD COLUMN     "locationEnum" "InventoryLocation";
