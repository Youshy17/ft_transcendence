import { Expose, Type } from 'class-transformer'
import { PublicUserResponseDto } from '../../users/dto/public-user-response.dto.js'

export class BlockedUserResponseDto {
    @Expose()
    @Type(() => PublicUserResponseDto)
    blockedUser: PublicUserResponseDto;

    @Expose() blockedAt: Date | null;
}