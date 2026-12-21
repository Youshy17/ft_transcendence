import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
import { UserRole } from '../../common/enums/user-role.enum.js';

@Entity('users')
export class User {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ type: 'varchar', length: 255, unique: true })
    email: string;

    @Column({ name: 'first_name', type: 'varchar', length: 100 })
    firstName: string;

    @Column({ name: 'last_name', type: 'varchar', length: 100 })
    lastName: string;

    @Column({ type: 'varchar', length: 50, unique: true })
    username: string;

    @Column({ name: 'date_of_birth', type: 'date' })
    dateOfBirth: Date;

    @Column({ type: 'varchar', length: 100 })
    nationality: string;

    @Column({ name: 'avatar_file', type: 'varchar', length: 60, nullable: true })
    avatarFile: string | null;

    @Column({ type: 'text', nullable: true })
    bio?: string | null;

    @Column({ name: 'is_verified', type: 'boolean', default: false })
    isVerified: boolean;

    @Column({ name: 'is_active', type: 'boolean', default: true })
    isActive: boolean;

    @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
    createdAt: Date;

    @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
    updatedAt: Date;

    @Column({ name: 'deleted_at', type: 'timestamptz', nullable: true })
    deletedAt: Date | null;

    @Column({ name: 'deleted_by_id', type: 'uuid', nullable: true })
    deletedById: string | null;

    // The type is users_roles_enum, TypeORM's own name for it. Don't add enumName with that same name:
    // TypeORM would then see a change on every comparison, and put it in every new migration.
    @Column({
      type: 'enum',
      enum: UserRole,
      array: true,
      default: [UserRole.PLAYER],
    })
    roles: UserRole[];
}