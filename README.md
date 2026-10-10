# F.R.E.A.S. — Facility Reservation and Event Approval System

> A capstone project developed for the University of Nueva Caceres (UNC)

---

## Project Description

**F.R.E.A.S.** is a web-based Facility Reservation and Event Approval System designed to streamline the process of booking university facilities for students, faculty, and external guests. It solves the problem of manual, paper-based reservation workflows by providing a digital, role-based approval pipeline that tracks each request from submission through multi-stage authorization to final confirmation. The system also handles equipment allocation and payment management for external clients, ensuring full accountability and real-time visibility across all stakeholders.

---

## Key Features

- **Multi-role access** — Student, Faculty, Staff, Admin (GBMO, VP Administration), and Guest portals
- **Multi-stage approval workflow** — Sequential approval routing with automated notifications at each stage
- **Equipment Management** — Real-time inventory tracking with request, preparation, and return lifecycle
- **Payment Management** — Automated billing for external clients with receipt verification by GBMO staff
- **Real-time Notifications** — In-app alerts for every workflow event (submission, approval, rejection, payment)
- **Audit Logging** — Full history of all critical actions for compliance and accountability
- **Blocked Dates Management** — Admins can mark facilities as unavailable for specific date ranges
- **JWT Authentication** — Secure, token-based authentication with role-based route protection

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | React 19 + TypeScript, Vite, Tailwind CSS, Radix UI, Recharts |
| **Backend** | Node.js + Express.js 5 |
| **ORM** | Prisma 6 |
| **Database** | PostgreSQL (Neon serverless for production) |
| **Authentication** | JSON Web Tokens (JWT) + bcryptjs |
| **Testing** | Vitest + React Testing Library |
| **Deployment** | Vercel (frontend + serverless API) |

---

## Project Structure

```
FREAS PROTOTYPE 1/
├── components/          # React UI components (Dashboard, Forms, Management views)
├── server/
│   └── index.js         # Express.js API server (auth, bookings, approvals, payments)
├── prisma/
│   ├── schema.prisma    # Database schema (Users, Reservations, Equipment, Payments, etc.)
│   └── seed.js          # Database seeder with default users and facilities
├── api/                 # Vercel serverless function entry points
├── lib/                 # Shared utilities and helpers
├── styles/              # Global stylesheets
├── App.tsx              # Root React component with routing
├── main.tsx             # Application entry point
├── vite.config.ts       # Vite bundler configuration
├── vercel.json          # Vercel deployment configuration
```

---

## Installation Guide

Follow these steps to set up the development environment locally.

### Prerequisites

- [Node.js](https://nodejs.org/) v18 or higher
- [npm](https://www.npmjs.com/) v9 or higher
- A PostgreSQL database (local instance or a free [Neon](https://neon.tech/) cloud database)

### 1. Clone the repository

```bash
git clone https://github.com/Jambyyy-23/FREAS-System-Project-Final.git
```

### 2. Navigate to the project directory

```bash
cd "FREAS PROTOTYPE 1"
```

### 3. Install dependencies

```bash
npm install
```

### 4. Configure environment variables

Create a `.env` file in the project root. Use `.env.vercel` as a reference for all required keys.

```env
# Your PostgreSQL connection string (Neon or local)
DATABASE_URL="postgresql://USER:PASSWORD@HOST:PORT/DATABASE?sslmode=require"

# Secret key for signing JWT tokens
JWT_SECRET="your-secret-key-here"
```

### 5. Run database migrations and generate the Prisma client

```bash
npx prisma db push
```

### 6. Seed the database with default users and facilities

```bash
npm run seed
```

### 7. Start the backend API server

Open a **first terminal** and run:

```bash
npm run server
```

The API will be available at `http://localhost:3001`.

### 8. Start the frontend development server

Open a **second terminal** and run:

```bash
npm run dev
```

The application will be available at `http://localhost:5173`.

### Facility image uploads

In Facility Management, choose a JPG, PNG, or WebP image (up to 5 MB) and save the facility. During local development, uploads are stored in `public/venues` and served by the app. For Vercel/serverless deployments, configure persistent object storage for uploads; the serverless filesystem is not durable.

---

## Default Seeded Accounts

After running `npm run seed`, the following accounts are available for testing:

| Role | Email | Password |
|---|---|---|
| Student | `student@unc.edu.ph` | `password123` |
| Faculty | `faculty@unc.edu.ph` | `password123` |
| Admin (GBMO) | `gbmo@unc.edu.ph` | `password123` |
| Admin (VP Admin) | `vpadmin@unc.edu.ph` | `password123` |
| Guest | `guest@example.com` | `password123` |

---

## Running Tests

```bash
npm run test
```

---

## Other Useful Scripts

| Script | Description |
|---|---|
| `npm run dev` | Start the Vite frontend dev server |
| `npm run server` | Start the Express.js backend API |
| `npm run seed` | Seed the database with default data |
| `npm run db:reset` | Drop all data and re-seed from scratch |
| `npm run build` | Build the production frontend bundle |
| `npm run test` | Run the Vitest test suite |

---

## License

This project is developed as an academic capstone submission for **University of Nueva Caceres**.  
All rights reserved © 2026.

