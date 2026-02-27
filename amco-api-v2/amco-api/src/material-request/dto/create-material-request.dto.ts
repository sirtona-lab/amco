import { Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  ValidateNested,
  IsNumber,
  Min,
} from 'class-validator';
import { Roles, MaterialRequestSide } from '@prisma/client';

export class MaterialRequestItemDto {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0.01)
  quantity!: number;

  @IsString()
  @IsNotEmpty()
  unit!: string;

  @IsOptional()
  @IsString()
  note?: string;

  @IsOptional()
  @IsString()
  inventoryItemId?: string;
}

export class CreateMaterialRequestDto {
  @IsString()
  @IsNotEmpty()
  site!: string;

  @IsString()
  @IsNotEmpty()
  requester!: string;

  @IsOptional()
  @IsEnum(Roles)
  requesterRole?: Roles;

  @IsOptional()
  @IsEnum(MaterialRequestSide)
  requestSide?: MaterialRequestSide;

  @IsOptional()
  @IsString()
  purpose?: string;

  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => MaterialRequestItemDto)
  items!: MaterialRequestItemDto[];
}
