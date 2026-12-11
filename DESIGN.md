---
name: Mail
colors:
  bg: '#ffffff'
  surface: '#f4f4f5'
  text: '#18181b'
  muted: '#52525b'
  accent: '#0b57d0'
  on-accent: '#ffffff'
  border: '#71717a'
  selected: '#dbe6fb'
  on-selected: '#0a2a66'
  danger: '#b3261e'
colors-dark:
  bg: '#111113'
  surface: '#1c1c1f'
  text: '#f4f4f5'
  muted: '#a1a1aa'
  accent: '#8ab4f8'
  on-accent: '#111113'
  border: '#8b8b94'
  selected: '#26334d'
  on-selected: '#dbe6fb'
  danger: '#f2b8b5'
typography:
  body: system-ui, sans-serif
  size: [0.875rem, 1rem, 1.25rem]
spacing: [0.25rem, 0.5rem, 1rem, 2rem]
radius: [0.25rem, 0.5rem]
---

# Design

The tokens above mirror `src/styles.css`. The test `tests/contrast.test.ts` reads the CSS and checks the contrast. Change the CSS first, then this file.

The mail app is a calm, dense tool for one person. It has a neutral gray surface and one blue accent. It uses the system font. It has no decoration.

## Tokens

Tokens are CSS custom properties on `:root` in `src/styles.css`. The dark values sit in one `prefers-color-scheme: dark` block.

| Group   | Tokens                                                                                                                  |
| ------- | ----------------------------------------------------------------------------------------------------------------------- |
| Color   | `--color-bg`, `-surface`, `-text`, `-muted`, `-accent`, `-on-accent`, `-border`, `-selected`, `-on-selected`, `-danger` |
| Overlay | `--color-overlay` (a scrim, not in the contrast test)                                                                   |
| Type    | `--font-size-sm`, `--font-size-base`, `--font-size-lg`                                                                  |
| Space   | `--space-1` to `--space-4`                                                                                              |
| Shape   | `--radius-1`, `--radius-2`                                                                                              |
| Focus   | `--focus-ring`, `--focus-offset`                                                                                        |
| Target  | `--target-min` (44 px)                                                                                                  |

Write each color token as a six-digit hex value. The contrast test reads only that form.

## Rules

1. Design each screen at 375, 768 and 1280 px. Check it in light and dark mode.
2. Text has a contrast ratio of 4.5:1 or more. UI parts have 3:1 or more (WCAG 2.2 AA). Add each new token pair to `tests/contrast.test.ts`.
3. Each link and button is at least 44 px high.
4. Use tokens. Do not write a color or a spacing value in a component.
5. Respect `prefers-reduced-motion`.
6. Put a before and an after screenshot in the pull request for each UI change.

## CSS module rules

`tests/cssRules.test.ts` enforces rules 1 to 5.

1. Use plain CSS modules. Name the file `<Component>.module.css` and put it beside the component. Do not use Tailwind or CSS-in-JS.
2. Write no raw color in a module. Use a token.
3. Write no `:global` and no `!important` in a module.
4. Write no `style={...}` in JSX. The CSP is `style-src 'self'` and blocks inline styles.
5. Style the state of a React Aria Components widget with its data attributes, for example `[data-selected]`, `[data-focused]`, `[data-focus-visible]` and `[data-entering]`. Never select a `react-aria-*` class.
6. Read a class from a module with `cssClass(styles, 'name')` from `src/global/cssClass.ts`. It throws for a name that the module lacks.
7. Start each module design on a phone. Add `@media (min-width: ...)` rules for wider screens.

## Components

1. Use plain HTML for buttons, links, inputs and layout.
2. Use React Aria Components only for a list, a menu, a dialog, a combobox, a select and a tooltip. Import each by subpath, for example `react-aria-components/Dialog`. ADR 0026 holds the size budget and the CSP result.
3. Button: 44 px high, accent fill, `--radius-1`. Focus shows `--focus-ring`.
4. List item: 44 px or more high. Hover uses `--color-bg`. Selected uses `--color-selected` with `--color-on-selected`.
5. Dialog: a sheet at the bottom edge on a phone, `--color-bg` with a `--color-border` edge, over `--color-overlay`.
6. Form row: a label column of 4.5 rem and the control, with a `--color-border` line below. The row shows a 2 px accent line at the bottom while it has focus. Compose uses this row for To, Cc, Bcc and Subject.
7. Recipient tag: a React Aria `TagGroup` item, 2 rem high, `--color-surface` with a `--color-border` edge. The remove button has a 44 px hit area.
8. Status badge (`src/global/DeliveryBadge.tsx`, in the sent panel and the mail list): `--color-surface` and `--color-muted` while the status is open, `--color-selected` for a good result, `--color-danger` text and edge for a bad result.
9. Error: `--color-danger` text with a full `--color-danger` border. Never a bar on one side.

Use the `impeccable` skill to extend this file.
