#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/18a9e3dd474baf9cd8fbc5379b8676f274a846ffebae9a754cda24f8a1ee30b1/contract';
import startContract from '../../snapshots/18a9e3dd474baf9cd8fbc5379b8676f274a846ffebae9a754cda24f8a1ee30b1/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/bbcc9049ea55380948929cee97bda71e5b925f7629033021faea9b17deba030b/contract';
import endContract from '../../snapshots/bbcc9049ea55380948929cee97bda71e5b925f7629033021faea9b17deba030b/contract.json' with { type: 'json' };
import { Migration, MigrationCLI } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createIndex({
        schema: 'public',
        table: 'RefreshToken',
        index: 'RefreshToken_familyId_idx_3d03045e',
        columns: ['familyId'],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
