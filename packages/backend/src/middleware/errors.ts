import { ErrorRequestHandler, NextFunction, Request, RequestHandler, Response } from "express"
import { StatusCodes } from "http-status-codes"

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}

/** Lets async route handlers throw; errors reach the error handler below. */
export const route =
  (handler: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler =>
  (req, res, next) => {
    handler(req, res, next).catch(next)
  }

/** Clients get a short message, never a stack trace or database error. */
export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof HttpError) {
    res.status(error.status).json({ error: error.message })
    return
  }
  if (error?.type === "entity.parse.failed" || error?.type === "entity.too.large") {
    res.status(StatusCodes.BAD_REQUEST).json({ error: "Invalid request body" })
    return
  }
  console.error(error)
  res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({ error: "Something went wrong" })
}
