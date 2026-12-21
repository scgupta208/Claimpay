# ClaimPay Backend API & Database Specification

A production-ready Node.js, Express, and PostgreSQL backend for the ClaimPay settlement tracking, eligibility verification, and claims management platform.

## Features
- **API Spec & Architecture:** RESTful endpoints following the `/api/v1` base route and standard response convention `{ success, data, message, error }`.
- **Interactive Documentation:** OpenAPI 3.0 (Swagger UI) at `/api/docs`.
- **Authentication & Security:** JWT tokens with bcrypt hashing and Role-Based Access Control (`USER`, `ADMIN`, `SUPER_ADMIN`).
- **Settlement & Claims Management:** Category filtering, search, and settlement details.
- **Eligibility Engine:** Questionnaires and rule evaluation for user qualification.
- **Tracked User Claims:** Status tracking (`FILED`, `UNDER_REVIEW`, `APPROVED`, `PAID`, `REJECTED`, `COMPLETED`) with audit history.
- **Auto-Fill Data:** Reusable user profiles and multiple saved addresses.
- **In-App Subscriptions:** Verification endpoints for Apple App Store and Google Play receipts/webhooks.
- **Push Notifications:** Device token registration and user delivery preferences.
- **Admin Dashboard:** Moderation endpoints, metrics, and audit logs.

## Setup Instructions

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure Environment:**
   Copy `.env.example` to `.env` and set your PostgreSQL credentials and JWT secret:
   ```bash
   cp .env.example .env
   ```

3. **Initialize Database:**
   ```bash
   npm run db:setup
   npm run seed:catalog
   ```
   An existing database also needs the migrations in `sql/migrations/`, in order (each is safe to re-run):
   ```bash
   psql -U postgres -d claimpay -f sql/migrations/001_admin_revisions.sql
   ```

4. **Run the Application:**
   ```bash
   # Development with automatic reloading
   npm run dev

   # Production
   npm start
   ```

The mobile app uses the `/api/v1/app` routes for claims, onboarding, profile, tracker, chat, plans, and guest sessions. Catalog rows live in PostgreSQL, not in the client.


5. **Swagger Documentation:**
   Visit `http://localhost:3000/api/docs` in your browser.

## Admin Panel (React)

A React + Vite + Tailwind admin console lives in `admin/`. It talks to this API at `/api/v1` (Vite proxies `/api` to `localhost:3000` in dev).

```bash
npm run seed:admin          # create the SUPER_ADMIN from ADMIN_EMAIL / ADMIN_PASSWORD
npm start                   # API on :3000
cd admin && npm install && npm run dev   # admin on :5173
```

Pages: Dashboard, Settlements (create/edit/publish + eligibility questions & rules), Tracked Claims (status pipeline with history), Users (activate/deactivate, roles for SUPER_ADMIN), Categories, Audit Logs.
