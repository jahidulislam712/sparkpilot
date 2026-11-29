import pgvector from "@prisma/orm-extension-pgvector/control";
import dotenv from "dotenv";
import { definePrismaConfig } from "@prisma/cli-engine";
import { defineConfig as ormConfig } from "@prisma/orm-postgres/config";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

const configDir = fileURLToPath(new URL(".", import.meta.url));

dotenv.config({
  path: resolve(configDir, "../../.env"),
});

export default definePrismaConfig({
  orm: ormConfig({
    contract: "./prisma/*.prisma",
    extensions: [pgvector],
    db: {
      connection: process.env["DATABASE_URL"]!,
    },
  }),
});
