-- Add Finance & Admin review stage after Field Procurement
ALTER TYPE "PRStage" ADD VALUE IF NOT EXISTS 'FinanceAdminReview';
