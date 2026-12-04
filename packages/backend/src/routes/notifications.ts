import { Router } from "express"
import { StatusCodes } from "http-status-codes"
import { requireAuth, signedInUser } from "../middleware/auth"
import { route } from "../middleware/errors"
import { listNotifications, markAllRead } from "../services/notifications"

/** The signed-in user's alert history. Users only ever see their own entries. */
export const notificationRouter = Router()
notificationRouter.use("/notifications", requireAuth)

notificationRouter.get(
  "/notifications",
  route(async (req, res) => {
    res.json(await listNotifications(signedInUser(req).id))
  }),
)

notificationRouter.post(
  "/notifications/read",
  route(async (req, res) => {
    await markAllRead(signedInUser(req).id)
    res.status(StatusCodes.NO_CONTENT).end()
  }),
)
