import { IsEnum, IsInt, IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { InventoryLocation } from '@prisma/client';
import { IsBoolean } from 'class-validator';

export class CreateInventoryItemDto {
  @IsString() nameAm!: string;      // required
  @IsOptional() @IsString() nameEn?: string | null;

  @IsOptional() @IsString() status?: string | null;
  @IsOptional() @IsBoolean() isNew?: boolean | null;

  // Show English unit to API to standardize (pcs, kg, pack, meter, etc.)
  @IsString() unitEn!: string;
  @IsOptional() @IsString() unitAm?: string;

  @IsOptional() @IsInt() @Min(0) minQty?: number | null;
  @IsOptional() @IsInt() @Min(0) openingQty?: number | null;
  @IsOptional() @IsInt() @Min(0) stock?: number | null;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) lastPurchasePrice?: number | null;
  @IsOptional() @IsString() category?: string | null;

  @IsOptional() @IsString() location?: string | null;
  @IsOptional() @IsEnum(InventoryLocation) locationEnum?: InventoryLocation | null;

  @IsOptional() @IsString() notes?: string | null;
  @IsOptional() @IsString() imageUrl?: string | null;
}
