-- CreateTable
CREATE TABLE "ItemCodeRule" (
    "id" TEXT NOT NULL,
    "entity" TEXT NOT NULL DEFAULT 'inventoryItem',
    "pattern" TEXT NOT NULL,
    "nextSeq" INTEGER NOT NULL DEFAULT 1,
    "pad" INTEGER NOT NULL DEFAULT 1,
    "resetPolicy" TEXT NOT NULL DEFAULT 'never',
    "lastResetDate" TIMESTAMP(3),
    "prefix" TEXT,

    CONSTRAINT "ItemCodeRule_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ItemCodeRule_entity_key" ON "ItemCodeRule"("entity");
