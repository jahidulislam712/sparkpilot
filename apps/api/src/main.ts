import { env } from "@sparkpilot/config/env";
import { createDatabaseClient } from "@sparkpilot/db";

import { createApp } from "./app.js";

const host = env.API_HOST;
const port = env.API_PORT;
const database = createDatabaseClient(env.DATABASE_URL);

const server = createApp({}, undefined, { database }).listen(port, host, () => {
  process.stdout.write(`SparkPilot API listening on http://${host}:${port}\n`);
});

let shuttingDown = false;

function shutdown(signal: NodeJS.Signals): void {
  if (shuttingDown) {
    return;
  }

  shuttingDown = true;
  process.stdout.write(`Received ${signal}; shutting down SparkPilot API\n`);
  server.close((error) => {
    void database.close().then(
      () => {
        process.exitCode = error ? 1 : 0;
      },
      () => {
        process.stderr.write("Failed to close database connections cleanly\n");
        process.exitCode = 1;
      },
    );
  });
}

process.once("SIGTERM", () => shutdown("SIGTERM"));
process.once("SIGINT", () => shutdown("SIGINT"));
