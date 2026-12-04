import { Server as HttpServer } from "node:http"
import { RequestHandler } from "express"
import { Server } from "socket.io"
import { Config } from "./config"
import { UserModel } from "./models"
import { appointmentEvents } from "./services/events"
import { businessDate } from "./utils/time"

/**
 * Socket.io: pushes appointment changes to the people affected.
 *  - "appointment:created|updated|cancelled" -> the customer (room user:<id>) and all admins
 *  - "availability:changed" -> every signed-in user, so open booking forms refresh their free hours
 *  - "notifications:changed" -> whoever got a new alert-history entry (see services/notifications.ts)
 *  - "hold:taken" -> a customer whose held time an admin just booked
 * Connections are authenticated with the same session cookie as the REST API.
 */
export const initRealtime = (server: HttpServer, sessionMiddleware: RequestHandler) => {
  const io = new Server(server, {
    maxHttpBufferSize: 10_000, // clients never send big messages; refuse large frames early
    cors: { origin: Config.allowedOrigins, credentials: true },
    allowRequest: (req, callback) => {
      const origin = req.headers.origin
      callback(null, !origin || Config.allowedOrigins.includes(origin))
    },
  })

  io.engine.use(sessionMiddleware)

  io.use(async (socket, next) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const userId = (socket.request as any).session?.userId
    const user = userId ? await UserModel.findById(userId).lean() : null
    if (!user) return next(new Error("unauthorized"))
    socket.data.user = { id: String(user._id), isAdmin: Boolean(user.isAdmin) }
    next()
  })

  io.on("connection", (socket) => {
    const { id, isAdmin } = socket.data.user
    socket.join(["users", `user:${id}`, ...(isAdmin ? ["admins"] : [])])
  })

  const unsubscribe = appointmentEvents.subscribe(({ type, appointment, previousDatetime, byAdmin }) => {
    const { customerEmail, ...forCustomer } = appointment
    io.to(`user:${appointment.customerId}`).emit(`appointment:${type}`, {
      appointment: forCustomer,
      previousDatetime,
      byAdmin,
    })
    io.to("admins")
      .except(`user:${appointment.customerId}`)
      .emit(`appointment:${type}`, {
        appointment: { ...forCustomer, customerEmail },
        previousDatetime,
        byAdmin,
      })
    const days = [
      ...new Set([appointment.datetime, previousDatetime].flatMap((d) => (d ? [businessDate(new Date(d))] : []))),
    ]
    io.to("users").emit("availability:changed", { days })
    io.to(`user:${appointment.customerId}`).emit("notifications:changed")
    if (!byAdmin) io.to("admins").except(`user:${appointment.customerId}`).emit("notifications:changed")
  })

  const unsubscribeHolds = appointmentEvents.onAvailability((days) =>
    io.to("users").emit("availability:changed", { days }),
  )
  const unsubscribeTaken = appointmentEvents.onHoldTaken(({ userId, holdId, datetime }) => {
    io.to(`user:${userId}`).emit("hold:taken", { holdId, datetime })
    io.to(`user:${userId}`).emit("notifications:changed")
  })

  io.on("close", () => {
    unsubscribe()
    unsubscribeHolds()
    unsubscribeTaken()
  })
  return io
}
