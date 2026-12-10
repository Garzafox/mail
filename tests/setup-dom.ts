import '@testing-library/jest-dom/vitest'
import { installA11yGuard } from './a11yGuard.ts'

window.scrollTo = () => undefined

installA11yGuard()
