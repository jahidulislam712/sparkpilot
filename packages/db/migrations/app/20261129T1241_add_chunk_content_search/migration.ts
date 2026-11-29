#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/a7345a1d8be2ccd3dec7e90fc5995f86a453a706b96fe06d6d7c51c30ff1b99f/contract';
import endContract from '../../snapshots/a7345a1d8be2ccd3dec7e90fc5995f86a453a706b96fe06d6d7c51c30ff1b99f/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/fe36fac7a321562a2a1736bdda076a081f81b40436e646e781b1c11034486c86/contract';
import startContract from '../../snapshots/fe36fac7a321562a2a1736bdda076a081f81b40436e646e781b1c11034486c86/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, rawSql, sql } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createIndex({
        schema: 'public',
        table: 'Chunk',
        index: 'chunk_content_search_f63d398e',
        expression: sql`to_tsvector('simple', "content")`,
        extras: { type: 'gin' },
      }),

      // HNSW indexing
      rawSql({
        id: 'index.Chunk.Chunk_embedding_hnsw_idx',
        label: 'Create HNSW cosine index on "Chunk"."embedding"',
        operationClass: 'additive',
        target: { id: 'postgres' },
        precheck: [],
        execute: [
          {
            description: 'Create HNSW cosine index on "Chunk"."embedding"',
            sql: 'CREATE INDEX IF NOT EXISTS "Chunk_embedding_hnsw_idx" ON "public"."Chunk" USING hnsw ("embedding" vector_cosine_ops)',
          },
        ],
        postcheck: [
          {
            description: 'Verify the HNSW cosine index exists on "Chunk"."embedding"',
            sql: `SELECT EXISTS (
              SELECT 1
              FROM pg_catalog.pg_index AS i
              JOIN pg_catalog.pg_class AS index_class ON index_class.oid = i.indexrelid
              JOIN pg_catalog.pg_namespace AS index_namespace ON index_namespace.oid = index_class.relnamespace
              JOIN pg_catalog.pg_class AS table_class ON table_class.oid = i.indrelid
              JOIN pg_catalog.pg_namespace AS table_namespace ON table_namespace.oid = table_class.relnamespace
              JOIN pg_catalog.pg_am AS access_method ON access_method.oid = index_class.relam
              JOIN LATERAL unnest(i.indclass::oid[]) WITH ORDINALITY
                AS index_opclass(opclass_oid, position)
                ON index_opclass.position = 1
              JOIN pg_catalog.pg_opclass AS operator_class
                ON operator_class.oid = index_opclass.opclass_oid
              JOIN LATERAL unnest(i.indkey::int2[]) WITH ORDINALITY
                AS index_key(attnum, position)
                ON index_key.position = 1
              JOIN pg_catalog.pg_attribute AS indexed_column
                ON indexed_column.attrelid = i.indrelid
                AND indexed_column.attnum = index_key.attnum
              WHERE index_namespace.nspname = 'public'
                AND index_class.relname = 'Chunk_embedding_hnsw_idx'
                AND table_namespace.nspname = 'public'
                AND table_class.relname = 'Chunk'
                AND access_method.amname = 'hnsw'
                AND operator_class.opcname = 'vector_cosine_ops'
                AND indexed_column.attname = 'embedding'
                AND i.indnkeyatts = 1
                AND i.indisvalid
                AND i.indisready
                AND i.indpred IS NULL
            ) AS result`,
          },
        ],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
