import { createContext, useContext } from 'react'
import { clientEnv } from '../../global/env.ts'
import { convexSource } from './convexSource.ts'
import { sampleSource } from './sampleSource.ts'
import type { MailSource } from './types.ts'

export const defaultSource: MailSource = clientEnv.convexUrl ? convexSource : sampleSource

export const MailSourceContext = createContext<MailSource>(defaultSource)

export function useMailSource(): MailSource {
  return useContext(MailSourceContext)
}
