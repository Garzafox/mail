import { Link, useNavigate } from '@tanstack/react-router'
import { createContext, useContext, type ReactNode } from 'react'
import type { Folder } from './types.ts'

export type MailTree = 'app' | 'sample'

export const MailTreeContext = createContext<MailTree>('app')

export function useMailTree(): MailTree {
  return useContext(MailTreeContext)
}

type LinkProps = Readonly<{
  folder: Folder
  className?: string
  'aria-current'?: 'page' | undefined
  children: ReactNode
}>

export function FolderLink({ folder, children, ...rest }: LinkProps) {
  return useMailTree() === 'sample' ? (
    <Link to="/sample/mail/$folder/{-$threadId}" params={{ folder, threadId: undefined }} {...rest}>
      {children}
    </Link>
  ) : (
    <Link to="/mail/$folder/{-$threadId}" params={{ folder, threadId: undefined }} {...rest}>
      {children}
    </Link>
  )
}

export function useMailNav() {
  const tree = useMailTree()
  const navigate = useNavigate()
  return {
    toFolder: (folder: Folder) => {
      void (tree === 'sample'
        ? navigate({
            to: '/sample/mail/$folder/{-$threadId}',
            params: { folder, threadId: undefined },
          })
        : navigate({ to: '/mail/$folder/{-$threadId}', params: { folder, threadId: undefined } }))
    },
    toThread: (folder: Folder, threadId: string) => {
      void (tree === 'sample'
        ? navigate({ to: '/sample/mail/$folder/{-$threadId}', params: { folder, threadId } })
        : navigate({ to: '/mail/$folder/{-$threadId}', params: { folder, threadId } }))
    },
  }
}
