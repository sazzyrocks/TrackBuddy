# TrackBuddy

**Every expense. Every friend. Every balance — sorted.**

TrackBuddy is a full-stack group expense tracking and bill-splitting application built with a **C++17 REST backend**, **MySQL 8.0 ledger storage**, and a **React + Tailwind CSS frontend**. It lets friends, roommates, families, and travel groups record shared bills, choose equal or custom individual splits, track budgets, and collapse tangled debts into the minimum number of transfers.

---

## Architecture

The workspace is cleanly separated into two projects:

```text
Track_buddy/
├── backend/
│   ├── CMakeLists.txt
│   ├── .env.example
│   ├── run_server.ps1
│   ├── core/                    # Pure C++17 financial calculation engine (trackbuddy_core)
│   │   ├── include/trackbuddy/  # models.hpp, splitter.hpp, balance_engine.hpp, debt_simplifier.hpp, analytics.hpp
│   │   └── src/
│   ├── storage/                 # MySQL 8.0 C-API connection, auto-migrations & repositories
│   │   ├── migrations/001_init.sql
│   │   ├── include/trackbuddy/storage/
│   │   └── src/
│   ├── api/                     # cpp-httplib REST server, JWT/OpenSSL auth & route handlers
│   │   ├── include/trackbuddy/api/
│   │   └── src/
│   └── tests/core_tests.cpp     # C++ core unit test executable (trackbuddy_core_tests)
└── frontend/
    ├── package.json
    ├── vite.config.js           # Proxies /api requests to localhost:8080 in development
    └── src/
        ├── api/trackbuddyApi.js
        ├── context/AuthContext.jsx
        ├── utils/money.js
        ├── components/
        └── pages/
```

---

## Tech Stack

### Frontend (`frontend/`)
- **React 19** + **Vite 8** + **React Router 7**
- **Tailwind CSS v4** (`@tailwindcss/vite`)
- **Lucide React** icons & **Recharts 3** charts
- **oxlint** for linting (`npm run lint`)

### Backend (`backend/`)
- **C++17** built with **CMake**
- **MySQL 8.0** (`libmysql` C API) with parameterized statements and integer-cent (`BIGINT`) arithmetic to eliminate floating-point drift
- **cpp-httplib** (`v0.18.3`) + **nlohmann/json** (`v3.11.3`) + **OpenSSL** (JWT HS256 auth & password hashing)

---

## Core Features

- **Authentication & Budgets**: Sign up (with optional monthly spending budget), sign in, forgot-password token generation, profile & currency preferences, and password updates.
- **Equal vs. Individual Splits**:
  - Choose **Equal Splits** or **Individual Splits** (`Custom Amount` or `Percentage (%)`) during group setup or when adding an expense.
  - Include or exclude specific group members on any expense with exact cent remainder allocation and live split validation.
- **Greedy Debt Simplification (`DebtSimplifier`)**:
  - Computes net paid/owed balances per member (`BalanceEngine`) and minimizes the total number of cross-member transfers required to settle a group.
- **Direct Pay, Auto-Archive & Previous Trips**:
  - Debtors, recipients, and group creators can record **Pay** / **Mark Paid** transfers directly from Group Details, Balances, or Settlements.
  - Once all expenses in a group are paid and net balances reach `0`, the group automatically moves from the **Active Groups Queue** (`/groups`) to **Previous Trips** (`/previous-trips`), preserving an audit trail of **who paid how much**, completed transfers, and a **Reopen Group** action.
- **Budgets, Analytics, Exports & Notifications**:
  - Personal monthly spending budget pacing and per-group budget bars.
  - Interactive monthly spending, category breakdown, and group/time-range analytics (`3M`, `6M`, `1Y`, `All`).
  - Client-side CSV export for filtered group expense histories and a live unread notifications menu.

---

## Frontend Screens & Routes

| Route | Screen |
| --- | --- |
| `/auth` | Asymmetric split Sign In, Create Account & Forgot Password |
| `/` | Financial Dashboard, Monthly Spending Chart & Simplified Balances |
| `/groups` | Active Groups Queue with category filter & search |
| `/previous-trips` | Settled Trips archive with per-member contribution summaries |
| `/groups/new` | Create Group with Equal vs. Individual split prompt & optional first bill |
| `/groups/:groupId` | Group Details, Budgets, Member Balances, Direct Pay & Expenses |
| `/groups/:groupId/expenses` | Group Expense History with search, filter & CSV export |
| `/expenses/new` & `/expenses/:expenseId/edit` | Add / Edit Expense with live Equal / Individual split calculator |
| `/expenses/:expenseId` | Expense Details & itemized split shares |
| `/expenses/:expenseId/split` | Split Breakdown audit view |
| `/balances` | Simplified Transfers & Member Breakdown across active groups |
| `/settlements` | Pending recommendations & Settlement History |
| `/analytics` | Group & time-range spending charts |
| `/profile` | User Profile, Default Currency, Monthly Budget & Password Change |

---

## Local Setup & Running

### Prerequisites
- **MySQL Server 8.0** running locally (default port `3306`)
- **CMake (>= 3.16)**, **C++17 compiler** (e.g., MSYS2 UCRT64 GCC / MinGW on Windows), and **OpenSSL**
- **Node.js** & **npm**

### 1. Configure Backend Environment
Copy `backend/.env.example` to `backend/.env` and set your MySQL password and JWT secret (never commit `backend/.env`):

```powershell
Copy-Item backend\.env.example backend\.env
```

Required variables (`backend/.env.example`):
- `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`
- `SERVER_HOST`, `SERVER_PORT`, `CORS_ORIGIN`
- `JWT_SECRET`, `JWT_EXPIRES_HOURS`

> The backend automatically runs `backend/storage/migrations/001_init.sql` (creating the `trackbuddy` database and tables if missing) plus idempotent schema upgrades on startup.

### 2. Build & Run the C++ Backend + Core Tests

```powershell
$env:PATH = "C:\msys64\ucrt64\bin;" + $env:PATH
cmake -S backend -B backend/build
cmake --build backend/build -j 4

# Run C++ unit tests
.\backend\build\trackbuddy_core_tests.exe

# Start the C++ REST API server (http://0.0.0.0:8080)
powershell -ExecutionPolicy Bypass -File .\backend\run_server.ps1
```

### 3. Install & Run the React Frontend

```powershell
Set-Location frontend
npm install
npm run dev      # http://localhost:5173/ (proxies /api -> localhost:8080)
```

Additional frontend scripts:
```powershell
npm run lint     # Run oxlint checks
npm run build    # Production Vite bundle -> frontend/dist/
```

---

## REST API Overview

- **Health**: `GET /api/health`
- **Auth & Users**: `POST /api/auth/signup`, `POST /api/auth/login`, `POST /api/auth/forgot-password`, `GET /api/users/me`, `PATCH /api/users/me`, `PATCH /api/users/me/password`, `GET /api/users`
- **Groups**: `GET /api/groups?status=ACTIVE|SETTLED|ALL`, `POST /api/groups`, `GET /api/groups/:id`, `PATCH /api/groups/:id`, `POST /api/groups/:id/reopen`, `DELETE /api/groups/:id`, `POST /api/groups/:id/members`, `DELETE /api/groups/:id/members/:userId`
- **Expenses & Splits**: `POST /api/splits/preview`, `GET /api/groups/:id/expenses`, `POST /api/groups/:id/expenses`, `GET /api/expenses/:id`, `PATCH /api/expenses/:id`, `DELETE /api/expenses/:id`
- **Balances & Settlements**: `GET /api/balances`, `GET /api/groups/:id/balances`, `GET /api/settlements`, `GET /api/groups/:id/settlements`, `POST /api/groups/:id/settlements`, `PATCH /api/settlements/:id/settle`
- **Dashboard, Analytics & Notifications**: `GET /api/dashboard`, `GET /api/analytics`, `GET /api/notifications`
