import { Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

export class PartialFulfillmentDto {
  @IsString()
  id!: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0.0001)
  quantity!: number;
}

export type MaterialRequestActionType =
  | 'store-review'
  | 'initiate-pr'
  | 'cancel'
  | 'plant-approve'
  | 'deputy-approve'
  | 'logistics-issue';

export class MaterialRequestActionDto {
  @IsEnum(['store-review', 'initiate-pr', 'cancel', 'plant-approve', 'deputy-approve', 'logistics-issue'])
  action!: MaterialRequestActionType;

  @IsOptional()
  @IsString()
  comment?: string;

  @IsOptional()
  @IsEnum(['OK', 'OUT', 'PARTIAL'])
  triageResult?: 'OK' | 'OUT' | 'PARTIAL';

  @ValidateIf((o) => o.triageResult === 'PARTIAL')
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => PartialFulfillmentDto)
  fulfilledItems?: PartialFulfillmentDto[];

  @ValidateIf((o) => o.triageResult === 'PARTIAL' && !o.fulfilledItems)
  @IsArray()
  @ArrayNotEmpty()
  @IsString({ each: true })
  fulfilledItemIds?: string[];
}
