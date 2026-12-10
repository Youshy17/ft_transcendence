import { createHash, randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { notFound } from '../common/errors.js';
import { CreateApiKeyDto } from './dto/create-api-key.dto.js';
import { ApiKey } from './entities/api-key.entity.js';

const PREFIX_LENGTH = 8;
const LAST_USED_PRECISION_MS = 60_000;
const hash = (key: string) => createHash('sha256').update(key).digest('hex');

@Injectable()
export class ApiKeysService {
  constructor(@InjectRepository(ApiKey) private readonly keys: Repository<ApiKey>) {}

  async list() {
    const rows = await this.keys.find({ order: { createdAt: 'DESC' } });
    return rows.map((k) => this.toResponse(k));
  }

  /** the only answer that contains the key */
  async create(adminId: string, dto: CreateApiKeyDto) {
    const key = `ft_${randomBytes(32).toString('base64url')}`;
    const row = await this.keys.save(
      this.keys.create({
        name: dto.name,
        prefix: key.slice(0, PREFIX_LENGTH),
        keyHash: hash(key),
        scopes: dto.scopes,
        createdById: adminId,
      }),
    );
    return { ...this.toResponse(row), key };
  }

  async revoke(id: string): Promise<void> {
    const res = await this.keys.update({ id, revokedAt: IsNull() }, { revokedAt: new Date() });
    if (!res.affected) throw notFound('api_key_not_found', 'No active API key with this id.', { id });
  }

  /** the active key, or null */
  async findActive(key: string): Promise<ApiKey | null> {
    const row = await this.keys.findOne({ where: { keyHash: hash(key), revokedAt: IsNull() } });
    if (row && (!row.lastUsedAt || Date.now() - +row.lastUsedAt > LAST_USED_PRECISION_MS)) {
      await this.keys.update({ id: row.id }, { lastUsedAt: new Date() });
    }
    return row;
  }

  private toResponse(k: ApiKey) {
    return {
      id: k.id,
      name: k.name,
      prefix: k.prefix,
      scopes: k.scopes,
      createdById: k.createdById,
      lastUsedAt: k.lastUsedAt ?? null,
      revokedAt: k.revokedAt ?? null,
      createdAt: k.createdAt,
    };
  }
}
