import { IsEnum, IsOptional } from 'class-validator';
import { RequestStatus, RequestType } from '../entities/team-request.entity.js';

export class RequestQueryDto {
  @IsOptional()
  @IsEnum(RequestStatus)
  status?: RequestStatus;

  @IsOptional()
  @IsEnum(RequestType)
  type?: RequestType;
}
