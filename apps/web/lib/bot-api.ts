"use client";

import type { BotResource, CreateBotInput, UpdateBotInput } from "@sparkpilot/shared";

import { apiFetch } from "./api-client";

export interface BotListResponse {
  data: BotResource[];
  meta: { total: number };
}

export function fetchOrganizationBots(organizationId: string): Promise<BotListResponse> {
  return apiFetch<BotListResponse>(`/orgs/${organizationId}/bots`);
}

export function fetchOrganizationBot(organizationId: string, botId: string): Promise<BotResource> {
  return apiFetch<BotResource>(`/orgs/${organizationId}/bots/${botId}`);
}

export function createOrganizationBot(
  organizationId: string,
  input: CreateBotInput,
): Promise<BotResource> {
  return apiFetch<BotResource>(`/orgs/${organizationId}/bots`, {
    method: "POST",
    body: input,
  });
}

export function updateOrganizationBot(
  organizationId: string,
  botId: string,
  input: UpdateBotInput,
): Promise<BotResource> {
  return apiFetch<BotResource>(`/orgs/${organizationId}/bots/${botId}`, {
    method: "PATCH",
    body: input,
  });
}

export function deleteOrganizationBot(organizationId: string, botId: string): Promise<void> {
  return apiFetch<void>(`/orgs/${organizationId}/bots/${botId}`, {
    method: "DELETE",
  });
}
