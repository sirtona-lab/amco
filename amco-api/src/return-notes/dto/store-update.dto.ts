import { Type } from 'class-transformer';
import { IsNumber, IsOptional, IsString, Min } from 'class-validator';

export class StoreUpdateDto {
  @Type(() => Number)
  @IsNumber()
  @Min(0.0001)
  confirmedQuantity!: number;

  @IsOptional()
  @IsString()
  storeComment?: string;
}
