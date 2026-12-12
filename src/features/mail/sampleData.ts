import type { DeliveryStatus } from '../../global/DeliveryBadge.tsx'
import type { MessageView } from './types.ts'

export type SampleRow = Readonly<{
  threadId: string
  message: MessageView
  deliveryStatus?: DeliveryStatus
}>

const NONE = {
  text: undefined,
  html: undefined,
  messageId: '',
  textInFile: false,
  htmlInFile: false,
} as const
const OWNER = 'owner@example.test'
const DAY = 24 * 60 * 60 * 1000
const BASE = 1796916600000

const REPORT_HTML = [
  '<p>Hello,</p>',
  '<p>The draft of the report is ready. The key numbers are below.</p>',
  '<table border="1" cellpadding="6"><thead><tr><th>Area</th><th>Result</th></tr></thead>',
  '<tbody><tr><td>Speed</td><td>Good</td></tr><tr><td>Cost</td><td>Low</td></tr></tbody></table>',
  '<p>See <a href="https://docs.example.test/report">the full report</a>.</p>',
  '<p><img src="https://images.example.test/chart.png" alt="Chart of results" width="320" height="120"></p>',
].join('')

const HOSTILE_HTML = [
  '<meta http-equiv="refresh" content="0;url=https://evil.example.test/">',
  '<script>document.body.innerHTML = "owned"</script>',
  '<style>body{background:url(https://evil.example.test/css)}</style>',
  '<h2>Your weekly digest</h2>',
  '<p onclick="alert(1)" style="color:red">Three offers for you today.</p>',
  '<p><a href="javascript:alert(1)">Open the offer</a> or <a href="https://shop.example.test/offer">visit the shop</a>.</p>',
  '<img src="https://track.example.test/pixel.gif" width="1" height="1">',
  '<iframe src="https://evil.example.test/frame"></iframe>',
  '<form action="https://evil.example.test/post"><input name="card"><button>Pay</button></form>',
].join('')

function message(
  key: string,
  fields: Partial<MessageView> & Pick<MessageView, 'subject' | 'sortAt'>,
): MessageView {
  return {
    key,
    direction: 'inbound',
    folder: 'inbox',
    from: 'ada@example.test',
    fromName: undefined,
    to: [OWNER],
    cc: [],
    isRead: false,
    body: NONE,
    attachments: [],
    ...fields,
  }
}

export const SAMPLE_ROWS: readonly SampleRow[] = [
  {
    threadId: 't1@example.test',
    message: message('m1', {
      fromName: 'Ada Example',
      subject: 'Lunch on Friday',
      sortAt: BASE - 60 * 60 * 1000,
      body: {
        ...NONE,
        text: 'Hi,\n\nAre you free for lunch on Friday? The new place near the station opens at noon.\n\nAda',
      },
    }),
  },
  {
    threadId: 't2@example.test',
    message: message('m2', {
      from: 'grace@example.test',
      fromName: 'Grace Example',
      cc: ['alan@example.test'],
      subject: 'Draft of the quarterly report',
      sortAt: BASE - 5 * 60 * 60 * 1000,
      body: { ...NONE, html: REPORT_HTML, text: 'The draft of the report is ready.' },
      attachments: [
        {
          id: 'a1',
          fileName: 'report-q4.pdf',
          contentType: 'application/pdf',
          size: 482_113,
          status: 'stored',
        },
        {
          id: 'a2',
          fileName: 'numbers.csv',
          contentType: 'text/csv',
          size: 2_048,
          status: 'stored',
        },
      ],
    }),
  },
  {
    threadId: 't3@example.test',
    message: message('m3', {
      from: 'alan@example.test',
      fromName: 'Alan Example',
      subject: 'Build is green',
      isRead: true,
      sortAt: BASE - DAY,
      body: { ...NONE, text: 'All checks pass on the main branch. Nothing to do.' },
    }),
  },
  {
    threadId: 't4@example.test',
    message: message('m4', {
      from: 'news@promo.example.test',
      fromName: 'Promo Weekly',
      subject: 'Your weekly digest',
      sortAt: BASE - 2 * DAY,
      body: { ...NONE, html: HOSTILE_HTML, text: 'Your weekly digest' },
    }),
  },
  {
    threadId: 't5@example.test',
    message: message('m5a', {
      from: 'edsger@example.test',
      fromName: 'Edsger Example',
      subject: 'Meeting notes',
      isRead: true,
      sortAt: BASE - 3 * DAY,
      body: { ...NONE, text: 'Notes from today:\n\n1. Ship the inbox.\n2. Review the design.' },
    }),
  },
  {
    threadId: 't5@example.test',
    message: message('m5b', {
      direction: 'outbound',
      folder: 'sent',
      from: OWNER,
      to: ['edsger@example.test'],
      subject: 'Re: Meeting notes',
      isRead: true,
      sortAt: BASE - 3 * DAY + 3 * 60 * 60 * 1000,
      body: { ...NONE, text: 'Thanks for the notes. I will review the design tomorrow.' },
    }),
    deliveryStatus: 'delivered',
  },
  {
    threadId: 't6@example.test',
    message: message('m6', {
      from: 'billing@example.test',
      fromName: 'Billing',
      folder: 'archive',
      subject: 'Receipt for November',
      isRead: true,
      sortAt: BASE - 20 * DAY,
      body: { ...NONE, text: 'Your receipt for November is attached.' },
    }),
  },
  {
    threadId: 't7@example.test',
    message: message('m7', {
      direction: 'outbound',
      folder: 'sent',
      from: OWNER,
      to: ['grace@example.test'],
      subject: 'Invoice question',
      isRead: true,
      sortAt: BASE - 26 * 60 * 60 * 1000,
      body: { ...NONE, text: 'Can you send the invoice again?' },
      deliveryStatus: 'bounced',
      deliveryError: 'mailbox_full',
    }),
    deliveryStatus: 'bounced',
  },
]
