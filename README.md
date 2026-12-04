# Trekanic README

Welcome to Trekanic! This README provides all the necessary information about our online platform, which allows exclusive clients to schedule their appointments effortlessly using the internet.

# Screenshots

- Log in ![Alt text](/assets/screenshots/login.png "Log in page")
- Client ![Alt text](/assets/screenshots/client.png "Client page")
- Admin ![Alt text](/assets/screenshots/admin.png "Admin page")

## Table of Contents

- [Introduction](#introduction)
- [Features](#features)
- [Getting Started](#getting-started)
- [User Guide](#user-guide)
- [License](#license)

## Introduction

Trekanic is a premium online scheduling platform designed for exclusive clients who seek convenience and efficiency in managing their appointments. Our mobile-friendly interface ensures that customers can book, modify, and cancel appointments directly from the internet, anytime and anywhere.

## Features

- **Live schedule:** booking, rescheduling and cancelling update every open screen instantly over Socket.IO. Customers get a notification when the workshop moves or cancels their appointment.
- **Only real free times:** the booking form shows only the days and hours a mechanic is actually free. The server guarantees no double booking, even when two people click at the same moment.
- **5-minute holds:** picking a time in the booking form keeps it for you for 5 minutes, with a countdown. If you don't book, it goes back to everyone (stored in MongoDB with an expiry index, no extra services). The workshop comes first: an admin can still book a held time, and the customer who held it is told right away (live and in their alert history). A hold is taken only when no other mechanic is free at that time.
- **Alert history:** a tab with everything that happened to your bookings (or, for admins, what customers did), with an unread badge on the header bell.
- **Admin calendar:** week, day and list views, colour-coded per mechanic with filters. On phones it switches to a list.
- **Email notices:** customers are emailed when an admin edits or cancels their appointment.
- **Accessible & responsive:** keyboard and screen-reader friendly, light and dark mode, works from 320px phones to wide screens.
- **Secure by default:** hashed passwords, session cookies, CORS allowlist, CSRF protection, rate-limited login, per-account limits on bookings and holds, validated input, idempotent booking.

## Getting Started

### Prerequisites

- Node 20+
- MongoDB (or run the in-memory demo below, which needs nothing else)

### Try it in one minute (demo data, nothing saved)

```bash
npm install
npm run demo -w @trekanic/backend     # API on :8765 with sample data
npm run start:frontend                # web app on http://localhost:5173
```

Sign in as `customer@example.com` / `customer-password` or `admin@example.com` / `admin-password`.

### Real setup

1. `npm install` in the repository root (installs both packages).
2. Copy `packages/backend/.env.example` to `packages/backend/.env` and fill it in. In production, `SESSION_SECRET` and `CORS_ORIGINS` are required.
3. Copy `packages/frontend/.env.example` to `packages/frontend/.env`. Set `VITE_API_URL` and, optionally, `VITE_GA_MEASUREMENT_ID` for Google Analytics. Analytics only loads after the visitor accepts the cookie banner.
4. Load CTC's catalogue (service categories with their icons, services and prices, mechanics) from `./assets/data` with `npm run seed -w @trekanic/backend`. It is safe to run again, and products are created automatically from catalog numbers.
5. Create accounts with `npm run create-user -w @trekanic/backend -- <email> <password> [--admin]`. Users from Trekanic 1.x keep working, and their passwords are hashed on first sign-in.
   To answer a privacy deletion request, run `npm run delete-user -w @trekanic/backend -- <email>`. It deletes the account with its appointments, holds, alerts and sessions, and cannot be undone.
   The Privacy Policy (`/privacy`) and Accessibility Statement (`/accessibility`) take the operator and contact email from `packages/frontend/src/legal/site.ts`. If Google Analytics is on, set its data retention to 2 months to match the policy.
6. Run `npm run start:all` for development, or `npm run build:all` and then `npm start -w @trekanic/backend` and host `packages/frontend/dist` (Vercel config included).

### Checks

```bash
npm test          # back-end API, scheduling and Socket.IO tests + front-end tests (incl. axe accessibility scans)
npm run typecheck
```

## User Guide

### Customers

- **Book:** press **Book appointment**, choose the service, enter your bike's catalog number and the problem, then pick a free day and time.
- **Reschedule or cancel:** use the buttons on the appointment card. Cancelling asks for confirmation.
- When you pick a time, it's yours for 5 minutes while you finish the form. If the workshop needs that exact time, you'll get a message and can pick another.
- If the workshop changes your appointment, you'll see it immediately and get an email. Everything is also listed under **Alert history** (the bell at the top).

### Admins

- The schedule shows the current week. Use the arrows, or switch between **Day**, **Week** and **List**. Click a mechanic chip to hide or show their appointments.
- Click an appointment to edit it (including reassigning the mechanic) or cancel it. The customer is notified automatically.

## License

Trekanic is licensed under the [Apache 2.0](LICENSE).

---

If you have any additional questions or need further assistance, please feel free to reach out to our support team.
trekanicmailbot@gmail.com
