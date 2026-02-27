import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';

class UpdateMaterialRequestItemDto {
  @IsOptional()
  @IsString()
  id?: string;

  @IsString()
  name!: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0.0001)
  quantity!: number;

  @IsString()
  unit!: string;

  @IsOptional()
  @IsString()
  note?: string | null;

  @IsOptional()
  @IsString()
  inventoryItemId?: string | null;
}

export class UpdateMaterialRequestDto {
  @IsString()
  site!: string;

  @IsString()
  requester!: string;

  @IsOptional()
  @IsString()
  purpose?: string | null;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => UpdateMaterialRequestItemDto)
  @ArrayMinSize(1)
  items!: UpdateMaterialRequestItemDto[];
}
