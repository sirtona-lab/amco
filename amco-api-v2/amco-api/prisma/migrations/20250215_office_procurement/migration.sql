-- Add new role value
ALTER TYPE "Roles" ADD VALUE IF NOT EXISTS 'OfficeManager';

-- Add new PR stage for office procurement
ALTER TYPE "PRStage" ADD VALUE IF NOT EXISTS 'OfficeProcurement';

-- Create workflow enum if missing
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'PRWorkflow') THEN
    CREATE TYPE "PRWorkflow" AS ENUM ('STANDARD', 'OFFICE');
  END IF;
END $$;

-- Ensure workflow column exists
ALTER TABLE "PurchaseRequisition"
  ADD COLUMN IF NOT EXISTS "workflow" "PRWorkflow" NOT NULL DEFAULT 'STANDARD';
