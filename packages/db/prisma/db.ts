import postgres, { type PostgresClient } from "@prisma/orm-postgres/runtime";
import { contractFromJson } from "@prisma/orm-postgres/static";
import pgvectorRuntime from "@prisma/orm-extension-pgvector/runtime";
import type { Contract } from "./contract.d.js";
import contractJson from "./contract.json" with { type: "json" };

export const contract = contractFromJson<Contract>(contractJson);

export type DatabaseClient = PostgresClient<Contract>;

export function createDatabaseClient(url: string): PostgresClient<Contract> {
  return postgres({ contract, url, extensions: [pgvectorRuntime] });
}
