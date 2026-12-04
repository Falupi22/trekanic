import Joi from "joi"
import { StatusCodes } from "http-status-codes"
import { HttpError } from "./errors"

/** Validates and returns a typed copy; unknown keys and wrong types are rejected (blocks NoSQL operator injection). */
export const validate = <T>(schema: Joi.Schema<T>, value: unknown): T => {
  const { error, value: result } = schema.validate(value, { abortEarly: true, stripUnknown: false, convert: true })
  if (error) throw new HttpError(StatusCodes.BAD_REQUEST, error.details[0]?.message ?? "Invalid request")
  return result
}

export const objectId = Joi.string().hex().length(24)
export const isoDay = Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/)
