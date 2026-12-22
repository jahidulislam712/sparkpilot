import type { ReactNode } from "react";

import { OrgRouteGate } from "../../../../components/org/org-route-gate";

export default function OrganizationLayout({ children }: Readonly<{ children: ReactNode }>) {
  return <OrgRouteGate>{children}</OrgRouteGate>;
}
