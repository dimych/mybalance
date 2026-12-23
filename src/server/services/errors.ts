import * as z from "zod";

/** A business error with an HTTP status; REST and MCP adapters turn it into their own error format. */
export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly issues?: { path: string; message: string }[],
  ) {
    super(message);
    this.name = "AppError";
  }
}

export const notFound = (what: string) => new AppError(404, "not_found", `${what} not found`);
export const conflict = (message: string) => new AppError(409, "conflict", message);

export function validationError(error: z.ZodError): AppError {
  const issues = error.issues.map((i) => ({ path: i.path.join("."), message: i.message }));
  // Messages are written for people ("Tag is required"); paths are in `issues`.
  return new AppError(400, "validation_error", issues[0]?.message ?? "Invalid input", issues);
}

/** Validates `input` with `schema` or throws a 400 AppError. */
export function parseInput<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const result = schema.safeParse(input);
  if (!result.success) throw validationError(result.error);
  return result.data;
}
