import { IsBoolean, IsOptional, IsString } from 'class-validator';

export class FinalizeSivDto {
  @IsOptional()
  @IsString()
  note?: string;

  @IsOptional()
  @IsBoolean()
  notifyFinance?: boolean;

  @IsOptional()
  @IsBoolean()
  notifyDepartment?: boolean;
}
