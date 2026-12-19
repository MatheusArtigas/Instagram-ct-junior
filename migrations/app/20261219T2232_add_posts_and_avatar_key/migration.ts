#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/59c6fe85e419fa8db0cc4a68a17ed2113503d081e87cab5177da3fe0ee339146/contract.d.js';
import startContract from '../../snapshots/59c6fe85e419fa8db0cc4a68a17ed2113503d081e87cab5177da3fe0ee339146/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/cb22169bf7ff5ecac558fd4e11e64e1c6173e1aa65cf4c03ffc92504391aa347/contract.d.js';
import endContract from '../../snapshots/cb22169bf7ff5ecac558fd4e11e64e1c6173e1aa65cf4c03ffc92504391aa347/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, primaryKey } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations(): Migration<Start, End>['operations'] {
    return [
      this.createTable({
        schema: 'public',
        table: 'posts',
        columns: [
          col('created_at', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('description', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('image_key', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('user_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.addColumn({
        schema: 'public',
        table: 'profiles',
        column: col('avatar_key', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.createIndex({
        schema: 'public',
        table: 'posts',
        index: 'posts_created_at_id_idx',
        columns: ['created_at', 'id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'posts',
        index: 'posts_user_id_created_at_id_idx',
        columns: ['user_id', 'created_at', 'id'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'posts',
        foreignKey: {
          name: 'posts_user_id_fkey',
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
