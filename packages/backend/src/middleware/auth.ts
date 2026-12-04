import { RequestHandler } from "express"
import { StatusCodes } from "http-status-codes"
import { UserModel } from "../models"
import { HttpError, route } from "./errors"

export interface SessionUser {
  id: string
  email: string
  isAdmin: boolean
}

declare module "express-session" {
  interface SessionData {
    userId?: string
  }
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: SessionUser
    }
  }
}

/** Loads the signed-in user from the database on every request, so role changes apply immediately. */
export const loadUser: RequestHandler = route(async (req, _res, next) => {
  const userId = req.session?.userId
  if (userId) {
    const user = await UserModel.findById(userId).lean()
    if (user) req.user = { id: String(user._id), email: user.email, isAdmin: Boolean(user.isAdmin) }
  }
  next()
})

/** The signed-in user. Use in routes behind requireAuth; answers 401 if there is none. */
export const signedInUser = (req: Express.Request): SessionUser => {
  if (!req.user) throw new HttpError(StatusCodes.UNAUTHORIZED, "Please sign in")
  return req.user
}

export const requireAuth: RequestHandler = (req, _res, next) =>
  next(req.user ? undefined : new HttpError(StatusCodes.UNAUTHORIZED, "Please sign in"))

export const requireAdmin: RequestHandler = (req, _res, next) =>
  next(
    req.user?.isAdmin
      ? undefined
      : new HttpError(req.user ? StatusCodes.FORBIDDEN : StatusCodes.UNAUTHORIZED, "Admins only"),
  )
