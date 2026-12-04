import { defineConfig } from "vitest/config"

export default defineConfig({
  test: {
    environment: "node",
    env: { NODE_ENV: "test", CORS_ORIGINS: "http://localhost:5173", BUSINESS_TIME_ZONE: "Asia/Jerusalem" },
    testTimeout: 30000,
    hookTimeout: 180000,
    fileParallelism: false,
  },
})
