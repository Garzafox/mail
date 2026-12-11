---
name: verify
description: Run this project's app locally and prove that a change works. Use it before you write the Evidence section of a pull request.
---

# Verify a change in the running app

Use this skill to prove a change. Run the app, drive the changed flow like a user, and save screenshots for the pull request.

## Steps

1. Run `pnpm install`.
2. Run `pnpm run check`. All checks must pass before you drive the app.
3. Run `pnpm run build`.
4. Start the server: `PORT=4173 APP_ENV=local node .output/server/index.mjs`. Run it in the background.
5. Wait until `curl -fsS http://localhost:4173/healthz` answers.
6. Drive the changed flow with Playwright or the browser tool. Use a test account. Never use data of a real person.
7. Take screenshots at 375, 768 and 1280 px, in light and dark mode. Use `page.emulateMedia({ colorScheme })`.
8. Run `pnpm run e2e`.
9. Stop the server.
10. Run `pnpm run pr:asset <image>...` for each PNG, JPG, WebP or GIF file of 2 MB or less. Paste the Markdown lines in the Evidence section of the pull request.
11. To show a flow, record a WebM video. Run `pnpm run pr:clip <video> <out.gif> --from <s> --to <s>`. Then run `pnpm run pr:asset <out.gif>`.
12. Add the screenshots to the Evidence section of the pull request. For a backend change, add a Mermaid diagram of the flow.

## With a backend

1. Copy `.env.example` to `.env.local`. Set `VITE_CONVEX_URL` to a development deployment. Never use production.
2. Run `pnpm dev` instead of steps 3 and 4. The app is at `http://localhost:5173`.
3. Skip step 5. The Vite dev server answers `/healthz` with the HTML page and sends no security headers. Check the page itself.
4. Step 8 starts its own server on port 4173, so it does not test the dev server.

## Features

| Feature      | Page                       |
| ------------ | -------------------------- |
| Update toast | `features/update-toast.md` |

## Rules

1. Never point the app at production.
2. Never put a secret or personal data in a screenshot.
3. Add a feature page to this skill under `features/` when a flow needs special steps.
