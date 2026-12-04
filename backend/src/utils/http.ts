import type { ErrorRequestHandler, RequestHandler } from "express";
import { ZodError } from "zod";
export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
    this.name = "HttpError";
  }
}
export const fail = (status: number, code: string, message: string): never => {
  throw new HttpError(status, code, message);
};
export const notFound: RequestHandler = (_req, _res, next) =>
  next(new HttpError(404, "NOT_FOUND", "This resource was not found."));
export const errors: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof ZodError) {
    res.status(400).json({
      error: {
        code: "VALIDATION",
        message: "Please check the information entered.",
        fields: error.issues.map((i) => ({
          path: i.path.join("."),
          message: i.message,
        })),
      },
    });
    return;
  }
  const status =
    error instanceof HttpError
      ? error.status
      : error?.type === "entity.too.large"
        ? 413
        : error?.type === "entity.parse.failed"
          ? 400
          : error?.code === 11000
            ? 409
            : error?.name === "MulterError"
              ? 400
              : 500;
  res.status(status).json({
    error: {
      code:
        error instanceof HttpError
          ? error.code
          : status === 409
            ? "CONFLICT"
            : status === 413
              ? "REQUEST_TOO_LARGE"
              : error?.type === "entity.parse.failed"
                ? "INVALID_JSON"
                : status === 400
                  ? "UPLOAD_INVALID"
                  : "INTERNAL",
      message:
        error instanceof HttpError
          ? error.message
          : status === 409
            ? "This operation conflicts with an existing record."
            : status === 400
              ? error?.type === "entity.parse.failed"
                ? "Send valid JSON in the request body."
                : "Choose a JPEG, PNG or WebP image smaller than 10 MB."
              : status === 413
                ? "The request is too large. Reduce the submitted content."
                : "The service could not complete this request. Please try again.",
    },
  });
};
