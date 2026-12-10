---
name: Project template
colors:
  bg: '#ffffff'
  surface: '#f4f4f5'
  text: '#18181b'
  muted: '#52525b'
  accent: '#0b57d0'
  border: '#71717a'
typography:
  body: system-ui, sans-serif
spacing: [0.25rem, 0.5rem, 1rem, 2rem]
---

# Design

The tokens above mirror `src/styles.css`. The test `tests/contrast.test.ts` reads the CSS and checks the contrast. Change the CSS first, then this file.

## Rules

1. Design each screen at 375, 768 and 1280 px. Check it in light and dark mode.
2. Text has a contrast ratio of 4.5:1 or more. UI parts have 3:1 or more (WCAG 2.2 AA).
3. Each link and button is at least 44 px high.
4. Use tokens. Do not write a color or a spacing value in a component.
5. Respect `prefers-reduced-motion`.
6. Put a before and an after screenshot in the pull request for each UI change.

## Components

Describe each shared component here when it exists. Use the `impeccable` skill to extend this file.
