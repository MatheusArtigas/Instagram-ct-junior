#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/57428d500de0daee5f543856e77ebe234258a129d25b854b78aef66051b13791/contract.d.js';
import endContract from '../../snapshots/57428d500de0daee5f543856e77ebe234258a129d25b854b78aef66051b13791/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/8371942d82ddb7555e23b87328132faa8b5e916e95af599052c7deee9e0e155c/contract.d.js';
import startContract from '../../snapshots/8371942d82ddb7555e23b87328132faa8b5e916e95af599052c7deee9e0e155c/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  col,
  fn,
  lit,
  primaryKey,
  sql,
} from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations(): Migration<Start, End>['operations'] {
    return [
      this.createTable({
        schema: 'public',
        table: 'image_cleanup_jobs',
        columns: [
          col('attempts', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('available_at', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('lease_token', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
          col('object_key', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['object_key'])],
      }),
      this.createIndex({
        schema: 'public',
        table: 'image_cleanup_jobs',
        index: 'image_cleanup_jobs_available_at_object_key_idx',
        columns: ['available_at', 'object_key'],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
