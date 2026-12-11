import type { TableNames } from '../_generated/dataModel'

export type OwnerPath = `writes/${string}.ts`

export const TABLE_OWNERS = {
  greetings: 'writes/greetings.ts',
  threads: 'writes/threads.ts',
  messages: 'writes/messages.ts',
  attachments: 'writes/attachments.ts',
  webhookLog: 'writes/webhookLog.ts',
  authRateLimits: 'writes/authRateLimits.ts',
  sendLimits: 'writes/sendLimits.ts',
} as const satisfies Record<TableNames, OwnerPath>

export function ownerOf(table: TableNames): OwnerPath {
  return TABLE_OWNERS[table]
}

export function mayWrite(convexFile: string, table: TableNames): boolean {
  return convexFile === ownerOf(table)
}
