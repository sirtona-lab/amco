import { Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

export class UpdatePrLineDto {
  @IsString()
  id!: string;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  quantity?: number | null;

  @IsOptional()
  @IsString()
  itemType?: string;

  @IsOptional()
  @IsString()
  unit?: string;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @Type(() => Number)
  @IsNumber()
  estimatedUnitPrice?: number | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @Type(() => Number)
  @IsNumber()
  estimatedTotalPrice?: number | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @Type(() => Number)
  @IsNumber()
  actualUnitPrice?: number | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @Type(() => Number)
  @IsNumber()
  actualTotalPrice?: number | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  note?: string | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  inventoryItemId?: string | null;
}

export class CreatePrLineDto {
  @IsString()
  itemType!: string;

  @IsString()
  unit!: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  quantity!: number;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @Type(() => Number)
  @IsNumber()
  estimatedUnitPrice?: number | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @Type(() => Number)
  @IsNumber()
  estimatedTotalPrice?: number | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  note?: string | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  inventoryItemId?: string | null;
}

export class UpdatePrLinesDto {
  @IsOptional()
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => UpdatePrLineDto)
  lines?: UpdatePrLineDto[];

  @IsOptional()
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => CreatePrLineDto)
  addLines?: CreatePrLineDto[];

  @IsOptional()
  @IsArray()
  @ArrayNotEmpty()
  @IsString({ each: true })
  removeLineIds?: string[];
}
