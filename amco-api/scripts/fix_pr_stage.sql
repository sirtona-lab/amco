-- Normalize Purchase Requisition stage values after removing PlantManager/ProcurementOfficer
UPDATE "PurchaseRequisition"
SET "stage" = 'LogisticsOfficer'
WHERE "stage" IN ('PlantManager', 'ProcurementOfficer');

UPDATE "PRApproval"
SET "fromStage" = 'LogisticsOfficer'
WHERE "fromStage" IN ('PlantManager', 'ProcurementOfficer');

UPDATE "PRApproval"
SET "toStage" = 'LogisticsOfficer'
WHERE "toStage" IN ('PlantManager', 'ProcurementOfficer');

