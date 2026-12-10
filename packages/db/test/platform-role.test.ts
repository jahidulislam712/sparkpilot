import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { PlatformRole } from "@sparkpilot/shared";

const enumSource = readFileSync(new URL("../prisma/enums.prisma", import.meta.url), "utf8");

describe("PlatformRole contract", () => {
  it("matches database enum values", () => {
    const definition = enumSource.match(/enum PlatformRole\s*\{([^}]*)\}/s)?.[1];
    if (!definition) {
      throw new Error("PlatformRole enum is missing from database contract");
    }

    const databaseValues = definition
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => /^[A-Z][A-Z0-9_]*$/.test(line));

    expect(Object.values(PlatformRole).sort()).toEqual(databaseValues.sort());
  });
});
