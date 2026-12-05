import type { AuthContext } from "../middleware/authenticate.js";

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
      validated?: ValidatedRequestData;
    }
  }
}

export interface ValidatedRequestData {
  body?: unknown;
  query?: unknown;
  params?: unknown;
}
