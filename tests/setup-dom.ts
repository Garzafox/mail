import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'
import { installA11yGuard } from './a11yGuard.ts'

window.scrollTo = () => undefined

afterEach(cleanup)

installA11yGuard()
