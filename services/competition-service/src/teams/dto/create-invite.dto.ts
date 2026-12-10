import { IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class CreateInviteDto {
  @IsUUID()
  userId: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  message?: string;
}
