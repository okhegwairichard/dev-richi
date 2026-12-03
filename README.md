# DEV-RICHI portfolio

## Run locally

Install dependencies and start the Express server:

```sh
npm install
npm run dev
```

The site is served at `http://localhost:3000`. To use an environment variable
instead of the public Web3Forms key in the form, copy `.env.example` to `.env`
and set `WEB3FORMS_ACCESS_KEY`.

## Contact form

Express validates contact submissions and forwards valid messages to Web3Forms.
The browser is redirected back to the contact section with a success or error
message. Configure `WEB3FORMS_ACCESS_KEY` in the Vercel project settings if you
want the server-side key to take precedence over the form's public access key.

The `/healthz` endpoint returns a JSON health status.
