#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/8371942d82ddb7555e23b87328132faa8b5e916e95af599052c7deee9e0e155c/contract.d.js';
import endContract from '../../snapshots/8371942d82ddb7555e23b87328132faa8b5e916e95af599052c7deee9e0e155c/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/cb22169bf7ff5ecac558fd4e11e64e1c6173e1aa65cf4c03ffc92504391aa347/contract.d.js';
import startContract from '../../snapshots/cb22169bf7ff5ecac558fd4e11e64e1c6173e1aa65cf4c03ffc92504391aa347/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, primaryKey } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations(): Migration<Start, End>['operations'] {
    return [
      this.createTable({
        schema: 'public',
        table: 'comments',
        columns: [
          col('created_at', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('post_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('text', 'character varying(500)', {
            notNull: true,
            codecRef: { codecId: 'sql/varchar@1', typeParams: { length: 500 } },
          }),
          col('user_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createIndex({
        schema: 'public',
        table: 'comments',
        index: 'comments_post_id_idx',
        columns: ['post_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'comments',
        index: 'comments_user_id_idx',
        columns: ['user_id'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'comments',
        foreignKey: {
          name: 'comments_post_id_fkey',
          columns: ['post_id'],
          references: { schema: 'public', table: 'posts', columns: ['id'] },
          onDelete: 'cascade',
          onUpdate: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'comments',
        foreignKey: {
          name: 'comments_user_id_fkey',
          columns: ['user_id'],
          references: { schema: 'public', table: 'users', columns: ['id'] },
          onDelete: 'restrict',
          onUpdate: 'cascade',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
