import { IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';

export class FixtureResultDto {
  @IsInt() @Min(0) @Max(99)
  homeScore: number;

  @IsInt() @Min(0) @Max(99)
  awayScore: number;

  // only needed for a knockout that ends level (won on penalties)
  @IsOptional()
  @IsUUID()
  winnerTeamId?: string;
}
