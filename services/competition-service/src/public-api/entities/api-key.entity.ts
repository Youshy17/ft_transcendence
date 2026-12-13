import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

export enum ApiScope {
  READ = 'read',
  WRITE = 'write',
}

/** A key of the public API. Only its hash is stored: the key itself is shown once, when it is created. */
@Entity('api_keys')
@Index('UQ_api_keys_hash', ['keyHash'], { unique: true })
export class ApiKey {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  name: string;

  // first 8 characters of the key, so an admin can recognise it
  @Column({ type: 'varchar', length: 8 })
  prefix: string;

  // SHA-256, hex. A fast hash is fine here: the key is 256 random bits, not a password
  @Column({ name: 'key_hash', type: 'char', length: 64 })
  keyHash: string;

  @Column({ type: 'text', array: true })
  scopes: ApiScope[];

  // writes made with the key act as this admin
  @Column({ name: 'created_by_id', type: 'uuid' })
  createdById: string;

  @Column({ name: 'last_used_at', type: 'timestamptz', nullable: true })
  lastUsedAt: Date | null;

  @Column({ name: 'revoked_at', type: 'timestamptz', nullable: true })
  revokedAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
