import { Expose, Type } from 'class-transformer'
import { FriendshipStatus } from '../../common/enums/friendship-status.enum.js'
import { PublicUserResponseDto } from '../../users/dto/public-user-response.dto.js'

export class FriendRequestResponseDto {
    @Expose() id: string;
    @Expose() requesterId: string;
    @Expose() addresseeId: string;
    @Expose() status: FriendshipStatus;
    @Expose() createdAt: Date;
    @Expose() respondedAt?: Date | null;
    @Expose() cooldownUntil?: Date | null;

    @Expose()
    @Type(() => PublicUserResponseDto)
    requester?: PublicUserResponseDto;

    @Expose()
    @Type(() => PublicUserResponseDto)
    addressee?: PublicUserResponseDto;
}