import type { MemberRole, OrganizationMembershipResource } from "@sparkpilot/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import { Component, type ReactNode } from "react";
import { vi } from "vitest";

import { OrgProvider } from "../components/org/org-provider";
import { NotFoundSignal } from "./navigation-mock";

process.env.NEXT_PUBLIC_API_URL = "http://127.0.0.1:3100";

export const fetchMock = vi.fn<typeof fetch>();

export function org(id: string, role: MemberRole): OrganizationMembershipResource {
  return { id, name: `Org ${id}`, slug: id, role };
}

export function json(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json" },
  });
}

export function respondWith(organizations: OrganizationMembershipResource[]): void {
  fetchMock.mockImplementation(async () =>
    json({ data: organizations, meta: { total: organizations.length } }),
  );
}

// Stands in for Next's not-found boundary, which catches notFound() thrown during render.
class NotFoundBoundary extends Component<{ children: ReactNode }, { notFound: boolean }> {
  override state = { notFound: false };

  static getDerivedStateFromError(error: unknown): { notFound: boolean } {
    if (error instanceof NotFoundSignal) {
      return { notFound: true };
    }
    throw error;
  }

  override render(): ReactNode {
    return this.state.notFound ? <p>404 not found</p> : this.props.children;
  }
}

export function createClient(): QueryClient {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } });
}

export function renderTree(ui: ReactNode, queryClient = createClient()) {
  // Fresh elements per call so a rerender re-reads the mocked route params.
  const buildTree = () => (
    <QueryClientProvider client={queryClient}>
      <NotFoundBoundary>
        <OrgProvider>{ui}</OrgProvider>
      </NotFoundBoundary>
    </QueryClientProvider>
  );
  const result = render(buildTree());
  return { ...result, queryClient, rerenderTree: () => result.rerender(buildTree()) };
}
