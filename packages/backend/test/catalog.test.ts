import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { IssueCategoryModel, IssueModel, MechanicModel, UserModel } from "../src/models"
import { importCatalog } from "../src/seed/catalog"
import { startDb, stopDb } from "./helpers"

beforeAll(startDb)
afterAll(stopDb)

describe("catalog import", () => {
  it("loads the workshop's categories, services and mechanics, and is safe to run twice", async () => {
    const first = await importCatalog()
    await importCatalog()
    expect(await IssueCategoryModel.countDocuments()).toBe(first.categories)
    expect(await IssueModel.countDocuments()).toBe(first.issues)
    expect(await MechanicModel.countDocuments()).toBe(first.mechanics)
    expect(first.categories).toBeGreaterThan(0)
    expect(first.issues).toBeGreaterThan(0)

    const category = await IssueCategoryModel.findOne().lean()
    if (!category) throw new Error("category not found")
    expect(typeof category.duration).toBe("number")
    expect(category.iconPath).toContain("<svg")
    expect(await UserModel.countDocuments()).toBe(0) // never imports accounts (the export has plaintext passwords)
  })
})
