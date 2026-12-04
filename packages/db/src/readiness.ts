import type { DatabaseClient } from "../prisma/db.js";

export async function checkDatabase(database: DatabaseClient): Promise<void> {
  const plan = database.raw.sql`SELECT 1 AS ready`.returnsRow({ ready: "pg/int4@1" }).build();
  await database.query(plan);
}
