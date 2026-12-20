export function orgPath(organizationId: string, subPath = ""): string {
  return `/dashboard/${encodeURIComponent(organizationId)}${subPath}`;
}

// Resource ids belong to the previous organization, so only retain the section.
export function switchOrgPath(
  pathname: string,
  currentOrganizationId: string | null,
  targetOrganizationId: string,
): string {
  if (currentOrganizationId !== null) {
    const base = orgPath(currentOrganizationId);
    const path = pathname.split(/[?#]/, 1)[0] ?? "";
    if (path.startsWith(`${base}/`)) {
      const section = path.slice(base.length + 1).split("/")[0];
      if (section) {
        return orgPath(targetOrganizationId, `/${section}`);
      }
    }
  }
  return orgPath(targetOrganizationId);
}
