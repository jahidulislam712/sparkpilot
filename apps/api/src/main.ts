import { env } from "@sparkpilot/config/env";

import { createApp } from "./app.js";

const host = env.API_HOST;
const port = env.API_PORT;

const server = createApp().listen(port, host, () => {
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
    if (error) {
      process.exitCode = 1;
      return;
    }
    process.exitCode = 0;
  });
}

process.once("SIGTERM", () => shutdown("SIGTERM"));
process.once("SIGINT", () => shutdown("SIGINT"));
