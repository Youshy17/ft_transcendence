import { IsEnum, IsInt, Max, Min } from 'class-validator';
import { PlayerPosition } from '../../common/enums/player-position.enum.js';
import { PreferredFoot } from '../../common/enums/preferred-foot.enum.js';
import { Gender } from '../../common/enums/gender.enum.js';

export class CreatePlayerProfileDto {
  @IsEnum(PlayerPosition)
  position: PlayerPosition;

  @IsEnum(PreferredFoot)
  preferredFoot: PreferredFoot;

  @IsInt()
  @Min(100)
  @Max(250) // cm
  height: number;

  @IsInt()
  @Min(30)
  @Max(200) // kg
  weight: number;

  @IsInt()
  @Min(1)
  @Max(99)
  jerseyNumber: number;

  // competition-service checks it when the player joins a team: men's tournaments take male players, women's female ones
  @IsEnum(Gender)
  gender: Gender;
}
