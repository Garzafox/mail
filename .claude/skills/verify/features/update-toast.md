# Update toast

The page shows "A new version is available." with a Reload button when the running server has a different commit than the loaded page.

## Steps

1. Run `VITE_GIT_SHA=aaa pnpm run build`.
2. Start the server: `PORT=4174 APP_ENV=local SOURCE_COMMIT=bbb node .output/server/index.mjs`. Run it in the background.
3. Open `http://localhost:4174/`.
4. Check that an element with role `status` shows "A new version is available." and a Reload button.
5. Stop the server.

## Notes

1. No toast shows when `VITE_GIT_SHA` is empty or `unknown`, or when it equals `SOURCE_COMMIT`.
2. The page checks `/healthz` at load, on each return to the tab, and every 5 minutes.
