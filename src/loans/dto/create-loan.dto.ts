import { LoanType } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsEnum, IsNumber, IsOptional, IsString, Min } from 'class-validator';

export class CreateLoanDto {
  @IsString()
  lenderId: string;

  @IsOptional()
  @IsString()
  borrowerId?: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0.01)
  amount: number;

  @IsEnum(LoanType)
  loanType: LoanType;

  @IsOptional()
  @IsString()
  reason?: string;
}
