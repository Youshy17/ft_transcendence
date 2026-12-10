import { IsOptional, IsString, MaxLength } from 'class-validator';

export class RejectTeamDto {
  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;
}
