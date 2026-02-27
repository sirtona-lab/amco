DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_enum e
    JOIN pg_type t ON e.enumtypid = t.oid
    WHERE t.typname = 'InventoryLocation' AND e.enumlabel = 'OFFICE'
  ) THEN
    ALTER TYPE "InventoryLocation" ADD VALUE 'OFFICE';
  END IF;
END $$;
