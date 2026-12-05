import {
    Check, Column, CreateDateColumn, Entity, JoinColumn,
    ManyToOne, PrimaryGeneratedColumn, Unique, UpdateDateColumn,
} from 'typeorm'
import { User } from '../../users/entities/users.entity.js'
import { FriendshipStatus } from '../../common/enums/friendship-status.enum.js'

@Entity('friendships')
@Unique(['requesterId', 'addresseeId'])
@Check('"requester_id" <> "addressee_id"')   // nobody can befriend themselves
export class Friendship {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ name: 'requester_id', type: 'uuid' })
    requesterId: string;

    @Column({ name: 'addressee_id', type: 'uuid' })
    addresseeId: string;

    @ManyToOne(() => User, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'requester_id' })
    requester: User;

    @ManyToOne(() => User, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'addressee_id' })
    addressee: User;

    @Column({
        type: 'enum',
        enum: FriendshipStatus,
        default: FriendshipStatus.Pending,
    })
    status: FriendshipStatus;

    // set when a request is rejected; null means "no cooldown"
    @Column({ name: 'cooldown_until', type: 'timestamptz', nullable: true })
    cooldownUntil: Date | null;

    // who blocked, only used when status = blocked
    @Column({ name: 'blocked_by_id', type: 'uuid', nullable: true })
    blockedById: string | null;

    // when the request was accepted or rejected
    @Column({ name: 'responded_at', type: 'timestamptz', nullable: true })
    respondedAt: Date | null;

    @CreateDateColumn({ name: 'created_at' })
    createdAt: Date;

    @UpdateDateColumn({ name: 'updated_at' })
    updatedAt: Date;
}