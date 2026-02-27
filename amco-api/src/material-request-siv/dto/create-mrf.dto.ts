import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  ValidateNested,
  IsNumber,
  Min,
} from 'class-validator';
import { MaterialRequestSide } from '@prisma/client';

export class CreateMrfItemDto {
  @IsOptional()
  @IsString()
  inventoryItemId?: string;

  @IsString()
  @IsNotEmpty()
  itemName!: string;

  @IsString()
  @IsNotEmpty()
  unit!: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0.0001)
  requestedQty!: number;

  @IsOptional()
  @IsString()
  remarks?: string;
}

export class CreateMaterialRequestFormDto {
  @IsString()
  @IsNotEmpty()
  requestorName!: string;

  @IsString()
  @IsNotEmpty()
  requestorDepartment!: string;

  @IsOptional()
  @IsDateString()
  requestDate?: string;

  @IsOptional()
  @IsDateString()
  neededByDate?: string;

  @IsEnum(MaterialRequestSide)
  requestSide!: MaterialRequestSide;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateMrfItemDto)
  items!: CreateMrfItemDto[];

  @IsOptional()
  @IsBoolean()
  submit?: boolean;
}
