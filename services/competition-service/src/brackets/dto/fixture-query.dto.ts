import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, Min } from 'class-validator';
import { FixtureStatus } from '../fixture.types.js';

export class FixtureQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1)
  round?: number;

  @IsOptional()
  @IsEnum(FixtureStatus)
  status?: FixtureStatus;
}
