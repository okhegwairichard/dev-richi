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

Express validates contact submissions and provides the Web3Forms access key to
the browser at runtime. The browser sends the validated submission directly to
Web3Forms, avoiding server-to-provider requests that are blocked by its
Cloudflare challenge. The access key is therefore public to site visitors; use
Web3Forms' domain restriction to limit where it can be used. Configure
`WEB3FORMS_ACCESS_KEY` in the Vercel project settings and redirect back to the
contact section to see the success or error message.

The `/healthz` endpoint returns a JSON health status.
