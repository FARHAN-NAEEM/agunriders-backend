import { TourStatus } from '@prisma/client';
import { IsEnum } from 'class-validator';

export class UpdateTourStatusDto {
  @IsEnum(TourStatus)
  status: TourStatus;
}
