import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { And, EntityManager, FindOperator, FindOptionsWhere, ILike, In, Raw, Repository } from 'typeorm'
import { User } from './entities/users.entity.js'
import { CreateUserDto } from './dto/create-user.dto.js'
import { UpdateUserDto } from './dto/update-user.dto.js'
import { UserQueryDto, UserSort, UserStatus } from './dto/user-query.dto.js'
import { applyChanges } from '../common/apply-changes.js'
import { SortOrder } from '../common/dto/sort.dto.js'
import { conflict, duplicateColumn, forbidden, notFound } from '../common/errors.js'
import type { JwtUser } from '../common/interfaces/jwt-user.interface.js'
import { escapeLike, nameSearch } from '../common/name-search.js'
import { UserRole } from '../common/enums/user-role.enum.js'
import type { Gender } from '../common/enums/gender.enum.js'
import { EventsService, type Emit } from '../messaging/events.service.js'

const userNotFound = (userId: string) => notFound('user_not_found', 'User not found.', { userId });

/** ids of the users whose player profile has this gender */
const playerGender = (gender: Gender) =>
    Raw<string>((id) => `${id} IN (SELECT "user_id" FROM "player_profiles" WHERE "gender" = :playerGender)`, { playerGender: gender });

@Injectable()
export class UsersService {

    constructor(
        @InjectRepository(User)
        private readonly userRepository: Repository<User>,
        private readonly events: EventsService,
    ) {}

    async findAll(query: UserQueryDto): Promise<{ items: User[]; total: number }> {
        const { page, limit, search, ids, nationality, gender, sort, status } = query;
        const order = query.order ?? (sort === UserSort.CREATED_AT ? SortOrder.DESC : SortOrder.ASC);

        const idRules = [ids && In(ids), gender && playerGender(gender)].filter((rule): rule is FindOperator<string> => !!rule);
        const filters: FindOptionsWhere<User> = {
            isActive: status === UserStatus.ACTIVE,
            ...(idRules.length && { id: idRules.length === 1 ? idRules[0] : And(...idRules) }),
            ...(nationality && { nationality: ILike(escapeLike(nationality)) }),
        };

        const [items, total] = await this.userRepository.findAndCount({
            where: nameSearch(search).map((name) => ({ ...filters, ...name })),
            order: { [sort]: order, id: 'ASC' },
            skip: (page - 1) * limit,
            take: limit,
        });

        return { items, total };
    }

    /** the active profile, or null */
    findActive(id: string): Promise<User | null> {
        return this.userRepository.findOneBy({ id, isActive: true });
    }

    async findOne(id: string): Promise<User> {
        const user = await this.findActive(id);
        if (!user) throw userNotFound(id);
        return user;
    }


    async create(caller: JwtUser, dto: CreateUserDto): Promise<User> {
        const id = caller.sub;

        return this.write(async (m, emit) => {
            const user = await this.insertOrReactivate(m, id, { ...dto, email: caller.email });
            emit('user.profile_created', { actorId: id, notify: [id], data: { userId: id, username: user.username } });
            return user;
        });
    }

    async update(id: string, actorId: string, dto: UpdateUserDto): Promise<User> {
        return this.write(async (m, emit) => {
            const user = await this.lock(m, id);
            const fields = applyChanges(user, dto);
            if (fields.length === 0) return user;
            await m.save(user);
            emit('user.profile_updated', { actorId, notify: [id], data: { userId: id, fields } });
            return user;
        });
    }

    async setRoles(id: string, admin: JwtUser, wanted: UserRole[]): Promise<User> {
        const roles = Object.values(UserRole).filter((r) => wanted.includes(r));
        return this.write(async (m, emit) => {
            const user = await this.lock(m, id);
            const previousRoles = user.roles;
            if (previousRoles.join() === roles.join()) return user;
            if (id === admin.sub && !roles.includes(UserRole.ADMIN)) {
                throw conflict('cannot_remove_own_admin', 'You cannot remove your own admin role: ask another admin.');
            }
            user.roles = roles;
            await m.save(user);
            emit('user.roles_changed', { actorId: admin.sub, notify: [id], data: { userId: id, roles, previousRoles } });
            return user;
        });
    }

    async deleteOne(id: string, deletedById: string): Promise<void> {
        await this.write(async (m, emit) => {
            const user = await this.lock(m, id);
            user.isActive = false;
            user.deletedAt = new Date();
            user.deletedById = deletedById;
            await m.save(user);
            emit('user.user_deleted', {
                actorId: deletedById,
                notify: deletedById === id ? [] : [deletedById],
                data: { userId: id, deletedById },
            });
        });
    }

    async restore(id: string, restoredById: string): Promise<User> {
        return this.write(async (m, emit) => {
            const user = await m.findOne(User, { where: { id, isActive: false }, lock: { mode: 'pessimistic_write' } });
            if (!user) throw notFound('deleted_user_not_found', 'There is no deleted user with this id.', { userId: id });
            this.reactivate(user);
            await m.save(user);
            emit('user.user_restored', { actorId: restoredById, notify: [id], data: { userId: id, restoredById } });
            return user;
        });
    }

    // ---------- HELPERS ----------

    private async insertOrReactivate(m: EntityManager, id: string, data: CreateUserDto & Pick<User, 'email'>) {
        const existing = await m.findOne(User, { where: { id }, lock: { mode: 'pessimistic_write' } });
        if (!existing) {
            await m.insert(User, { ...data, id, roles: [UserRole.PLAYER] });
            return m.findOneByOrFail(User, { id });
        }
        if (existing.isActive) throw conflict('user_exists', 'You already have a profile.');
        if (existing.deletedById !== id) {
            throw forbidden('account_disabled_by_admin', 'Your account was disabled by an admin.');
        }
        Object.assign(existing, data);
        this.reactivate(existing);
        return m.save(existing);
    }

    private reactivate(user: User) {
        user.isActive = true;
        user.deletedAt = null;
        user.deletedById = null;
    }

    private async lock(m: EntityManager, id: string): Promise<User> {
        const user = await m.findOne(User, { where: { id, isActive: true }, lock: { mode: 'pessimistic_write' } });
        if (!user) throw userNotFound(id);
        return user;
    }

    private async write<T>(fn: (m: EntityManager, emit: Emit) => Promise<T>): Promise<T> {
        try {
            return await this.events.transaction(fn);
        } catch (error) {
            switch (duplicateColumn(error)) {
                case 'username': throw conflict('username_taken', 'This username is already taken.');
                case 'email': throw conflict('email_taken', 'Another profile already uses this email.');
                case 'id': throw conflict('user_exists', 'You already have a profile.');
                default: throw error;
            }
        }
    }
}
