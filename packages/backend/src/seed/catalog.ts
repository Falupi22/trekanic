import { readFileSync } from "node:fs"
import path from "node:path"
import { EJSON } from "bson"
import { IssueCategoryModel, IssueModel, MechanicModel } from "../models"

/** The workshop's real catalogue (CTC), exported from MongoDB into assets/data. */
export const DATA_DIR = path.resolve(__dirname, "../../../../assets/data")

const load = <T>(file: string): T[] => EJSON.parse(readFileSync(path.join(DATA_DIR, file), "utf-8")) as T[]

interface Doc {
  _id: unknown
  [key: string]: unknown
}

/** Inserts or updates by _id, so running it again never creates duplicates. Returns the number of documents written. */
const upsertAll = async (
  model: { bulkWrite: (ops: never[]) => Promise<unknown> },
  docs: Doc[],
  pick: (doc: Doc) => Record<string, unknown>,
) => {
  const ops = docs.map((doc) => ({
    updateOne: { filter: { _id: doc._id }, update: { $set: pick(doc) }, upsert: true },
  }))
  if (ops.length) await model.bulkWrite(ops as never[])
  return ops.length
}

/** Imports service categories (with their icons), services and mechanics. Users and appointments are never imported. */
export const importCatalog = async () => ({
  categories: await upsertAll(IssueCategoryModel, load("test.issueCategories.json"), (d) => ({
    name: d.name,
    duration: Number(d.duration),
    iconPath: d.iconPath,
  })),
  issues: await upsertAll(IssueModel, load("test.issues.json"), (d) => ({
    description: d.description,
    price: d.price == null ? undefined : Number(d.price),
    catalogNumber: d.catalogNumber == null ? undefined : Number(d.catalogNumber),
    category: d.category,
  })),
  mechanics: await upsertAll(MechanicModel, load("test.mechanics.json"), (d) => ({ fullName: d.fullName })),
})
