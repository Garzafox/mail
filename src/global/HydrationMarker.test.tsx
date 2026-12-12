import { render } from '@testing-library/react'
import { expect, test } from 'vitest'
import { HydrationMarker } from './HydrationMarker.tsx'

test('the marker sets data-hydrated on html after mount and removes it on unmount', () => {
  expect(document.documentElement.hasAttribute('data-hydrated')).toBe(false)
  const view = render(<HydrationMarker />)
  expect(document.documentElement.hasAttribute('data-hydrated')).toBe(true)
  view.unmount()
  expect(document.documentElement.hasAttribute('data-hydrated')).toBe(false)
})
