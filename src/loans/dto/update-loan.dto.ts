import { LoanType } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsEnum, IsNumber, IsOptional, IsString, Min } from 'class-validator';

export class UpdateLoanDto {
  @IsOptional()
  @IsString()
  lenderId?: string;

  @IsOptional()
  @IsString()
  borrowerId?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0.01)
  amount?: number;

  @IsOptional()
  @IsEnum(LoanType)
  loanType?: LoanType;

  @IsOptional()
  @IsString()
  reason?: string;
}
