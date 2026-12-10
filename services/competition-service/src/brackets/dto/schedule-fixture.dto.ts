import { Type } from 'class-transformer';
import { IsDate } from 'class-validator';

export class ScheduleFixtureDto {
  // ISO 8601 date and time
  @Type(() => Date)
  @IsDate()
  scheduledAt: Date;
}
