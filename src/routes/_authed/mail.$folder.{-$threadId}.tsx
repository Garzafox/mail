import { createFileRoute } from '@tanstack/react-router'
import { FolderScreen } from '../../features/mail/MailScreens.tsx'

export const Route = createFileRoute('/_authed/mail/$folder/{-$threadId}')({
  component: () => <FolderScreen tree="app" />,
})
