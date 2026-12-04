import nodemailer from "nodemailer"
import { formatInTimeZone } from "date-fns-tz"
import { Config } from "../config"
import { AppointmentEvent } from "./events"

const transporter =
  Config.mail.user && Config.mail.password
    ? nodemailer.createTransport({
        host: "smtp.gmail.com",
        port: 587,
        secure: false,
        auth: { user: Config.mail.user, pass: Config.mail.password },
      })
    : null

const when = (iso: string) => formatInTimeZone(new Date(iso), Config.timeZone, "EEEE, d MMMM yyyy 'at' HH:mm")

/** Emails the customer when an admin changes or cancels their appointment. */
export const notifyCustomerByEmail = async ({ type, appointment, previousDatetime, byAdmin }: AppointmentEvent) => {
  if (!transporter || !byAdmin || type === "created" || !appointment.customerEmail) return
  const subject =
    type === "cancelled" ? "Your Trekanic appointment was cancelled" : "Your Trekanic appointment was changed"
  const lines =
    type === "cancelled"
      ? [
          `Your appointment on ${when(appointment.datetime)} (${
            appointment.issue.description
          }) was cancelled by the workshop.`,
        ]
      : [
          "The workshop updated your appointment.",
          previousDatetime && previousDatetime !== appointment.datetime ? `Was: ${when(previousDatetime)}` : "",
          `Now: ${when(appointment.datetime)}`,
          `Service: ${appointment.issue.description}`,
          `Mechanic: ${appointment.mechanic.fullName}`,
        ]
  try {
    await transporter.sendMail({
      from: Config.mail.user,
      to: appointment.customerEmail,
      subject,
      text: lines.filter(Boolean).join("\n"),
    })
  } catch (error) {
    console.error("Failed to send email", error)
  }
}
