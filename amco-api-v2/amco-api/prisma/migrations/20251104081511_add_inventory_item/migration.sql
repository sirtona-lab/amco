-- CreateTable
CREATE TABLE "InventoryItem" (
    "id" TEXT NOT NULL,
    "nameAm" TEXT NOT NULL,
    "nameEn" TEXT,
    "unitEn" TEXT NOT NULL,
    "unitAm" TEXT NOT NULL,
    "minQty" INTEGER,
    "openingQty" INTEGER,
    "stock" INTEGER,
    "location" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "InventoryItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "InventoryItem_nameAm_idx" ON "InventoryItem"("nameAm");
