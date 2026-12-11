import axe from 'axe-core'
import { afterEach, expect } from 'vitest'
import { todayIso } from '#convex/lib/time.ts'

const AXE_FIXES: Record<string, string> = {
  'aria-allowed-attr': 'Remove the aria attribute that the role does not support.',
  'aria-hidden-focus':
    'Do not put a focusable control inside aria-hidden. Use `inert` or remove it.',
  'aria-required-attr': 'Add the aria attribute that the role requires.',
  'aria-required-children': 'Give the role the children that it needs.',
  'aria-required-parent': 'Put the role inside its parent role.',
  'aria-roles': 'Use a valid role name.',
  'aria-valid-attr': 'Fix the spelling of the aria attribute.',
  'aria-valid-attr-value': 'Point aria-controls and aria-labelledby at an id that exists.',
  'button-name': 'Give the button text or an aria-label.',
  'duplicate-id-aria': 'Make the id unique (use `useId`).',
  'empty-table-header': 'Put text or `sr-only` text in the th.',
  'image-alt': 'Give the image alt text, or alt="" when it only decorates.',
  'input-button-name': 'Give the input button a value or an aria-label.',
  label: 'Give the input a <label>, an aria-label, or aria-labelledby.',
  'link-name': 'Give the link text or an aria-label.',
  'nested-interactive': 'Do not put a control inside a control.',
  'scope-attr-valid': 'Use scope="col" or scope="row" on a th only.',
  'select-name': 'Give the select a <label> or an aria-label.',
  'td-headers-attr': 'Make `headers` name th ids of the same table.',
  'th-has-data-cells': 'Give every th data cells to head.',
  list: 'Put only li elements in a ul or ol.',
  listitem: 'Put the li in a ul or ol.',
  'definition-list': 'Put only dt and dd in a dl.',
  dlitem: 'Put the dt and dd in a dl.',
}
const AXE_RULES = Object.keys(AXE_FIXES)

export type Known = { file: string; rule: string; reason: string; until: string }

export const KNOWN: Known[] = []

export type Problem = { rule: string; message: string }

export function isKnown(
  known: readonly Known[],
  file: string,
  rule: string,
  today: string,
): boolean {
  return known.some((k) => file.endsWith(k.file) && k.rule === rule && today <= k.until)
}

const hiddenOrPresentation = (e: Element) =>
  e.closest('[aria-hidden="true"]') !== null ||
  e.getAttribute('role') === 'presentation' ||
  e.getAttribute('role') === 'none'

export function tableProblems(root: Element): Problem[] {
  const out: Problem[] = []
  for (const t of root.querySelectorAll('table')) {
    if (hiddenOrPresentation(t)) continue
    const labelledBy = t.getAttribute('aria-labelledby')
    const labelled = labelledBy === null ? null : document.getElementById(labelledBy)
    const named =
      (t.getAttribute('aria-label') ?? '') !== '' ||
      labelled !== null ||
      t.querySelector('caption') !== null
    if (!named) {
      out.push({
        rule: 'table-name',
        message:
          'A table has no name. Add a caption, aria-labelledby or aria-label to the <table>, so a screen reader says what it lists.',
      })
    }
    const bare = [...t.querySelectorAll('th')].find((th) => !th.getAttribute('scope'))
    if (bare) {
      out.push({
        rule: 'th-scope',
        message: `A column or row head has no scope ("${bare.textContent.trim().slice(0, 30)}"). Use scope="col" or scope="row".`,
      })
    }
  }
  return out
}

export async function a11yProblems(root: Element = document.body): Promise<Problem[]> {
  const found = await axe.run(root, {
    runOnly: { type: 'rule', values: AXE_RULES },
    resultTypes: ['violations'],
    iframes: false,
  })
  const fromAxe = found.violations.map((v) => ({
    rule: v.id,
    message: `${v.help} (${v.id}) at ${v.nodes[0]?.html.slice(0, 120) ?? ''}. ${AXE_FIXES[v.id] ?? ''}`,
  }))
  return [...fromAxe, ...tableProblems(root)]
}

export function installA11yGuard() {
  afterEach(async () => {
    const file = expect.getState().testPath ?? ''
    const today = todayIso()
    const left = (await a11yProblems()).filter((p) => !isKnown(KNOWN, file, p.rule, today))
    expect(
      left.map((p) => p.message),
      'Accessibility barrier left on screen by this test',
    ).toEqual([])
  })
}
