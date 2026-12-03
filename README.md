# DEV-RICHI portfolio

## Run locally

Copy `.env.example` to `.env`, set the MySQL and admin credentials, then install
dependencies and create the database tables:

```powershell
Copy-Item .env.example .env
npm install
npm run db:migrate
npm run dev
```

Open the portfolio at `http://localhost:3000` and the admin dashboard at
`http://localhost:3000/admin`.

The local MySQL service must be running. Create the database and application
user once using MySQL Workbench or another MySQL client:

```sql
CREATE DATABASE dev_richi_portfolio CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'dev_richi'@'localhost' IDENTIFIED BY 'choose-a-unique-password';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, INDEX
    ON dev_richi_portfolio.* TO 'dev_richi'@'localhost';
```

Replace the example database password before using it. `npm run db:migrate`
creates the project and contact-submission tables and seeds the current
DeonCole Foundation project when the project table is empty.

## Admin access

Set `ADMIN_USERNAME`, a long unique `ADMIN_PASSWORD`, and an
`ADMIN_SESSION_SECRET` of at least 32 characters in `.env`. Generate a random
session secret with:

```powershell
node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
```

The admin page uses a signed, HTTP-only, same-site session cookie with an
eight-hour lifetime and CSRF checks. Sign-in attempts are rate-limited per
server instance. Keep the `.env` file private; it is ignored by Git.

## Contact submissions

Every valid submission is written to MySQL before email delivery is attempted.
The admin inbox retains the name, email, message, submission time, and whether
Web3Forms reported delivery success or failure. If Web3Forms is unavailable,
the user sees that the message was saved and you can reply from the admin inbox.
Configure automated backups for the MySQL database as well.

Web3Forms is called from the visitor's browser because its Cloudflare challenge
blocks server-to-server requests. Its access key is therefore delivered to the
browser at runtime; restrict the key to your domain in the Web3Forms dashboard.

## Projects

Add, edit, publish, reorder, or delete projects at `/admin`. Public project cards
are loaded from MySQL; the existing cards remain as a fallback if the database
is unavailable.

To upload project photos from a phone or computer, configure `CLOUDINARY_CLOUD_NAME`,
`CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` in the server environment. The
admin server signs each upload; the API secret must never be exposed to the browser.
Uploads are stored in the `portfolio/projects` Cloudinary folder. Choose a photo
in the admin form, upload it, then save the project to attach it.

## Vercel deployment

Vercel cannot connect to the MySQL service running on your Windows computer.
Use a hosted MySQL database reachable from Vercel, enable TLS, and add these
environment variables to the Vercel project before deploying:

- `MYSQL_PUBLIC_URL` (Railway's public MySQL connection URL), or
  `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_USER`, `MYSQL_PASSWORD`, `MYSQL_DATABASE`
- `MYSQL_SSL=true` and `MYSQL_SSL_CA` if your provider requires a custom CA
- `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `ADMIN_SESSION_SECRET`
- `WEB3FORMS_ACCESS_KEY`
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` for admin photo uploads

Run `npm run db:migrate` against the hosted database from a trusted machine
before enabling the new deployment. Never commit production credentials.

`/healthz` reports whether MySQL is configured and reachable.
