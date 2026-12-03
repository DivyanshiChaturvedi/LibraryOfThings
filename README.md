# Library of Things

**Borrow what you need. Share what you don't.**

Library of Things is a community lending app for sharing useful items with people nearby. Members can list things they own, request items for a date range, and keep track of their loans. The goal is simple: make it easier to borrow locally instead of buying something you may only use once.

## What you can do

- Create an account and browse items by category and pickup area.
- Filter and sort listings by availability, popularity, and review rating.
- See item condition, pickup notes, reviews, and requested or approved date ranges.
- List items, respond to borrowing requests, and manage returns.
- Get in-app notifications, with optional email updates and due-date reminders.
- Leave a review after a completed loan, or report a listing, user, or lending problem.
- Give admins tools to review reports, unlist items, and suspend accounts.
- View borrowing history and the community leaderboard.

Deposits and late fees are recorded in the app's ledger: the late fee is ₹2 per day, up to the deposit amount. **The app does not collect, transfer, or refund real money.**

## Run it locally

You'll need **Node.js 18 or newer** and **MySQL 8 or newer**. Open three PowerShell terminals from the project folder.

### 1. Set up the database

For a **brand-new local database only**, run this from the project root in PowerShell:

```powershell
cmd.exe /c "mysql --user=root --password < DATABASE\schema.sql"
```

The schema script drops and recreates the `library_of_things` database. **Do not run it if you have data you need to keep.** For an existing installation, back up your database and apply the additive migration instead:

```powershell
cmd.exe /c "mysql --user=root --password < DATABASE\migrations\001_enhancements.sql"
```

The commands use Command Prompt input redirection through `cmd.exe`; run them from PowerShell at the project root. The migration targets `library_of_things`. If your database has a different name, update its `USE` statement before running it. The schema also creates an overdue-loan event; your MySQL account may need permission to enable the event scheduler.

### 2. Configure and start the API

```powershell
cd BACKEND
npm install
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

Edit `BACKEND\.env` and set your MySQL connection details and a long, random `JWT_SECRET`. Keep `.env` private; it is excluded from Git. Then start the API:

```powershell
npm run dev
```

The API runs at `http://localhost:4000`. Its health check is `http://localhost:4000/api/health`.
The starter database includes categories, but no demo accounts or listings. Register an account and add an item to try the borrowing flow.

### 3. Start the website

In another terminal, from the project root:

```powershell
cd FRONTEND
npm install
npm run dev
```

Open the local URL printed by Vite (usually `http://localhost:5173`). The frontend uses `http://localhost:4000/api` by default. To use a different API URL, set `VITE_API_URL` in a local `FRONTEND\.env` file.

### Optional: email notifications and reminders

In `BACKEND\.env`, configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, and `SMTP_FROM`. Set `SMTP_SECURE=true` if your mail provider requires a secure SMTP connection. `APP_URL` controls links in email messages. Without SMTP settings, in-app notifications still work.

The reminder task is designed to be scheduled externally. Run it periodically from `BACKEND`:

```powershell
npm run reminders
```

For a local Windows setup, schedule this command with Task Scheduler. It sends a due-soon reminder within 24 hours and avoids duplicate daily overdue reminders.

## Project layout

```text
BACKEND/     Express API, authentication, and reminder task
DATABASE/    MySQL schema and additive migrations
FRONTEND/    React app built with Vite
```

## Before deploying

- Set production database credentials and a strong, unique `JWT_SECRET`; never commit `.env` files.
- Apply `DATABASE\migrations\001_enhancements.sql` to an existing database before deploying this version.
- Set `CORS_ORIGIN` to your deployed frontend's exact origin and `VITE_API_URL` to your deployed API URL.
- Configure SMTP if you want email delivery, and schedule the reminder task in your hosting environment.
- Create an admin account by registering normally, then promote that account using a trusted database session, for example:

  ```sql
  UPDATE Users SET role = 'admin' WHERE email = 'admin@example.com';
  ```

- Test the deposit and late-fee rules with your community before using them operationally; they are ledger entries, not payments.

## Notes and limitations

Pickup area is plain text, not geocoded location data, so the app does not calculate distances. Availability is based on pending and approved request date ranges; owners still decide whether to approve requests. Email delivery needs working SMTP credentials. MySQL is required for accounts, listings, and borrowing data.

## License

Released under the MIT License. See [LICENSE](LICENSE).
