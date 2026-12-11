import { createFileRoute } from '@tanstack/react-router'
import { FolderScreen } from '../features/mail/MailScreens.tsx'

export const Route = createFileRoute('/sample/mail/$folder/{-$threadId}')({
  head: () => ({ meta: [{ name: 'robots', content: 'noindex' }] }),
  component: () => <FolderScreen tree="sample" />,
})
