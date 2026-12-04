import mongoose from "mongoose"

// Reject query operators in user-supplied filter values ({ $ne: ... }), as defence in depth against NoSQL injection.
mongoose.set("sanitizeFilter", true)
mongoose.set("strictQuery", true)

export const connectDb = (uri: string) => mongoose.connect(uri)
