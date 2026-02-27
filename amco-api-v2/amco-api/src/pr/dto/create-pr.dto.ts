import { Type } from 'class-transformer';
import { IsArray, IsDateString, IsNotEmpty, IsNumber, IsOptional, IsString, Min, ValidateNested } from 'class-validator';

export class CreatePrLineDto {
  @IsString() @IsNotEmpty() itemType: string;
  @IsString() @IsNotEmpty() unit: string;
  @Type(() => Number) @IsNumber() @Min(0.0001) quantity: number;
  @Type(() => Number) @IsNumber() @IsOptional() estimatedUnitPrice?: number | null;
  @Type(() => Number) @IsNumber() @IsOptional() actualUnitPrice?: number | null;
  @IsString() @IsOptional() note?: string;
  @IsString() @IsOptional() inventoryItemId?: string | null;
}

export class CreatePrDto {
  @IsString() @IsOptional() refNo?: string;
  @IsDateString() prDate: string;
  @IsString() @IsNotEmpty() purpose: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreatePrLineDto)
  lines: CreatePrLineDto[];
}
