import { RequestHandler } from "express"
import { StatusCodes } from "http-status-codes"
import { Config } from "../config"

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"])
export const CSRF_HEADER = "x-requested-with"

/**
 * CSRF protection for cookie sessions: state-changing requests must carry a custom header
 * (browsers only allow that cross-site after a CORS preflight we approve) and, when present,
 * an allowed Origin.
 */
export const csrfGuard: RequestHandler = (req, res, next) => {
  if (SAFE_METHODS.has(req.method)) return next()
  const origin = req.get("origin")
  if (req.get(CSRF_HEADER) !== "XMLHttpRequest" || (origin && !Config.allowedOrigins.includes(origin))) {
    res.status(StatusCodes.FORBIDDEN).json({ error: "Request blocked" })
    return
  }
  next()
}
