# 0026. React Aria Components for hard widgets: spike result

Status: accepted
Date: 2026-12-11

## Context

The owner chose plain CSS modules and no Tailwind. The owner allows React Aria Components (RAC) only for hard widgets: list, menu, dialog, combobox, select and tooltip. The plan said to reject RAC if server rendering fails or the size budget fails. The CSP is `style-src 'self'` with no `unsafe-inline` (ADR 0023).

## Decision

1. Use RAC for hard widgets only. Import each component by subpath, for example `react-aria-components/Dialog`. `tests/cssRules.test.ts` fails on an import from the package root.
2. Style RAC with CSS modules and with its data attributes, for example `[data-selected]` and `[data-focus-visible]`. Never style the `react-aria-*` class names. Use `cssClass` from `src/global/cssClass.ts` to read a class from a module.
3. Keep the budget in `scripts/chunk-budget.ts`. `pnpm run build` runs it, so the `Build` step of CI enforces it. The limits are in gzip bytes: 160000 for the entry chunk, 50000 for a route chunk and 10000 for a CSS file.
4. The spike route is `/spike`. It shows a ListBox and a Dialog with fake data. Remove the route when the first real screen uses the same widgets.

## Spike result

| Check              | Result                                                                                                   |
| ------------------ | -------------------------------------------------------------------------------------------------------- |
| Server rendering   | Passes. The server renders the ListBox with no error and no `style` attribute. A closed Dialog is empty. |
| Route chunk size   | `/spike` chunk: 43417 gzip bytes (limit 50000). It holds Button, Dialog, Heading, ListBox and Modal.     |
| Entry chunk size   | 151530 gzip bytes (limit 160000). Only the route that needs RAC loads it.                                |
| CSS size           | 631 gzip bytes for the spike module.                                                                     |
| Axe, dialog open   | No serious or critical violation in light and dark mode (chromium).                                      |
| 375 px             | No sideways scroll. Each target is at least 44 px high.                                                  |
| CSP, `style` attr  | None in the server HTML. The client sets styles through the CSSOM, which `style-src 'self'` allows.      |
| CSP, `<style>` tag | RAC adds two `<style>` elements at run time. See the next section.                                       |

## CSP finding

1. `usePress` adds `<style id="react-aria-pressable-style">` on the first press component. The style sets `touch-action` on `[data-react-aria-pressable]`. The CSP blocks it and the browser reports a violation.
2. `usePreventScroll` adds a `<style>` with `overscroll-behavior: contain` when a Modal opens on iOS. RAC reads a nonce from `<meta name="csp-nonce">`, but the CSP has no style nonce, so the browser blocks it. This path runs on iOS only. WebKit did not run in this spike (see Open points).
3. Fix for item 1: the root route renders `<meta id="react-aria-pressable-style">`. RAC checks for an element with that id and then adds no style. `src/styles.css` holds the same `touch-action` rule. `e2e/spike.spec.ts` fails on a CSP violation, so a RAC upgrade that changes the id fails the test.
4. Item 2 has no fix that keeps `style-src 'self'`. The effect of the blocked style is small: the page can scroll behind the Modal on iOS in rare cases. Change the CSP to add a style nonce only if a real iOS test shows a problem. That change needs an owner decision.

## Fallback

If a later RAC version breaks the budget or the CSP check, build the widget with a native `<dialog>` and a plain `role="listbox"` list. Keep the CSS module and the data attribute style.

## Open points

1. The WebKit browser of Playwright was not installed in the build machine. Run the e2e suite on WebKit in CI.
2. The bundle limits are starting values. Set them just over the real values when more screens use RAC.
