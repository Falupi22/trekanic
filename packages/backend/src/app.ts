import express from "express"
import session, { Store } from "express-session"
import cors from "cors"
import helmet from "helmet"
import rateLimit from "express-rate-limit"
import { Config } from "./config"
import { loadUser } from "./middleware/auth"
import { errorHandler } from "./middleware/errors"
import { CSRF_HEADER, csrfGuard } from "./middleware/security"
import { appointmentRouter } from "./routes/appointments"
import { catalogRouter } from "./routes/catalog"
import { notificationRouter } from "./routes/notifications"
import { sessionRouter } from "./routes/session"

export const createApp = (sessionStore?: Store) => {
  const app = express()
  app.set("trust proxy", 1) // behind the hosting provider's proxy: needed for secure cookies and per-IP rate limits
  app.disable("x-powered-by")

  const sessionMiddleware = session({
    name: "trekanic.sid",
    secret: Config.sessionSecret,
    store: sessionStore,
    resave: false,
    saveUninitialized: false,
    rolling: true,
    cookie: {
      httpOnly: true,
      secure: Config.isProduction,
      // The front-end lives on another site in production, so the cookie must be cross-site there;
      // CSRF is then blocked by csrfGuard (custom header + Origin allow-list).
      sameSite: Config.isProduction ? "none" : "lax",
      maxAge: 7 * 24 * 60 * 60 * 1000,
    },
  })

  app.use(helmet())
  app.use(
    cors({
      origin: Config.allowedOrigins,
      credentials: true,
      methods: ["GET", "POST", "PATCH", "DELETE"],
      allowedHeaders: ["Content-Type", "Idempotency-Key", CSRF_HEADER],
      maxAge: 600,
    }),
  )
  app.use(rateLimit({ windowMs: 15 * 60 * 1000, limit: 600, standardHeaders: "draft-7", legacyHeaders: false }))
  app.use(express.json({ limit: "20kb" }))
  app.use(sessionMiddleware)
  app.use(csrfGuard)
  app.use(loadUser)

  app.get("/health", (_req, res) => {
    res.json({ ok: true })
  })
  app.use(sessionRouter)
  app.use(catalogRouter)
  app.use(appointmentRouter)
  app.use(notificationRouter)
  app.use((_req, res) => {
    res.status(404).json({ error: "Not found" })
  })
  app.use(errorHandler)

  return { app, sessionMiddleware }
}
