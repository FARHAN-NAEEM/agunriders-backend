import { IsEmail, IsOptional, IsString, MinLength } from 'class-validator';

export class RegisterDto {
  @IsString()
  name: string;

  @IsEmail()
  email: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  avatarUrl?: string;

  @IsOptional()
  @IsString()
  drivingLicenseNumber?: string;

  @IsOptional()
  @IsString()
  motorcycleRegistrationNumber?: string;

  @IsOptional()
  @IsString()
  motorcycleModel?: string;

  @IsString()
  @MinLength(8)
  password: string;
}
