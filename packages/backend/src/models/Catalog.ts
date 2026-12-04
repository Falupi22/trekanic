import mongoose, { Schema } from "mongoose"

const issueCategorySchema = new Schema({
  name: { type: String, required: true },
  duration: { type: Number, required: true }, // hours
  iconPath: { type: String }, // inline SVG markup
})
export const IssueCategoryModel = mongoose.model("IssueCategory", issueCategorySchema, "issueCategories")

const issueSchema = new Schema({
  catalogNumber: { type: Number },
  description: { type: String, required: true },
  price: { type: Number },
  category: { type: Schema.Types.ObjectId, ref: "IssueCategory", required: true },
})
export const IssueModel = mongoose.model("Issue", issueSchema, "issues")

const productSchema = new Schema({
  name: { type: String, required: true },
  catalogNumber: { type: Number, required: true, index: true },
})
export const ProductModel = mongoose.model("Product", productSchema, "products")

const mechanicSchema = new Schema({ fullName: { type: String, required: true } })
export const MechanicModel = mongoose.model("Mechanic", mechanicSchema, "mechanics")

const alertSchema = new Schema({ date: { type: Date, required: true }, title: { type: String, required: true } })
export const AlertModel = mongoose.model("Alert", alertSchema, "alerts")
