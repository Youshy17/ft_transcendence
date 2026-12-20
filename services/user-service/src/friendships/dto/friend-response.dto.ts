import { Expose, Type } from 'class-transformer'
import { PublicUserResponseDto } from '../../users/dto/public-user-response.dto.js'

export class FriendResponseDto {
    @Expose()
    @Type(() => PublicUserResponseDto)
    friend: PublicUserResponseDto;

    // when the friendship started (the moment the request was accepted)
    @Expose() since: Date | null;

    // true when the friend called user-service in the last 90 s (the app sends a heartbeat every 30 s)
    @Expose() online: boolean;
}
