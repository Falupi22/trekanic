import mongoose, { Types } from "mongoose"
import { StatusCodes } from "http-status-codes"
import { HttpError } from "../middleware/errors"
import { SessionUser } from "../middleware/auth"
import { AppointmentModel, IssueCategoryModel, IssueModel, MechanicModel, ProductModel, SlotModel } from "../models"
import { atBusinessHour, HOUR_MS } from "../utils/time"
import { daysInRange, durationHours, freeHoursOnDay, slotStarts, timeProblem } from "./scheduling"

const DUPLICATE_KEY = 11000

const POPULATE = [
  { path: "issue", populate: { path: "category" } },
  { path: "mechanic", select: "fullName" },
  { path: "product", select: "catalogNumber name" },
  { path: "customer", select: "email" },
]

export interface AppointmentDTO {
  id: string
  datetime: string
  durationHours: number
  description: string
  issue: {
    id: string
    description: string
    price: number | null
    category: { id: string; name: string; iconSvg: string }
  }
  product: { catalogNumber: number; name: string }
  mechanic: { id: string; fullName: string }
  customerId: string
  customerEmail?: string
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const toDTO = (doc: any, includeCustomer: boolean): AppointmentDTO => {
  const category = doc.issue?.category ?? {}
  return {
    id: String(doc._id),
    datetime: new Date(doc.datetime).toISOString(),
    durationHours: durationHours(category.duration),
    description: doc.description,
    issue: {
      id: String(doc.issue?._id ?? doc.issue),
      description: doc.issue?.description ?? "",
      price: doc.issue?.price ?? null,
      category: { id: String(category._id ?? ""), name: category.name ?? "", iconSvg: category.iconPath ?? "" },
    },
    product: { catalogNumber: doc.product?.catalogNumber, name: doc.product?.name ?? "" },
    mechanic: { id: String(doc.mechanic?._id ?? doc.mechanic), fullName: doc.mechanic?.fullName ?? "" },
    customerId: String(doc.customer?._id ?? doc.customer),
    ...(includeCustomer ? { customerEmail: doc.customer?.email } : {}),
  }
}

// Server-built operator queries are marked trusted; user input never reaches them (see db.ts sanitizeFilter).
const trusted = <T extends object>(filter: T): T => mongoose.trusted(filter)

const findPopulated = (id: Types.ObjectId | string) => AppointmentModel.findById(id).populate(POPULATE).lean()

export const getIssueDuration = async (issueId: string): Promise<number> => {
  const issue = await IssueModel.findById(issueId).lean()
  if (!issue) throw new HttpError(StatusCodes.BAD_REQUEST, "Unknown issue")
  const category = await IssueCategoryModel.findById(issue.category).lean()
  return durationHours(category?.duration)
}

const shuffle = <T>(items: T[]): T[] =>
  items
    .map((v) => [Math.random(), v] as const)
    .sort((a, b) => a[0] - b[0])
    .map(([, v]) => v)

/** A customer's hold that an admin booking took over. */
export interface TakenHold {
  userId: string
  holdId: string
  datetime: Date
  service?: string
}

/**
 * Claims the slots for one mechanic. Tries `preferred` first, then the others in random order.
 * The unique (mechanic, start) index means a concurrent booking of the same hour fails here.
 *
 * `takeOver` (admins only): when no mechanic is free, a mechanic whose hours are only *held* by
 * customers is used, and those holds are dropped and reported in `takeOver` so the customers can be told.
 * A mechanic who is free is always preferred, so an admin takes a hold only when there is no other way.
 */
const reserveSlots = async (
  appointmentId: Types.ObjectId,
  start: Date,
  hours: number,
  preferred?: string,
  strict = false, // true: only `preferred` will do (an admin picked the mechanic)
  hold: { heldBy?: Types.ObjectId; expiresAt?: Date; heldService?: string } = {},
  takeOver?: TakenHold[],
): Promise<Types.ObjectId | null> => {
  await purgeExpiredHolds()
  const mechanics = (await MechanicModel.find().select("_id").lean()).map((m) => String(m._id))
  const order = preferred ? [preferred, ...shuffle(mechanics.filter((id) => id !== preferred))] : shuffle(mechanics)
  const candidates = preferred && !mechanics.includes(preferred) ? [] : order
  const pool = strict ? candidates.slice(0, 1) : candidates // an explicitly chosen mechanic is busy: don't silently pick another
  const starts = slotStarts(start, hours)

  const tryInsert = async (mechanic: Types.ObjectId) => {
    try {
      await SlotModel.insertMany(
        starts.map((slotStart) => ({ mechanic, start: slotStart, appointment: appointmentId, ...hold })),
        { ordered: true },
      )
      return true
    } catch (error) {
      await SlotModel.deleteMany({ appointment: appointmentId, mechanic })
      if ((error as { code?: number }).code !== DUPLICATE_KEY) throw error
      return false
    }
  }

  for (const mechanicId of pool) {
    const mechanic = new Types.ObjectId(mechanicId)
    if (await tryInsert(mechanic)) return mechanic
  }
  if (!takeOver) return null

  for (const mechanicId of pool) {
    const mechanic = new Types.ObjectId(mechanicId)
    const conflicts = await SlotModel.find({ mechanic, start: trusted({ $in: starts }) }).lean()
    if (!conflicts.length || conflicts.some((slot) => !slot.heldBy)) continue // a real appointment: never overridden
    const holdIds = [...new Set(conflicts.map((slot) => String(slot.appointment)))]
    const holdFilter = {
      appointment: trusted({ $in: holdIds.map((id) => new Types.ObjectId(id)) }),
      heldBy: trusted({ $exists: true }),
    }
    const holdSlots = await SlotModel.find(holdFilter).lean()
    await SlotModel.deleteMany(holdFilter)
    if (await tryInsert(mechanic)) {
      for (const holdId of holdIds) {
        const own = holdSlots.filter((slot) => String(slot.appointment) === holdId)
        if (!own.length) continue // claimed or released in the meantime
        takeOver.push({
          userId: String(own[0].heldBy),
          holdId,
          datetime: new Date(Math.min(...own.map((slot) => slot.start.getTime()))),
          service: own[0].heldService ?? undefined,
        })
      }
      return mechanic
    }
    // Someone booked one of these hours in between: give the customers their holds back.
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    await SlotModel.insertMany(
      holdSlots.map(({ _id, ...slot }) => slot),
      { ordered: false },
    ).catch(() => undefined)
  }
  return null
}

const releaseSlots = (appointmentId: Types.ObjectId | string) => SlotModel.deleteMany({ appointment: appointmentId })

/* ---- holds: "I picked this time, give me a few minutes to confirm" ---- */

export const HOLD_MINUTES = 5
const HOLD_MS = HOLD_MINUTES * 60 * 1000

const purgeExpiredHolds = () => SlotModel.deleteMany({ expiresAt: trusted({ $lte: new Date() }) })

const isActive = (slot: { expiresAt?: Date | null; heldBy?: unknown }, userId: string, now: Date) =>
  !(slot.expiresAt && slot.expiresAt <= now) && String(slot.heldBy ?? "") !== userId // your own hold isn't "busy" for you

/** Holds the time for this user (one hold per user: picking another time replaces it). */
export const holdSlot = async (user: SessionUser, input: { issue: string; datetime: Date }) => {
  const hours = await getIssueDuration(input.issue)
  const problem = timeProblem(input.datetime, hours)
  if (problem) throw new HttpError(StatusCodes.UNPROCESSABLE_ENTITY, problem)
  const released = await releaseHolds(user.id)
  const id = new Types.ObjectId()
  const expiresAt = new Date(Date.now() + HOLD_MS)
  const heldService = (await IssueModel.findById(input.issue).select("description").lean())?.description
  const mechanic = await reserveSlots(id, input.datetime, hours, undefined, false, {
    heldBy: new Types.ObjectId(user.id),
    expiresAt,
    heldService,
  })
  if (!mechanic)
    throw new HttpError(StatusCodes.CONFLICT, "Someone else just picked that time. Please choose another one.")
  return {
    hold: { id: String(id), datetime: input.datetime.toISOString(), expiresAt: expiresAt.toISOString() },
    released,
  }
}

/** Drops the user's holds (all, or one). Returns the start times that became free. */
export const releaseHolds = async (userId: string, holdId?: string): Promise<Date[]> => {
  const filter = { heldBy: userId, ...(holdId ? { appointment: holdId } : {}) }
  const slots = await SlotModel.find(filter).select("start").lean()
  if (slots.length) await SlotModel.deleteMany(filter)
  return slots.map((s) => s.start)
}

/** Turns the user's hold into the appointment's slots, atomically. null = the hold is gone or doesn't match. */
const claimHold = async (
  user: SessionUser,
  holdId: string,
  appointmentId: Types.ObjectId,
  datetime: Date,
  hours: number,
) => {
  const now = new Date()
  const held = await SlotModel.find({ appointment: holdId, heldBy: user.id }).lean()
  const wanted = slotStarts(datetime, hours)
    .map((d) => d.getTime())
    .sort()
    .join()
  const matches =
    held.length > 0 &&
    held.every((s) => s.expiresAt && s.expiresAt > now) &&
    held
      .map((s) => s.start.getTime())
      .sort()
      .join() === wanted
  if (matches) {
    const claimed = await SlotModel.updateMany(
      { appointment: holdId, heldBy: user.id, expiresAt: trusted({ $gt: now }) },
      { $set: { appointment: appointmentId }, $unset: { heldBy: 1, expiresAt: 1 } },
    )
    if (claimed.modifiedCount === held.length) return held[0].mechanic as Types.ObjectId
    await releaseSlots(appointmentId) // expired half-way through: undo the partial claim
  }
  await SlotModel.deleteMany({ appointment: holdId, heldBy: user.id })
  return null
}

const productFor = async (catalogNumber: number) =>
  ProductModel.findOneAndUpdate(
    { catalogNumber },
    { $setOnInsert: { catalogNumber, name: `auto-gen-prod-${catalogNumber}` } },
    { upsert: true, new: true },
  ).lean()

export interface CreateInput {
  issue: string
  description: string
  catalogNumber: number
  datetime: Date
}

export const createAppointment = async (
  user: SessionUser,
  input: CreateInput,
  idempotencyKey?: string,
  holdId?: string,
): Promise<{ appointment: AppointmentDTO; created: boolean; takenHolds: TakenHold[] }> => {
  const customer = new Types.ObjectId(user.id)
  if (idempotencyKey) {
    const existing = await AppointmentModel.findOne({ customer, idempotencyKey }).select("_id").lean()
    if (existing)
      return { appointment: toDTO(await findPopulated(existing._id), user.isAdmin), created: false, takenHolds: [] }
  }

  const hours = await getIssueDuration(input.issue)
  const problem = timeProblem(input.datetime, hours)
  if (problem) throw new HttpError(StatusCodes.UNPROCESSABLE_ENTITY, problem)

  const id = new Types.ObjectId()
  // Use the user's hold when it still covers this time; otherwise try to grab the time directly.
  const takenHolds: TakenHold[] = []
  const mechanic =
    (holdId && (await claimHold(user, holdId, id, input.datetime, hours))) ||
    (await reserveSlots(id, input.datetime, hours, undefined, false, {}, user.isAdmin ? takenHolds : undefined))
  if (!mechanic) throw new HttpError(StatusCodes.CONFLICT, "That time was just taken. Please pick another one.")
  await releaseHolds(user.id) // any other time this user was holding is no longer needed

  try {
    const product = await productFor(input.catalogNumber)
    if (!product) throw new HttpError(StatusCodes.INTERNAL_SERVER_ERROR, "Could not load the product")
    await AppointmentModel.create({
      _id: id,
      issue: input.issue,
      description: input.description,
      datetime: input.datetime,
      customer,
      mechanic,
      product: product._id,
      idempotencyKey,
    })
  } catch (error) {
    await releaseSlots(id)
    if ((error as { code?: number }).code === DUPLICATE_KEY && idempotencyKey) {
      return createAppointment(user, input, idempotencyKey) // a concurrent retry won: return its result
    }
    throw error
  }
  return { appointment: toDTO(await findPopulated(id), user.isAdmin), created: true, takenHolds }
}

/** Fetches an appointment the user may change: their own, or any for admins. */
const loadOwned = async (user: SessionUser, id: string) => {
  const appointment = await AppointmentModel.findById(id).lean()
  if (!appointment || (!user.isAdmin && String(appointment.customer) !== user.id)) {
    throw new HttpError(StatusCodes.NOT_FOUND, "Appointment not found") // same answer for "not yours", so ids can't be probed
  }
  if (!user.isAdmin && appointment.datetime.getTime() < Date.now()) {
    throw new HttpError(StatusCodes.UNPROCESSABLE_ENTITY, "Past appointments can't be changed")
  }
  return appointment
}

export interface UpdateInput {
  issue?: string
  description?: string
  catalogNumber?: number
  datetime?: Date
  mechanic?: string // admins only
}

export const updateAppointment = async (user: SessionUser, id: string, input: UpdateInput) => {
  if (input.mechanic && !user.isAdmin) throw new HttpError(StatusCodes.FORBIDDEN, "Only admins can assign mechanics")
  const original = await loadOwned(user, id)

  const issue = input.issue ?? String(original.issue)
  const datetime = input.datetime ?? original.datetime
  const hours = await getIssueDuration(issue)
  const timeChanged =
    datetime.getTime() !== original.datetime.getTime() ||
    issue !== String(original.issue) ||
    (input.mechanic !== undefined && input.mechanic !== String(original.mechanic))

  let mechanic = original.mechanic
  const takenHolds: TakenHold[] = []
  if (timeChanged) {
    const problem = timeProblem(datetime, hours)
    if (problem) throw new HttpError(StatusCodes.UNPROCESSABLE_ENTITY, problem)

    // Release our own slots first so moving within an overlapping window works; restore them on failure.
    const previousSlots = await SlotModel.find({ appointment: original._id }).lean()
    await releaseSlots(original._id)
    const keepSameMechanic = datetime.getTime() === original.datetime.getTime() && !input.mechanic
    const preferred = input.mechanic ?? (keepSameMechanic ? String(original.mechanic) : undefined)
    const reserved = await reserveSlots(
      original._id,
      datetime,
      hours,
      preferred,
      Boolean(input.mechanic),
      {},
      user.isAdmin ? takenHolds : undefined,
    )
    if (!reserved) {
      await SlotModel.insertMany(
        previousSlots.map(({ mechanic: m, start, appointment }) => ({ mechanic: m, start, appointment })),
        { ordered: false },
      ).catch(() => undefined)
      throw new HttpError(
        StatusCodes.CONFLICT,
        input.mechanic ? "That mechanic is busy at this time" : "That time is no longer available",
      )
    }
    mechanic = reserved
  }

  const update: Record<string, unknown> = { issue, datetime, mechanic }
  if (input.description !== undefined) update.description = input.description
  if (input.catalogNumber !== undefined) {
    const product = await productFor(input.catalogNumber)
    if (!product) throw new HttpError(StatusCodes.INTERNAL_SERVER_ERROR, "Could not load the product")
    update.product = product._id
  }
  await AppointmentModel.updateOne({ _id: original._id }, { $set: update })

  return {
    appointment: toDTO(await findPopulated(original._id), user.isAdmin),
    previousDatetime: original.datetime.toISOString(),
    customerId: String(original.customer),
    takenHolds,
  }
}

export const cancelAppointment = async (user: SessionUser, id: string) => {
  const original = await loadOwned(user, id)
  const populated = await findPopulated(original._id)
  await AppointmentModel.deleteOne({ _id: original._id })
  await releaseSlots(original._id)
  return toDTO(populated, true)
}

export const listForCustomer = async (user: SessionUser) => {
  const docs = await AppointmentModel.find({ customer: user.id }).sort({ datetime: -1 }).populate(POPULATE).lean()
  return docs.map((doc) => toDTO(doc, false))
}

export const listInRange = async (from: Date, to: Date) => {
  const docs = await AppointmentModel.find({ datetime: trusted({ $gte: from, $lt: to }) })
    .sort({ datetime: 1 })
    .populate(POPULATE)
    .lean()
  return docs.map((doc) => toDTO(doc, true))
}

/** Free start hours per day. `exclude` = the appointment being rescheduled (its own slots don't count as busy). */
export const availability = async (from: string, days: number, issue: string, user: SessionUser, exclude?: string) => {
  if (exclude) await loadOwned(user, exclude)
  const hours = await getIssueDuration(issue)
  const range = daysInRange(from, days)
  const start = atBusinessHour(range[0], 0)
  const end = new Date(atBusinessHour(range[range.length - 1], 0).getTime() + 24 * HOUR_MS)

  const mechanicIds = (await MechanicModel.find().select("_id").lean()).map((m) => String(m._id))
  const now = new Date()
  const slots = (
    await SlotModel.find({
      start: trusted({ $gte: start, $lt: end }),
      ...(exclude ? { appointment: trusted({ $ne: new Types.ObjectId(exclude) }) } : {}),
    }).lean()
  ).filter((slot) => isActive(slot, user.id, now) && !(user.isAdmin && slot.heldBy)) // admins may take a time a customer is only holding

  const busy = new Map<string, Set<number>>()
  for (const slot of slots) {
    const key = String(slot.mechanic)
    const times = busy.get(key) ?? new Set<number>()
    times.add(slot.start.getTime())
    busy.set(key, times)
  }
  return Object.fromEntries(range.map((day) => [day, freeHoursOnDay(day, hours, mechanicIds, busy)]))
}

/** Creates slot records for future appointments made before slots existed (Trekanic 1.x data). Safe to run repeatedly. */
export const syncSlots = async () => {
  const future = await AppointmentModel.find({ datetime: trusted({ $gte: new Date() }) })
    .populate({ path: "issue", populate: { path: "category" } })
    .lean()
  for (const appointment of future) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const hours = durationHours((appointment.issue as any)?.category?.duration)
    const docs = slotStarts(appointment.datetime, hours).map((start) => ({
      mechanic: appointment.mechanic,
      start,
      appointment: appointment._id,
    }))
    await SlotModel.insertMany(docs, { ordered: false }).catch(() => undefined)
  }
}
