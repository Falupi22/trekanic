import { Router } from "express"
import rateLimit from "express-rate-limit"
import Joi from "joi"
import { StatusCodes } from "http-status-codes"
import { requireAuth } from "../middleware/auth"
import { HttpError, route } from "../middleware/errors"
import { validate } from "../middleware/validate"
import { verifyCredentials } from "../services/auth"

const loginSchema = Joi.object({
  email: Joi.string().email().max(254).required(),
  password: Joi.string().min(1).max(200).required(),
})

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true, // only failed attempts count towards the lockout
  standardHeaders: "draft-7",
  legacyHeaders: false,
  keyGenerator: (req) => `${req.ip}|${String(req.body?.email ?? "").toLowerCase()}`,
  message: { error: "Too many sign-in attempts. Please wait a few minutes." },
})

export const sessionRouter = Router()

sessionRouter.post(
  "/login",
  loginLimiter,
  route(async (req, res) => {
    const { email, password } = validate(loginSchema, req.body)
    const user = await verifyCredentials(email, password)
    if (!user) throw new HttpError(StatusCodes.UNAUTHORIZED, "Wrong email or password")

    // New session id on sign-in prevents session fixation.
    await new Promise<void>((resolve, reject) => req.session.regenerate((err) => (err ? reject(err) : resolve())))
    req.session.userId = String(user._id)
    res.json({ id: String(user._id), email: user.email, isAdmin: Boolean(user.isAdmin) })
  }),
)

sessionRouter.post(
  "/logout",
  route(async (req, res) => {
    await new Promise<void>((resolve) => req.session.destroy(() => resolve()))
    res.clearCookie("trekanic.sid")
    res.status(StatusCodes.NO_CONTENT).end()
  }),
)

sessionRouter.get("/session", requireAuth, (req, res) => {
  res.json(req.user)
})
