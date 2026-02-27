import { Type } from 'class-transformer';
import { IsEnum, IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { ReturnNoteReason } from '../return-note.enums';

export class CreateReturnNoteDto {
  @IsString()
  itemDescription!: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0.0001)
  returnedQuantity!: number;

  @IsEnum(ReturnNoteReason)
  reason!: ReturnNoteReason;

  @IsString()
  requestorId!: string;

  @IsOptional()
  @IsString()
  purchaseOrderRef?: string | null;

  @IsOptional()
  @IsString()
  purchaseRequisitionId?: string | null;

  @IsOptional()
  @IsString()
  inventoryItemId?: string | null;

  @IsOptional()
  @IsString()
  notes?: string | null;
}
