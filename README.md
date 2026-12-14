# Coders Club — GPREC

A full-stack **MERN** club management, event registration, and community portal built for **Coders Club (GPREC)**. It provides a public showcase landing page along with a role-based dashboard for **Super Admins**, **Admins**, **Club Members**, and **Students**.

---

## Table of Contents

- [Tech Stack](#tech-stack)
- [Features Implemented](#features-implemented)
- [Role-Based Access Control (RBAC)](#role-based-access-control-rbac)
- [Project Structure](#project-structure)
- [Database Models](#database-models)
- [API Endpoints](#api-endpoints)
- [Frontend Routes](#frontend-routes)
- [Getting Started](#getting-started)
- [Current Implementation Notes](#current-implementation-notes)

---

## Tech Stack

### Frontend
- **Framework:** React 19 + Vite 8
- **Routing:** React Router DOM v7
- **Styling:** Tailwind CSS 3 (`class`-based dark mode, custom `primary` / `secondary` / `accent` palette, Poppins font)
- **Animations & Charts:** Framer Motion, Recharts
- **HTTP Client & Icons:** Axios, React Icons (`hi2`, `si`)

### Backend
- **Runtime & Framework:** Node.js + Express 5
- **Database:** MongoDB + Mongoose 9
- **Authentication & Security:** JWT (`jsonwebtoken`), `bcryptjs`, `cookie-parser`, `cors`, `express-validator`
- **File Uploads & Media:** Multer (memory storage, 5 MB image limit) + Cloudinary (with automatic placeholder fallback when credentials are omitted)

---

## Features Implemented

- **Public Landing Page (`/`):** Sticky glassmorphic navbar, animated stat counters, About, Events, Team, Gallery, Contact sections, and Join Us CTA.
- **Authentication & Session Handling:**
  - Student registration (`/register`), login (`/login`), and session restoration validated against `GET /api/auth/me` (respecting `isActive` status).
  - Guest-only routes redirect authenticated users to `/dashboard`, and protected routes enforce role access.
  - Password reset flow (`POST /api/auth/forgot-password` and `POST /api/auth/reset-password`) with SHA-256 hashed, 15-minute single-use tokens and optional transactional email via `RESEND_API_KEY`.
- **Role-Tailored Dashboards & Navigation:**
  - Dynamic collapsible sidebar (`Sidebar.jsx`), top navbar with global search (`/dashboard/search`), unread notifications badge, dark/light theme toggle (`ThemeContext`), and role-specific home dashboards (`Home.jsx`).
- **Event Management & Ticketing:**
  - Browse/filter events by category (`workshop`, `hackathon`, `competition`, `seminar`, `webinar`, `other`) and status (`upcoming`, `ongoing`, `completed`).
  - Admin/SuperAdmin event creation & editing (`/dashboard/events/create`, `/dashboard/events/:id/edit`) with banner upload, coordinators, rules, sponsors, resources, and capacity limits.
  - Student event registration generating unique ticket IDs (`CC-GPREC-XXXXXXXX`), duplicate registration prevention, seat availability validation, cancellation, and post-event feedback submission.
  - Admin registration management (`/dashboard/admin/registrations`) with approval/rejection and ticket check-in (`POST /api/registrations/checkin`).
- **User & Admin Management:**
  - SuperAdmin user management (`/dashboard/superadmin/users`) to search/filter users, change roles (`student`, `member`, `admin`), toggle active status, and delete non-superadmin users.
  - Add Admin workflow (`/dashboard/admin/add-admin`) accessible to both Admins and SuperAdmins.
- **Club Teams & Batches:**
  - Batch-wise core team directory (`/dashboard/teams`, `/dashboard/teams/:teamId/batch`) with group photos, positions, domains, skills, and social links.
- **Media Gallery:**
  - Categorized photo/media gallery (`workshops`, `hackathons`, `competitions`, `club_activities`) with admin upload and delete support.
- **Notifications System:**
  - Targeted announcements by Admins/SuperAdmins (`All`, `All Members`/`Members Only`, `Admins Only`), unread counter polling/context, mark-as-read, and mark-all-read.
- **Analytics, Leaderboard, System Settings & Certificates:**
  - Analytics dashboard (`/dashboard/analytics`) powered by Recharts and real MongoDB aggregations (`overview`, `member-growth`, `events`, `revenue`).
  - Leaderboard (`/dashboard/leaderboard`) backed by `GET /api/users/leaderboard` with Top 3 Hall of Fame podium and searchable rankings.
  - System Settings (`/dashboard/superadmin/settings`) persisted in MongoDB (`GET`/`PUT /api/settings`, `superadmin` write).
  - Certificates API (`/api/certificates`) for issuing, listing, and deleting user event certificates.
- **Contact & Profile:**
  - Public/authenticated contact submission form (`/dashboard/contact`) and admin message retrieval.
  - User profile view & edit (`/dashboard/profile`) for skills, bio links (LinkedIn, GitHub), phone, and personal details.

---

## Role-Based Access Control (RBAC)

| Role | Access & Capabilities |
| :--- | :--- |
| **`superadmin`** | Full platform control. Permanently locked (`isSuperAdminLocked: true`) — cannot be modified or deleted. Can manage all users, change roles, toggle user status, delete users, add admins, manage events/registrations/teams/gallery/notifications/certificates, and access analytics & system settings (`GET`/`PUT /api/settings`). |
| **`admin`** | Can create/edit/delete events, approve/reject registrations, check in participants, upload/delete gallery media, manage teams, issue/delete certificates, broadcast notifications, view analytics, view contact messages, and create/promote `admin` accounts (cannot demote/delete users/admins or modify system settings). |
| **`member`** | Club Member with **view-only** access to admin event lists, registrations, teams, gallery, and analytics, plus personal profile and contact pages. |
| **`student`** | Default role on signup. Can browse events, register for events, view `My Registrations` & ticket IDs, submit event feedback, view leaderboard, gallery, notifications, profile, and contact pages. |

---

## Project Structure

```text
Codersclub/
├── backend/
│   ├── config/
│   │   └── db.js                      # MongoDB connection setup
│   ├── controllers/
│   │   ├── analyticsController.js
│   │   ├── authController.js
│   │   ├── certificateController.js
│   │   ├── contactController.js
│   │   ├── eventController.js
│   │   ├── galleryController.js
│   │   ├── notificationController.js
│   │   ├── registrationController.js
│   │   ├── settingController.js
│   │   ├── teamController.js
│   │   └── userController.js
│   ├── middleware/
│   │   ├── auth.js                    # JWT Bearer/Cookie verification
│   │   ├── errorHandler.js            # Global Express error handler
│   │   ├── roleGuard.js               # Role-based route authorization
│   │   ├── upload.js                  # Multer memory upload (JPEG/PNG/WEBP/GIF <= 5MB)
│   │   └── validate.js                # express-validator rules
│   ├── models/
│   │   ├── Certificate.js
│   │   ├── ContactMessage.js
│   │   ├── Event.js
│   │   ├── Gallery.js
│   │   ├── Notification.js
│   │   ├── Registration.js
│   │   ├── Setting.js
│   │   ├── Team.js
│   │   └── User.js
│   ├── routes/
│   │   ├── analytics.routes.js
│   │   ├── auth.routes.js
│   │   ├── certificate.routes.js
│   │   ├── contact.routes.js
│   │   ├── event.routes.js
│   │   ├── gallery.routes.js
│   │   ├── notification.routes.js
│   │   ├── registration.routes.js
│   │   ├── setting.routes.js
│   │   ├── team.routes.js
│   │   └── user.routes.js
│   ├── tests/
│   │   └── backend.test.js            # Node test suite (auth, RBAC, security, endpoints)
│   ├── utils/
│   │   ├── cloudinary.js              # Cloudinary upload + placeholder fallback
│   │   ├── generateTicket.js          # Generates CC-GPREC-XXXXXXXX ticket IDs
│   │   ├── generateToken.js           # JWT token generator
│   │   ├── seedSuperAdmin.js          # Env-based Super Admin bootstrap
│   │   └── sendEmail.js               # Transactional email helper (Resend / dev console)
│   ├── .env.example
│   ├── package.json
│   └── server.js                      # Express app, routes, /api/seed, /api/health
│
└── frontend/
    ├── public/
    ├── src/
    │   ├── api/
    │   │   ├── axios.js               # Axios instance with auth interceptor
    │   │   ├── auth.service.js
    │   │   ├── event.service.js
    │   │   ├── registration.service.js
    │   │   ├── services.js            # Notifications, gallery, teams, analytics, contact
    │   │   └── user.service.js
    │   ├── components/
    │   │   ├── common/                # GuestRoute, ProtectedRoute
    │   │   ├── layout/                # DashboardLayout, Sidebar, Navbar, Footer
    │   │   ├── layout/                # DashboardLayout, Sidebar, NavbarBase, Footer
    │   │   └── ui/                    # Avatar, Badge, Button, Card, DashboardCards, Input, Modal, Spinner
    │   ├── context/
    │   │   ├── AuthContext.jsx
    │   │   ├── NotificationContext.jsx
    │   │   └── ThemeContext.jsx
    │   ├── pages/
    │   │   ├── public/                # Landing
    │   │   ├── auth/                  # Login, Register, ForgotPassword, ResetPassword
    │   │   ├── superadmin/            # SuperAdminDashboard, SuperAdminNavbar, superAdminMenu,
    │   │   │                          # UserManagement, SystemSettings
    │   │   ├── admin/                 # AdminDashboard, AdminNavbar, adminMenu, AddAdmin,
    │   │   │                          # AdminEvents, AdminNotifications, AdminRegistrations, CreateEvent
    │   │   ├── member/                # MemberDashboard, MemberNavbar, memberMenu,
    │   │   │                          # MemberEvents, MemberRegistrations
    │   │   ├── student/               # StudentDashboard, StudentNavbar, studentMenu, MyRegistrations
    │   │   └── shared/                # Analytics, Contact, EventDetail, Events, Gallery,
    │   │                              # Leaderboard, Notifications, Profile, Search, TeamBatch, Teams
    │   ├── App.jsx
    │   ├── index.css
    │   └── main.jsx
    ├── .env
    ├── eslint.config.js
    ├── package.json
    ├── tailwind.config.js
    └── vite.config.js
```

---

## Database Models

- **User:** `name`, `email` (unique), `password` (bcrypt hashed, `select: false`), `rollNo` (unique), `department` (`CSE`, `IT`, `ECE`, `EEE`, `MECH`, `CIVIL`, `CSD`, `CSM`, `CAI`, `Faculty`, `Management`), `year` (`1–4` or `null`), `phone`, `skills`, `photo`, `linkedIn`, `github`, `role` (`superadmin`, `admin`, `member`, `student`), `isSuperAdminLocked`, `badges`, `eventsParticipated`, `eventsWon`, `attendance`, `ranking`.
- **Event:** `name`, `category`, `banner`, `description`, `venue`, `date`, `time`, `registrationFee`, `maxParticipants`, `coordinators`, `sponsors`, `rules`, `resources`, `status` (`upcoming`, `ongoing`, `completed`), `revenue`, `results`, `createdBy`.
- **Registration:** `userId`, `eventId` (unique compound index `(userId, eventId)`), `ticketId` (unique), `name`, `rollNo`, `branch`, `year`, `phone`, `email`, `status` (`registered`, `attended`, `absent`), `checkedIn`, `feedback` (`rating`, `comment`), `registeredAt`.
- **Team:** `batch` (unique), `groupPhoto`, `members` (`userId`, `name`, `photo`, `position`, `role`, `domain`, `skills`, `linkedIn`, `github`).
- **Gallery:** `url`, `thumbnail`, `caption`, `category` (`workshops`, `hackathons`, `competitions`, `club_activities`), `type` (`photo`, `video`), `uploadedBy`.
- **Certificate:** `userId`, `eventId`, `title`, `url`, `issuedAt`.
- **Notification:** `userId`, `title`, `message`, `type` (`event`, `registration`, `announcement`, `certificate`, `general`, `result`, `warning`), `read`, `link`.
- **ContactMessage:** `name`, `email`, `subject`, `message`.

---

## API Endpoints

Base URL: `http://localhost:5000/api`

### Utility
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` | Public | Server health check |
| `POST` | `/seed` | `superadmin` (non-prod only) | Resets non-superadmin collections and seeds sample 2026 Team batch |

### Auth (`/api/auth`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/register` | Public | Register a new `student` account |
| `POST` | `/login` | Public | Authenticate user and return JWT |
| `GET` | `/me` | Authenticated | Get currently logged-in user profile |
| `POST` | `/forgot-password` | Public | Generate hashed reset token and send recovery email |
| `POST` | `/reset-password` | Public | Validate single-use token and update password (also `/:token`) |

### Users (`/api/users`) — *Authenticated*
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/leaderboard` | Authenticated | Ranked student & member leaderboard |
| `GET` | `/search` | `superadmin`, `admin`, `member` | Search users |
| `GET` | `/` | `superadmin`, `admin`, `member` | List users with role/dept/search filters & pagination |
| `GET` | `/:id` | Self or `superadmin`/`admin`/`member` | Get single user profile |
| `PUT` | `/:id` | Self or `superadmin` | Update user profile (locked superadmin role protected) |
| `POST` | `/add-admin` | `superadmin`, `admin` | Create a new admin account |
| `PATCH` | `/:id/role` | `superadmin`, `admin` | Change role (`admin` can only promote to `admin`) |
| `PATCH` | `/:id/toggle-active` | `superadmin` | Toggle user active status |
| `DELETE` | `/:id` | `superadmin` | Delete user (locked superadmin protected) |

### Events (`/api/events`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | Public | List events (optional `category`, `status` filters) |
| `GET` | `/:id` | Public | Get event details |
| `POST` | `/` | `admin`, `superadmin` | Create event (supports `multipart/form-data` `banner`) |
| `PUT` | `/:id` | `admin`, `superadmin` | Update event (supports `banner` upload) |
| `DELETE` | `/:id` | `admin`, `superadmin` | Delete event |
| `GET` | `/:id/analytics` | `admin`, `superadmin` | Get event-specific analytics |

### Registrations (`/api/registrations`) — *Authenticated*
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/` | Authenticated | Register for an upcoming event & generate ticket ID |
| `GET` | `/my` | Authenticated | Get logged-in user's registrations |
| `POST` | `/:id/feedback` | Authenticated | Submit rating/comment feedback for a registration |
| `DELETE` | `/:id` | Authenticated | Cancel/withdraw a registration |
| `GET` | `/` | `superadmin`, `admin`, `member` | List all registrations (with filters & pagination) |
| `PATCH` | `/:id/status` | `superadmin`, `admin` | Update registration status |
| `POST` | `/checkin` | `superadmin`, `admin` | Check in participant by `ticketId` |

### Teams (`/api/teams`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | Public | Get all team batches |
| `GET` | `/:batch` | Public | Get team details for a specific batch |
| `POST` | `/` | `admin`, `superadmin` | Create a new team batch |
| `PUT` | `/:batch` | `admin`, `superadmin` | Update a team batch |
| `POST` | `/:batch/member` | `admin`, `superadmin` | Add a member to a batch |
| `DELETE` | `/:batch/member/:memberId` | `admin`, `superadmin` | Remove a member from a batch |

### Gallery (`/api/gallery`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | Public | Get gallery media (optional `category` filter) |
| `POST` | `/upload` (or `/`) | `admin`, `superadmin` | Upload media image (`multipart/form-data` `media`) |
| `DELETE` | `/:id` | `admin`, `superadmin` | Delete gallery item |

### Certificates (`/api/certificates`) — *Authenticated*
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/my` | Authenticated | Get logged-in user's certificates |
| `POST` | `/` | `admin`, `superadmin` | Issue a certificate |
| `DELETE` | `/:id` | `admin`, `superadmin` | Delete a certificate |

### Notifications (`/api/notifications`) — *Authenticated*
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | Authenticated | Get user notifications + `unreadCount` |
| `PUT` / `PATCH` | `/mark-all-read` | Authenticated | Mark all notifications as read |
| `PUT` / `PATCH` | `/:id/read` | Authenticated | Mark single notification as read |
| `POST` | `/` | `admin`, `superadmin` | Broadcast notification by target audience |
| `DELETE` | `/:id` | Owner or `admin`/`superadmin` | Delete a notification |

### Contact (`/api/contact`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/` | Public | Submit contact form message |
| `GET` | `/messages` | `admin`, `superadmin` | Retrieve submitted contact messages |

### Analytics (`/api/analytics`) — *Admin / SuperAdmin / Member*
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/` / `/overview` | `admin`, `superadmin`, `member` | Total users/members, active members, total events, registrations, revenue |
| `GET` | `/member-growth` | `admin`, `superadmin`, `member` | 12-month cumulative member growth aggregation |
| `GET` | `/events` | `admin`, `superadmin`, `member` | Event registration & check-in breakdown |
| `GET` | `/revenue` | `admin`, `superadmin`, `member` | Monthly revenue aggregation |

### System Settings (`/api/settings`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | Authenticated | Retrieve persisted club & platform settings |
| `PUT` | `/` | `superadmin` | Update persisted club & platform settings |

---

## Frontend Routes

| Route | Roles Allowed | Component |
| :--- | :--- | :--- |
| `/` | Public | `Landing` |
| `/login`, `/register`, `/forgot-password`, `/reset-password/:token` | Guest only | `Login`, `Register`, `ForgotPassword`, `ResetPassword` |
| `/dashboard` | All authenticated | `Home` (role-specific view) |
| `/dashboard/events`, `/dashboard/events/:id` | All authenticated | `Events`, `EventDetail` |
| `/dashboard/teams`, `/dashboard/teams/:teamId/batch` | All authenticated | `Teams`, `TeamBatch` |
| `/dashboard/gallery` | All authenticated | `Gallery` |
| `/dashboard/analytics` | `superadmin`, `admin`, `member` | `Analytics` |
| `/dashboard/leaderboard` | All authenticated | `Leaderboard` |
| `/dashboard/notifications` | All authenticated | `Notifications` |
| `/dashboard/search` | All authenticated | `Search` |
| `/dashboard/profile` | All authenticated | `Profile` |
| `/dashboard/contact` | All authenticated | `Contact` |
| `/dashboard/my-registrations` | `student` | `MyRegistrations` |
| `/dashboard/member/events`, `/dashboard/member/registrations` | `member` (read-only) | `MemberEvents`, `MemberRegistrations` |
| `/dashboard/admin/events`, `/dashboard/admin/registrations` | `admin`, `superadmin` | `AdminEvents`, `AdminRegistrations` |
| `/dashboard/events/create`, `/dashboard/events/:id/edit` | `admin`, `superadmin` | `CreateEvent` |
| `/dashboard/admin/add-admin` | `admin`, `superadmin` | `AddAdmin` |
| `/dashboard/admin/notifications` | `admin`, `superadmin` | `AdminNotifications` |
| `/dashboard/superadmin/users`, `/dashboard/superadmin/settings` | `superadmin` | `UserManagement`, `SystemSettings` |

---

## Getting Started

### Prerequisites
- **Node.js** (v18+ recommended)
- **MongoDB** (local instance or MongoDB Atlas URI)
- **Cloudinary Account** *(optional — falls back to placeholder image URLs if omitted)*

### 1. Backend Setup

```bash
cd backend
npm install
```

Create a `.env` file in `backend/` (see `backend/.env.example`):

```env
PORT=5000
NODE_ENV=development
MONGODB_URI=mongodb+srv://<user>:<pass>@cluster.mongodb.net/codersclub
JWT_SECRET=your_jwt_secret_here
JWT_EXPIRE=7d
CLOUDINARY_CLOUD_NAME=dummy_cloud_name
CLOUDINARY_API_KEY=dummy_api_key
CLOUDINARY_API_SECRET=dummy_api_secret
CLIENT_URL=http://localhost:5173
SUPERADMIN_NAME=Super Admin
SUPERADMIN_EMAIL=superadmin@gprec.ac.in
SUPERADMIN_PASSWORD=change_me_strong_password
RESEND_API_KEY=
EMAIL_FROM=Coders Club GPREC <noreply@codersclub.local>
```

Start and test the backend server:

```bash
# Development (with file watch)
npm run dev

# Production
npm start

# Automated backend tests (Node built-in test runner)
npm test
```

The backend runs on `http://localhost:5000` (CORS allows `http://localhost:*`).

### 2. Frontend Setup

```bash
cd frontend
npm install
```

Verify `frontend/.env`:

```env
VITE_API_URL=http://localhost:5000/api
```

Start the Vite dev server:

```bash
npm run dev
```

Other frontend scripts:

```bash
npm run build   # Production build
npm run lint    # Run ESLint across frontend/src
npm run preview # Preview production build
```

---

## Current Implementation Notes

- **Live API Integration:** All role dashboards (`Home`), `Analytics`, `Events`, `AdminEvents`, `AdminRegistrations`, `MyRegistrations`, `UserManagement`, `Leaderboard`, `Profile`, `Search`, and `SystemSettings` are wired to live backend endpoints.
- **Email & Media Configuration:** Password reset email delivery uses `RESEND_API_KEY` when configured and logs reset links to the server console in non-production environments. Cloudinary falls back to placeholder URLs when credentials are not set.
- **Automated Verification:** `backend` includes a Node test suite (`npm test`) covering auth, RBAC, security middleware, registrations, notifications, analytics, settings, and uploads using in-memory Mongoose stubs; `frontend` passes `npm run lint` and `npm run build` with zero errors.
