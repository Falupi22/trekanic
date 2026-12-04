import { config as loadEnv } from "dotenv"

loadEnv()

const env = process.env
const isProduction = env.NODE_ENV === "production"

const required = (name: string, fallback: string): string => {
  const value = env[name]
  if (value) return value
  if (isProduction) throw new Error(`Missing required environment variable ${name}`)
  return fallback
}

const sessionSecret = required("SESSION_SECRET", "dev-only-insecure-session-secret-change-me")
if (isProduction && sessionSecret.length < 32) throw new Error("SESSION_SECRET must be at least 32 characters")

export const Config = {
  isProduction,
  isTest: env.NODE_ENV === "test",
  port: Number(env.PORT ?? 8765),
  dbConnectionString: required("DB_CONNECTION_STRING", "mongodb://localhost:27017/trekanic"),
  sessionSecret,
  /** Comma-separated list of front-end origins allowed to call the API (CORS + CSRF origin check). */
  allowedOrigins: (env.CORS_ORIGINS ?? env.WEB_SERVER_URL ?? "http://localhost:3000,http://localhost:5173")
    .split(",")
    .map((origin) => origin.trim().replace(/\/$/, ""))
    .filter(Boolean),
  /** Workshop opening hours are interpreted in this time zone, wherever the server runs. */
  timeZone: env.BUSINESS_TIME_ZONE ?? "Asia/Jerusalem",
  mail: { user: env.EMAIL, password: env.PASSWORD },
}
