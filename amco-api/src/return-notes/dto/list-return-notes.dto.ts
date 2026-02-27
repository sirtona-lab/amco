import { Type } from 'class-transformer';
import { IsDateString, IsEnum, IsOptional, IsString } from 'class-validator';
import { ReturnLogisticsLabel, ReturnNoteReason, ReturnNoteStatus } from '../return-note.enums';

export class ListReturnNotesDto {
  @IsOptional()
  @IsEnum(ReturnNoteStatus)
  status?: ReturnNoteStatus;

  @IsOptional()
  @IsEnum(ReturnNoteReason)
  reason?: ReturnNoteReason;

  @IsOptional()
  @IsEnum(ReturnLogisticsLabel)
  logisticsLabel?: ReturnLogisticsLabel;

  @IsOptional()
  @IsString()
  requestorId?: string;

  @IsOptional()
  @IsString()
  inventoryItemId?: string;

  @IsOptional()
  @IsString()
  q?: string;

  @IsOptional()
  @Type(() => Date)
  @IsDateString()
  startDate?: string;

  @IsOptional()
  @Type(() => Date)
  @IsDateString()
  endDate?: string;
}
