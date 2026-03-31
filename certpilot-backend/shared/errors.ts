import { APIError } from "encore.dev/api";

export class NotFoundError extends APIError {
  constructor(entity: string, id: string) {
    super(404, `${entity} not found: ${id}`);
  }
}

export class ForbiddenError extends APIError {
  constructor(message = "Access denied") {
    super(403, message);
  }
}

export class UsageLimitError extends APIError {
  constructor(limit: number) {
    super(429, `Monthly certificate limit reached (${limit}). Upgrade your plan.`);
  }
}
