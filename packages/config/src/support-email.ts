import { z } from "zod";

export const supportEmailSchema = z.email().default("support@sparkpilot.local");
