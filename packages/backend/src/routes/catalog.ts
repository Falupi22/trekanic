import { Router } from "express"
import { requireAuth } from "../middleware/auth"
import { route } from "../middleware/errors"
import { AlertModel, IssueCategoryModel, IssueModel } from "../models"
import { durationHours } from "../services/scheduling"

export const catalogRouter = Router()
catalogRouter.use(requireAuth)

/** Services the workshop offers, grouped by category. */
catalogRouter.get(
  "/issues",
  route(async (_req, res) => {
    const [categories, issues] = await Promise.all([
      IssueCategoryModel.find().lean(),
      IssueModel.find().sort({ description: 1 }).lean(),
    ])
    res.json(
      categories.map((category) => ({
        id: String(category._id),
        name: category.name,
        iconSvg: category.iconPath ?? "",
        durationHours: durationHours(category.duration),
        issues: issues
          .filter((issue) => String(issue.category) === String(category._id))
          .map((issue) => ({ id: String(issue._id), description: issue.description, price: issue.price ?? null })),
      })),
    )
  }),
)

catalogRouter.get(
  "/alerts",
  route(async (_req, res) => {
    const alerts = await AlertModel.find().sort({ date: -1 }).limit(20).lean()
    res.json(alerts.map((alert) => ({ id: String(alert._id), date: alert.date, title: alert.title })))
  }),
)
