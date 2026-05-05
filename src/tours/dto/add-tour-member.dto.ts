import { IsNotEmpty, IsString } from 'class-validator';

export class AddTourMemberDto {
  @IsString()
  @IsNotEmpty()
  userId: string;
}
