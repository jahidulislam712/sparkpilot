const STORAGE_KEY = "sparkpilot_last_org";

// Only a convenience for the /dashboard redirect. The organization in the URL is the source of
// truth, and this id is untrusted: it is always checked against the user's memberships.
export function getLastUsedOrgId(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setLastUsedOrgId(organizationId: string): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, organizationId);
  } catch {
    // Storage can be unavailable (private mode, quota); the preference is simply not kept.
  }
}

export function clearLastUsedOrgId(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing to clear when storage is unavailable.
  }
}
