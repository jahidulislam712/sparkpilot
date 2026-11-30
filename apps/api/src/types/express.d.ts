declare global {
  namespace Express {
    interface Request {
      validated?: ValidatedRequestData;
    }
  }
}

export interface ValidatedRequestData {
  body?: unknown;
  query?: unknown;
  params?: unknown;
}
