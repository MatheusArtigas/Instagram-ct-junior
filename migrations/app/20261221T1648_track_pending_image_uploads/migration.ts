#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/57428d500de0daee5f543856e77ebe234258a129d25b854b78aef66051b13791/contract.d.js';
import startContract from '../../snapshots/57428d500de0daee5f543856e77ebe234258a129d25b854b78aef66051b13791/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/7550e460373ce0e08b5cbe53f4fdc47af7b8fc5ea279ada00616c8d67b14b7b5/contract.d.js';
import endContract from '../../snapshots/7550e460373ce0e08b5cbe53f4fdc47af7b8fc5ea279ada00616c8d67b14b7b5/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations(): Migration<Start, End>['operations'] {
    return [
      this.addColumn({
        schema: 'public',
        table: 'image_cleanup_jobs',
        column: col('upload_state', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.dropNotNull({ schema: 'public', table: 'image_cleanup_jobs', column: 'available_at' }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
