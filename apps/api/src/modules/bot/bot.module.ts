import type { Router } from "express";

import { createBotController } from "./bot.controller.js";
import { createBotRouter, type BotGuards } from "./bot.routes.js";
import type { BotService } from "./bot.service.js";

export function createBotModule(service: BotService, guards: BotGuards): Router {
  return createBotRouter(createBotController(service), guards);
}
