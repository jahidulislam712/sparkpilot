#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/18a9e3dd474baf9cd8fbc5379b8676f274a846ffebae9a754cda24f8a1ee30b1/contract';
import endContract from '../../snapshots/18a9e3dd474baf9cd8fbc5379b8676f274a846ffebae9a754cda24f8a1ee30b1/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/a7345a1d8be2ccd3dec7e90fc5995f86a453a706b96fe06d6d7c51c30ff1b99f/contract';
import startContract from '../../snapshots/a7345a1d8be2ccd3dec7e90fc5995f86a453a706b96fe06d6d7c51c30ff1b99f/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, lit } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'User',
        column: col('verificationEmailLastSentAt', 'timestamptz(3)', {
          codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
        }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'User',
        column: col('verificationEmailSentCount', 'int4', {
          notNull: true,
          default: lit(0),
          codecRef: { codecId: 'pg/int4@1' },
        }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'User',
        column: col('verificationEmailWindowStartedAt', 'timestamptz(3)', {
          codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
        }),
      }),
      this.createIndex({
        schema: 'public',
        table: 'Lead',
        index: 'Lead_conversationId_organizationId_idx_61cb93d6',
        columns: ['conversationId', 'organizationId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Ticket',
        index: 'Ticket_conversationId_organizationId_idx_61cb93d6',
        columns: ['conversationId', 'organizationId'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Lead',
        foreignKey: {
          name: 'Lead_conversationId_organizationId_fkey',
          columns: ['conversationId', 'organizationId'],
          references: {
            schema: 'public',
            table: 'Conversation',
            columns: ['id', 'organizationId'],
          },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Ticket',
        foreignKey: {
          name: 'Ticket_conversationId_organizationId_fkey',
          columns: ['conversationId', 'organizationId'],
          references: {
            schema: 'public',
            table: 'Conversation',
            columns: ['id', 'organizationId'],
          },
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
