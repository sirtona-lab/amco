/*
  Warnings:

  - You are about to drop the column `status` on the `PurchaseRequisition` table. All the data in the column will be lost.
  - You are about to alter the column `estSubtotal` on the `PurchaseRequisition` table. The data in that column could be lost. The data in that column will be cast from `Decimal(18,2)` to `Decimal(12,2)`.
  - You are about to alter the column `actSubtotal` on the `PurchaseRequisition` table. The data in that column could be lost. The data in that column will be cast from `Decimal(18,2)` to `Decimal(12,2)`.
  - Added the required column `role` to the `User` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "Roles" AS ENUM ('Operations', 'StoreKeeper', 'LogisticsOfficer', 'PlantManager', 'ProcurementOfficer', 'DeputyCEO', 'CEO', 'FinanceBudget', 'FieldProcurement', 'FinancePayment', 'QualityAssurance');

-- CreateEnum
CREATE TYPE "PRStage" AS ENUM ('Draft', 'StoreKeeper', 'LogisticsOfficer', 'PlantManager', 'ProcurementOfficer', 'DeputyCEO', 'CEO', 'FinanceBudget', 'FieldProcurement', 'FinancePayment', 'QualityAssurance', 'GRN_Inventory', 'Rejected', 'ApprovedDone');

-- AlterTable
ALTER TABLE "PurchaseRequisition" DROP COLUMN "status",
ADD COLUMN     "createdById" TEXT,
ADD COLUMN     "roleId" TEXT,
ADD COLUMN     "stage" "PRStage" NOT NULL DEFAULT 'Draft',
ALTER COLUMN "estSubtotal" DROP NOT NULL,
ALTER COLUMN "estSubtotal" DROP DEFAULT,
ALTER COLUMN "estSubtotal" SET DATA TYPE DECIMAL(12,2),
ALTER COLUMN "actSubtotal" DROP NOT NULL,
ALTER COLUMN "actSubtotal" DROP DEFAULT,
ALTER COLUMN "actSubtotal" SET DATA TYPE DECIMAL(12,2);

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "role" "Roles" NOT NULL;

-- CreateTable
CREATE TABLE "PRApproval" (
    "id" TEXT NOT NULL,
    "prId" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "role" "Roles" NOT NULL,
    "action" TEXT NOT NULL,
    "comment" TEXT,
    "fromStage" "PRStage" NOT NULL,
    "toStage" "PRStage" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PRApproval_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "PurchaseRequisition" ADD CONSTRAINT "PurchaseRequisition_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "Role"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseRequisition" ADD CONSTRAINT "PurchaseRequisition_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PRApproval" ADD CONSTRAINT "PRApproval_prId_fkey" FOREIGN KEY ("prId") REFERENCES "PurchaseRequisition"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PRApproval" ADD CONSTRAINT "PRApproval_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
