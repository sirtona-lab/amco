import { IsEnum, IsOptional, IsString } from 'class-validator';

export const ApprovalDecision = ['APPROVE', 'REJECT'] as const;
export type ApprovalDecisionType = (typeof ApprovalDecision)[number];

export class ApproveMrfDto {
  @IsEnum(ApprovalDecision)
  decision!: ApprovalDecisionType;

  @IsOptional()
  @IsString()
  comment?: string;
}
