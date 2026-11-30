import { Client } from "pg";

export async function checkDatabase(url: string): Promise<void> {
  const client = new Client({
    connectionString: url,
    connectionTimeoutMillis: 3_000,
    query_timeout: 3_000,
  });

  try {
    await client.connect();
    await client.query("SELECT 1");
  } finally {
    await client.end();
  }
}
