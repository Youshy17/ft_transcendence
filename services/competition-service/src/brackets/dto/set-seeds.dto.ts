import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayUnique, IsArray, IsInt, IsUUID, Max, Min, ValidateNested } from 'class-validator';

export class TeamSeedDto {
  @IsUUID()
  teamId: string;

  // 1 = strongest
  @IsInt() @Min(1) @Max(64)
  seed: number;
}

/** replaces every seed: a team that is not in the list becomes unseeded */
export class SetSeedsDto {
  @IsArray()
  @ArrayMaxSize(64)
  @ArrayUnique((s: TeamSeedDto) => s?.teamId, { message: 'a team can only appear once' })
  @ArrayUnique((s: TeamSeedDto) => s?.seed, { message: 'two teams cannot have the same seed' })
  @ValidateNested({ each: true })
  @Type(() => TeamSeedDto)
  seeds: TeamSeedDto[];
}
