DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_enum e
    JOIN pg_type t ON e.enumtypid = t.oid
    WHERE t.typname = 'PRStage' AND e.enumlabel = 'LogisticsManager'
  ) THEN
    ALTER TYPE "PRStage" ADD VALUE 'LogisticsManager';
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_enum e
    JOIN pg_type t ON e.enumtypid = t.oid
    WHERE t.typname = 'PRStage' AND e.enumlabel = 'FinanceOfficer'
  ) THEN
    ALTER TYPE "PRStage" ADD VALUE 'FinanceOfficer';
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_enum e
    JOIN pg_type t ON e.enumtypid = t.oid
    WHERE t.typname = 'PRStage' AND e.enumlabel = 'InventoryManager'
  ) THEN
    ALTER TYPE "PRStage" ADD VALUE 'InventoryManager';
  END IF;
END $$;
