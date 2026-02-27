import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';

export class CreateSivItemDto {
  @IsString()
  @IsNotEmpty()
  mrfItemId!: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0.0001)
  issuedQty!: number;
}

export class CreateSivDto {
  @IsString()
  @IsNotEmpty()
  issuedToName!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateSivItemDto)
  items!: CreateSivItemDto[];

  @IsOptional()
  @IsString()
  note?: string;
}
