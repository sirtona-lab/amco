import { IsEnum, IsOptional, IsString } from 'class-validator';
import { ReturnLogisticsDecision, ReturnLogisticsLabel } from '../return-note.enums';

export class LogisticsReviewDto {
  @IsString()
  checkedByUserId!: string;

  @IsEnum(ReturnLogisticsDecision)
  logisticsApproval!: ReturnLogisticsDecision;

  @IsEnum(ReturnLogisticsLabel)
  logisticsLabel!: ReturnLogisticsLabel;

  @IsOptional()
  @IsString()
  comments?: string;

  @IsOptional()
  @IsString()
  damageNotes?: string;
}
