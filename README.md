# Umbrella Movie

Umbrella Movie is a React and Express streaming-catalog application. It includes a demo catalog, playback UI, viewer profiles, watchlists, and a role-restricted advertising dashboard.

## Run locally

Requirements: Node.js 22.18 or newer and npm.

```sh
npm install
npm run dev
```

The local server listens on port `3000` by default. Set `PORT` to change it. The checked-in JSON database contains development/demo data; do not use it as a production database.

## Build and serve

```sh
npm run build
NODE_ENV=production SESSION_SECRET="$(openssl rand -base64 48)" npm start
```

Production requires a `SESSION_SECRET` of at least 32 characters. Keep it stable across restarts and private. The server serves the built frontend and API from the same origin. Set `PORT` as needed.

## Before a public launch

- Replace the JSON file store with a transactional database and configure durable backups.
- Provision administrator and content-manager accounts through a controlled process; public signup always creates a `free_user`.
- Configure HTTPS at the server or trusted reverse proxy. Production session cookies are secure and `SameSite=Lax`.
- Configure monitoring, log retention, rate limits, and operational recovery for the hosting environment.
- Confirm streaming and artwork URLs, content licenses, and subtitle accuracy for the titles you publish.

The public demo account in the development database is rejected in production. The app's current JSON store is suitable for local demonstrations only and does not support safe concurrent multi-instance production writes.
