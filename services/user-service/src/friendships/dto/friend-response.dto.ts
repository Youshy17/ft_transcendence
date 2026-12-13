import { Expose, Type } from 'class-transformer'
import { PublicUserResponseDto } from '../../users/dto/public-user-response.dto.js'

export class FriendResponseDto {
    @Expose()
    @Type(() => PublicUserResponseDto)
    friend: PublicUserResponseDto;

    // when the friendship started (the moment the request was accepted)
    @Expose() since: Date | null;

    // null when chat-service does not answer
    @Expose() online: boolean | null;
}
