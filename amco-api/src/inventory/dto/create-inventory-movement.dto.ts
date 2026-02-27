import { Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

const MOVE_TYPES = ['Issue', 'Receipt', 'Return', 'Adjust'] as const;
const MOVE_STATUSES = ['Pending', 'Posted', 'Voided'] as const;
const DEPARTMENTS = ['Operation', 'Office'] as const;

export type MoveType = (typeof MOVE_TYPES)[number];
export type MoveStatus = (typeof MOVE_STATUSES)[number];
export type MoveDepartment = (typeof DEPARTMENTS)[number];

export class CreateInventoryMovementDto {
  @IsOptional()
  @IsString()
  itemId?: string;

  @IsOptional()
  @IsDateString()
  date?: string;

  @IsString()
  @MaxLength(32)
  type!: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  department?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  reference?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  sku?: string;

  @IsString()
  @MaxLength(128)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  bin?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  qtyIn?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  qtyOut?: number | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  balance?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  status?: string;
}
