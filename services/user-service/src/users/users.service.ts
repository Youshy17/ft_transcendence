import {
    ConflictException,
    Injectable,
    InternalServerErrorException,
    NotFoundException,
} from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { ILike, QueryFailedError, Repository } from 'typeorm'
import { User } from './entities/users.entity.js'
import { CreateUserDto } from './dto/create-user.dto.js'
import { UpdateUserDto } from './dto/update-user.dto.js'
import { AdminUpdateUserDto } from './dto/admin-update-user.dto.js'
import { PaginationDto } from '../common/dto/pagination.dto.js'
import { UserRole } from '../common/enums/user-role.enum.js'
import { ForbiddenException } from '@nestjs/common';

@Injectable()
export class UsersService {

    constructor(
        @InjectRepository(User)
        private readonly userRepository: Repository<User>,
    ) {}

    async findAll(query: PaginationDto): Promise<{ items: User[]; total: number }> {
        const { page, limit, search } = query;
        const active = { isActive: true };

        const where = search
            ? [
                { ...active, username: ILike(`%${search}%`) },
                { ...active, firstName: ILike(`%${search}%`) },
                { ...active, lastName: ILike(`%${search}%`) },
            ]
            : active;

        const [items, total] = await this.userRepository.findAndCount({
            where,
            order: { createdAt: 'DESC' },
            skip: (page - 1) * limit,
            take: limit,
        });

        return { items, total };
    }

    async findOne(id: string): Promise<User> {
        const user = await this.userRepository.findOneBy({ id, isActive: true });
        if (!user) {
            throw new NotFoundException(`User ${id} not found.`);
        }
        return user;
    }

    async create(userId: string, email: string, role: UserRole[], dto: CreateUserDto): Promise<User> {
        const existing = await this.userRepository.findOneBy({ id: userId });

        if (existing) {
            if (existing.isActive) {
                throw new ConflictException('User already exists.');
            }
            if (existing.deletedById !== userId) {
                throw new ForbiddenException('Your account was disabled by an admin.');
            }
            
            Object.assign(existing, dto);
            existing.email = email;
            existing.role = role;
            existing.isActive = true;
            existing.deletedAt = null;
            existing.deletedById = null;
            return this.saveUser(existing);
        }

        const user = this.userRepository.create({
            ...dto,
            id: userId,
            email,
            role,
        });
        return this.saveUser(user);
    }

    async update(
        id: string,
        dto: UpdateUserDto | AdminUpdateUserDto,
    ): Promise<User> {
        const user = await this.findOne(id);
        Object.assign(user, dto);
        return this.saveUser(user);
    }

    async deleteOne(id: string, deletedById: string): Promise<void> {
        const user = await this.findOne(id);
        user.isActive = false;
        user.deletedAt = new Date();
        user.deletedById = deletedById;
        await this.userRepository.save(user);
    }

    async restore(id: string): Promise<User> {
        const user = await this.userRepository.findOneBy({ id, isActive: false });
        if (!user) {
            throw new NotFoundException('Deleted user not found.');
        }
        user.isActive = true;
        user.deletedAt = null;
        user.deletedById = null;
        return this.saveUser(user);
    }

    private async saveUser(user: User): Promise<User> {
        try {
            return await this.userRepository.save(user);
        } catch (error) {
            if (error instanceof QueryFailedError && error.driverError?.code === '23505') {
                throw new ConflictException('Username already exists.');
            }
            throw new InternalServerErrorException();
        }
    }
}