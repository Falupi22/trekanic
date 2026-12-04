import { Request, Router } from "express"
import rateLimit from "express-rate-limit"
import Joi from "joi"
import { StatusCodes } from "http-status-codes"
import { requireAdmin, requireAuth, signedInUser } from "../middleware/auth"
import { HttpError, route } from "../middleware/errors"
import { isoDay, objectId, validate } from "../middleware/validate"
import { MechanicModel } from "../models"
import {
  availability,
  cancelAppointment,
  createAppointment,
  HOLD_MINUTES,
  holdSlot,
  listForCustomer,
  listInRange,
  releaseHolds,
  updateAppointment,
} from "../services/appointments"
import { announce, announceHoldsTaken } from "../services/notifications"
import { appointmentEvents } from "../services/events"
import { businessDate } from "../utils/time"

const fields = {
  issue: objectId,
  description: Joi.string().trim().min(1).max(250),
  catalogNumber: Joi.number().integer().min(1).max(999_999_999),
  datetime: Joi.date().iso(),
}
const createSchema = Joi.object({
  issue: fields.issue.required(),
  description: fields.description.required(),
  catalogNumber: fields.catalogNumber.required(),
  datetime: fields.datetime.required(),
  holdId: objectId,
})
const holdSchema = Joi.object({ issue: fields.issue.required(), datetime: fields.datetime.required() })
const updateSchema = Joi.object({ ...fields, mechanic: objectId }).min(1)
const availabilitySchema = Joi.object({
  from: isoDay.required(),
  days: Joi.number().integer().min(1).max(62).default(31),
  issue: objectId.required(),
  exclude: objectId,
})
const rangeSchema = Joi.object({
  from: Joi.date().iso().required(),
  to: Joi.date().iso().greater(Joi.ref("from")).required(),
})
const idSchema = objectId.required()
const idempotencySchema = Joi.string()
  .max(100)
  .pattern(/^[\w-]+$/)

/**
 * Per-account limits on top of the global per-IP limit (app.ts), so one busy or buggy client
 * can't flood the database. Generous for people, tight for scripts.
 */
const perUser = (limit: number, minutes: number) =>
  rateLimit({
    windowMs: minutes * 60 * 1000,
    limit,
    keyGenerator: (req: Request) => `user:${signedInUser(req).id}`, // runs after requireAuth
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { error: "Too many changes in a short time. Please wait a minute and try again." },
  })
const writeLimiter = perUser(30, 10)
const holdLimiter = perUser(60, 10)

const daysOf = (...dates: (Date | string)[]) => [...new Set(dates.map((d) => businessDate(new Date(d))))]
/** Tells open booking forms that free hours changed now, and again when the hold runs out. */
const announceHoldChange = (dates: (Date | string)[], expiresAt?: string) => {
  appointmentEvents.availabilityChanged(daysOf(...dates))
  if (expiresAt)
    setTimeout(() => appointmentEvents.availabilityChanged(daysOf(...dates)), HOLD_MINUTES * 60 * 1000 + 1000).unref()
}

export const appointmentRouter = Router()
appointmentRouter.use(requireAuth)

appointmentRouter.post(
  "/appointments/holds",
  holdLimiter,
  route(async (req, res) => {
    const input = validate(holdSchema, req.body)
    const { hold, released } = await holdSlot(signedInUser(req), input)
    announceHoldChange([...released, hold.datetime], hold.expiresAt)
    res.status(StatusCodes.CREATED).json(hold)
  }),
)

appointmentRouter.delete(
  "/appointments/holds/:id",
  holdLimiter,
  route(async (req, res) => {
    const id = validate(idSchema, req.params.id)
    announceHoldChange(await releaseHolds(signedInUser(req).id, id))
    res.status(StatusCodes.NO_CONTENT).end()
  }),
)

appointmentRouter.get(
  "/appointments",
  route(async (req, res) => {
    res.json(await listForCustomer(signedInUser(req)))
  }),
)

appointmentRouter.get(
  "/appointments/availability",
  route(async (req, res) => {
    const { from, days, issue, exclude } = validate(availabilitySchema, req.query)
    res.json(await availability(from, days, issue, signedInUser(req), exclude))
  }),
)

appointmentRouter.post(
  "/appointments",
  writeLimiter,
  route(async (req, res) => {
    const { holdId, ...input } = validate(createSchema, req.body)
    const key = validate(idempotencySchema, req.get("idempotency-key"))
    const { appointment, created, takenHolds } = await createAppointment(signedInUser(req), input, key, holdId)
    if (created) await announce({ type: "created", appointment, byAdmin: signedInUser(req).isAdmin })
    await announceHoldsTaken(takenHolds)
    res.status(created ? StatusCodes.CREATED : StatusCodes.OK).json(appointment)
  }),
)

appointmentRouter.patch(
  "/appointments/:id",
  writeLimiter,
  route(async (req, res) => {
    const id = validate(idSchema, req.params.id)
    const input = validate(updateSchema, req.body)
    const { appointment, previousDatetime, customerId, takenHolds } = await updateAppointment(
      signedInUser(req),
      id,
      input,
    )
    await announce({
      type: "updated",
      appointment,
      previousDatetime,
      byAdmin: signedInUser(req).isAdmin && customerId !== signedInUser(req).id,
    })
    await announceHoldsTaken(takenHolds)
    res.json(appointment)
  }),
)

appointmentRouter.delete(
  "/appointments/:id",
  writeLimiter,
  route(async (req, res) => {
    const id = validate(idSchema, req.params.id)
    const appointment = await cancelAppointment(signedInUser(req), id)
    await announce({
      type: "cancelled",
      appointment,
      byAdmin: signedInUser(req).isAdmin && appointment.customerId !== signedInUser(req).id,
    })
    res.status(StatusCodes.NO_CONTENT).end()
  }),
)

/* ---- admin ---- */

appointmentRouter.get(
  "/admin/appointments",
  requireAdmin,
  route(async (req, res) => {
    const { from, to } = validate(rangeSchema, req.query)
    if (to.getTime() - from.getTime() > 62 * 24 * 60 * 60 * 1000)
      throw new HttpError(StatusCodes.BAD_REQUEST, "Range is too long")
    res.json(await listInRange(from, to))
  }),
)

appointmentRouter.get(
  "/admin/mechanics",
  requireAdmin,
  route(async (_req, res) => {
    const mechanics = await MechanicModel.find().sort({ fullName: 1 }).lean()
    res.json(mechanics.map((m) => ({ id: String(m._id), fullName: m.fullName })))
  }),
)
