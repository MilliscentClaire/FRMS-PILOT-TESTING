# F.R.M.S. — Facility Reservation Management System

> A web-based capstone project developed for the **University of Nueva Caceres (UNC)**

---

## Project Description

**F.R.M.S.** (Facility Reservation Management System) is an intelligent, web-based management platform designed to automate and streamline the facility reservation, equipment allocation, and event authorization lifecycles at the University of Nueva Caceres. 

Moving beyond basic static form digitization, F.R.M.S. integrates an automated end-to-end transactional workflow:
- A progressive **5-Step Reservation Wizard** enforcing dynamic business rules and lead-time constraints.
- Real-time **Facility Profiling** with pre-correlated, permanently bundled room amenities.
- **Dynamic Equipment Co-Reservation** with database concurrency control preventing inventory double-booking across overlapping schedules.
- **Simultaneous (Parallel) Approval Routing** with departmental checkbox visibility restriction and delegated sub-roles.
- An **Itemized Billing & Accountant Verification Portal** allowing University Accountants to cross-reference uploaded Official Receipts (OR) with locked fee line-items.

---

## Key Features

- **Multi-Role Access Control (RBAC)** — Dedicated dashboards for Students, Faculty, Department Heads/Deans, Venue Coordinators, Safety Officers, Accountants, GBMO Staff, VP Administration, and External Guests.
- **Facility Profiling & Bundled Amenities** — Categorized venue profiles (Academic, Sports, Administrative, Multi-purpose) with permanently bundled amenities (e.g., Pavilion chairs, PA systems) locked in upon selection.
- **Dynamic Co-Reservation Stock Engine** — Equipment availability is calculated against overlapping approved schedules in real-time, preventing double-booking errors.
- **Simultaneous (Parallel) & Sequential Approval Engine** — Conditional approval routing for frontline evaluators (Safety, Dean, Venue In-charge, GBMO, NSTP for LED Wall, ICT for Computer Labs) with individual checkbox visibility.
- **Sports Development Office Co-Approval** — The Sports Development Office shares approval responsibility with GBMO for Sports Palace reservations only.
- **Calendar-First Dashboard** — Interactive month/week schedules, role-aware pending approval cues, department/facility/status filters, and quick links to approvals and resource tracking.
- **User-Bound Endorsement Delegation (Proxy Dashboard)** — Approvers (such as Department Heads, Deans, or ICT Heads) can issue a 6-character endorsement code assigned to a specific faculty/staff member (`delegateUserId`). Signing in with that code grants the assigned delegate a temporary **Delegated Approvals Dashboard** scoped strictly to the issuer's pending sign-offs.
- **Progressive 5-Step Reservation Wizard** — Step-by-step guidance (Activity Details $\rightarrow$ Venue Selection $\rightarrow$ Correlated Resources $\rightarrow$ Personnel Services $\rightarrow$ Review & Submit) with strict 3-day advance lead-time enforcement (automatically locking dates within the next 3 days).
- **Guest Billing & Accountant Verification Portal** — Automatic itemized PDF Invoice calculation with dedicated receipt image viewer and Official Receipt (OR#) validation ledger.
- **Equipment Dispatch & Condition Tracking** — Logistics checkout logging with printable release slips and post-event return condition reports (Good vs. Damaged/Missing).
- **Maintenance & Blackout Management** — GBMO admins can designate emergency repair dates that instantly reflect on the calendar.
- **Audit Logging & Real-Time Alerts** — Immutable history of all administrative sign-offs, rejections, and inventory adjustments.

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | React 19, TypeScript, Vite, Tailwind CSS, Radix UI, Lucide Icons |
| **Backend API** | Node.js, Express.js |
| **Database & ORM** | MySQL (via XAMPP / local server), Prisma ORM |
| **Authentication** | JSON Web Tokens (JWT) + bcryptjs password hashing |
| **Testing** | Vitest + React Testing Library |

---

## Project Structure

```
FREAS PROTOTYPE 1/
├── components/          # React UI components
│   ├── request-form/    # Progressive 5-step reservation wizard components
│   ├── ui/              # Radix UI design system primitives
│   ├── CalendarView.tsx # Primary dashboard calendar, filters, and approval quick views
│   ├── FacilityManagement.tsx  # Venue profiling & bundled amenity setup
│   ├── RequestTracking.tsx     # Student & guest visual progress tracker
│   ├── PaymentManagement.tsx   # Accountant OR verification portal
│   ├── EquipmentManagement.tsx # Inventory co-reservation & dispatch logs
│   ├── Endorsements.tsx        # User-bound proxy endorsement code assignment & email dispatch
│   ├── FacultyApprovals.tsx    # Faculty, Dean, & Delegated Proxy approval workspace
│   └── AdminApprovals.tsx      # Multi-stage parallel approval queues
├── server/
│   └── index.js         # Central Express.js backend API (Auth, Bookings, Approvals, Payments)
├── prisma/
│   ├── schema.prisma    # Relational MySQL database schema
│   └── seed.js          # Database seeder with realistic UNC accounts and venues
├── lib/                 # Shared utilities, JWT helpers & API client
├── public/              # Static public assets and uploaded venue images
├── App.tsx              # Application root with role-based routing
└── vite.config.ts       # Vite configuration with API backend proxy (port 3001)
```

---

## Local Installation Guide

Follow these steps to set up and run the system locally using **XAMPP MySQL**.

### Prerequisites

- [Node.js](https://nodejs.org/) v18 or higher
- [XAMPP](https://www.apachefriends.org/) (for Apache & MySQL)
- Git

### 1. Clone the repository

```bash
git clone https://github.com/Jambyyy-23/FREAS-System-Project-Final.git
```

### 2. Navigate to the project directory

```bash
cd FREAS-System-Project-Final
```

### 3. Install dependencies

```bash
npm install
```

### 4. Start XAMPP MySQL and create database

1. Open the **XAMPP Control Panel** and start **MySQL** (and Apache).
2. Open phpMyAdmin at `http://localhost/phpmyadmin`.
3. Create a new database named **`freas_db`**.

### 5. Configure environment variables

Create a `.env` file in the project root:

```env
DATABASE_URL="mysql://root:@localhost:3306/freas_db"
JWT_SECRET="freas-unc-super-secret-jwt-key-2026-change-in-production"
```

### 6. Push database schema & seed realistic data

```bash
npx prisma db push
node prisma/seed.js
```

*(Or run `npm run seed` / `npm run db:reset`)*

### 7. Start the backend API server

In your **first terminal**:

```bash
npm run server
```

The API will start at `http://localhost:3001`.

### 8. Start the frontend development server

In a **second terminal**:

```bash
npm run dev
```

Open `http://localhost:5173` in your browser.

---

## Default Testing Accounts

| Role / Function | Email | Password |
|---|---|---|
| **Student** | `student@unc.edu.ph` | `student123` |
| **Faculty / Adviser** | `faculty.advisor@unc.edu.ph` | `faculty123` |
| **Academic Dean (EA)** | `dean.ea@unc.edu.ph` | `faculty123` |
| **GBMO Admin** | `admin.gbmo@unc.edu.ph` | `admin123` |
| **Sports Development Office Admin** | `admin.sportsdev@unc.edu.ph` | `sports123` |
| **Safety Officer** | `safety.officer@unc.edu.ph` | `safety123` |
| **University Accountant** | `accountant@unc.edu.ph` | `accountant123` |
| **VP Administration** | `admin.vp@unc.edu.ph` | `admin123` |
| **External Guest** | `guest@example.com` | `guest123` |

---

## Available Scripts

| Script | Command | Description |
|---|---|---|
| **Frontend Server** | `npm run dev` | Launches Vite frontend on `http://localhost:5173` |
| **Backend Server** | `npm run server` | Launches Express server on `http://localhost:3001` |
| **Seed Database** | `npm run seed` | Seeds default UNC venues, resources & accounts |
| **Reset Database** | `npm run db:reset` | Wipes and re-seeds MySQL `freas_db` schema |
| **Build Bundle** | `npm run build` | Compiles production TypeScript bundle |
| **Unit Tests** | `npm run test` | Executes Vitest test suite |

---

## License & Academic Attribution

This project is developed as an academic capstone research submission for the **School of Computer and Information Sciences (SCIS)** at the **University of Nueva Caceres (UNC)**.  
All rights reserved © 2026.
