import { Type } from 'class-transformer';
import { IsBoolean } from 'class-validator';

export class UpdateMemberStatusDto {
  @Type(() => Boolean)
  @IsBoolean()
  isActive: boolean;
}
