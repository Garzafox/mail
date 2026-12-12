# 0030. Mail view: safe HTML, attachment download, trash

Status: accepted
Date: 2026-12-11

## Context

Issue 11 shows the inbox, the sent list and one conversation. Mail HTML comes from strangers. The page CSP is `default-src 'self'` with `style-src 'self'` and no `unsafe-inline` (ADR 0023). An `iframe` with `srcdoc` inherits the CSP of its parent. Cross-origin resource policy `same-origin` also blocks a stylesheet that a sandboxed frame loads from the app.

## Decision

1. The message frame is `<iframe sandbox="allow-popups allow-popups-to-escape-sandbox" srcdoc="...">`. It never has `allow-scripts` or `allow-same-origin`. `referrerpolicy` is `no-referrer`. A test checks the exact value.
2. DOMPurify cleans the HTML in the browser, with an allow list of tags and attributes. It removes script, style, form, meta, link, base, iframe, object, embed, svg and math. It removes `style`, `srcset` and every event attribute. A hook sets `target="_blank"` and `rel="noopener noreferrer"` on each link and removes a link with a scheme other than `http`, `https`, `mailto` and `tel`. A meta refresh cannot survive, because `meta` is not in the allow list. The sanitizer runs only in the browser. On the server the frame shows a loading text, because DOMPurify cannot clean without a DOM.
3. A frame document has its own CSP in a `meta` tag: `default-src 'none'; img-src data:; style-src 'sha256-...'`. The only inline style is the fixed frame stylesheet in `src/global/mailFrame.ts`. The page CSP lists the hash of that stylesheet in `style-src`, so the frame may use it. `src/global/security.test.ts` checks that the hash matches the stylesheet. Message styles are removed. Mail that depends on its own CSS looks plain.
4. The sanitizer removes the `src` of a remote image and counts it. The view shows a notice with a "Load images" button. The button sets a state for one message. The frame is then built again with `img-src data: https:`. The state resets for the next message.
5. The page CSP allows `img-src https:`. A frame cannot load a remote image under a stricter parent CSP. The page itself has no remote image. The default stays blocked, because the sanitizer removes the `src` and the frame CSP has no `https:`.
6. An attachment downloads from the Convex HTTP route `GET /attachment?id=`. The handler requires a session token, the allowed account and a verified address on each request. It answers 401, 403 or 404 with no body. The answer has `Content-Type: application/octet-stream`, `Content-Disposition: attachment`, `X-Content-Type-Options: nosniff` and `Content-Security-Policy: default-src 'none'; sandbox`. The type of the sender is never used, so a browser cannot show HTML or SVG. The route answers CORS for `SITE_URL` only. The client sends the token in the `Authorization` header with `credentials: 'omit'` and saves the blob. The CSP `connect-src` lists the host of `VITE_CONVEX_SITE_URL`.
7. `allowedMutation` is the builder for a write that only the allowed account may run. The functions are `markThreadRead`, `archiveThread`, `trashThread` and `restoreThread`. Each acts on the messages of one thread that are in the given folder.
8. A trashed message keeps `trashedAt`. `mailCleanup:purgeTrash` runs each day and deletes up to 100 messages that are 30 days old, with their attachment rows and files. The flag `mail.purge_trash` is a kill switch.
9. Without `VITE_CONVEX_URL` the real pages also fall back to sample data and show a notice. A production build always has the URL.
10. The `/spike` route and its tests are removed. `/sample/mail` replaces it as the public widget page. The mail list now uses the same widget (ADR 0026).
11. The Playwright frame probe logs "Blocked script execution in 'about:srcdoc'" in a sandboxed frame. The e2e tests ignore that one message. They check that the frame has no script element.
12. A large body (#60) loads from the Convex HTTP route `GET /body?id=<message id>&part=text|html`. `mail.getThread` returns no file URL, because a Convex file URL lets anyone with the URL read the file and does not expire. The route uses the same checks as `/attachment`. The answer has `Content-Type: text/plain; charset=utf-8`, `X-Content-Type-Options: nosniff`, `Content-Security-Policy: default-src 'none'; sandbox` and `Cache-Control: private, no-store`. The client sanitizes the HTML and shows it in the sandboxed frame, as for an inline body. Ingest stores each body file as `text/plain`.

## Consequences

1. The real pages are `/mail/$folder` and `/mail/$folder/$threadId` under the `_authed` layout (ADR 0028). The download reads the Convex token with `fetchConvexToken`. Convex checks the token and the allowed account on each call.
2. The same pages also exist under `/sample/mail/...`. They are public, use `sampleSource` and show only fake data. CI uses them for the e2e, accessibility and screenshot checks, because CI cannot sign in with Google. They are in `PUBLIC_ROUTES`.
3. Mail with its own styles looks plain. A later issue can add a safe subset of CSS rules.
4. The native Sanitizer API is not in Safari, so the app uses DOMPurify in all browsers. The chunk of the frame is lazy and has 13 KB gzip.
