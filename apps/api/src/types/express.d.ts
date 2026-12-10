import type { AuthContext } from "../middleware/authenticate.js";
import type { OrganizationContext } from "../middleware/load-org.js";

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
      org?: OrganizationContext;
      validated?: ValidatedRequestData;
    }
  }
}

export interface ValidatedRequestData {
  body?: unknown;
  query?: unknown;
  params?: unknown;
}
