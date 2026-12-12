import { expect, test } from '@playwright/test'

const SEED_SUBJECT = 'Plans for the local test'
const SEED_BODY = 'This message comes from the local seed. It is not real mail.'
const FAKE_SIGN_IN = 'Sign in with the local test account'
const SEND_OFF = 'Sending is off for now. Your message is not sent.'

test('the owner signs in, reads a seeded thread, cannot send while sending is off and signs out', async ({
  page,
}) => {
  await page.goto('/sign-in')
  await page.getByRole('button', { name: FAKE_SIGN_IN }).click()
  await expect(page).toHaveURL(/\/mail\/inbox$/)
  await page.goto('/')
  await expect(page).toHaveURL(/\/mail\/inbox$/)
  await expect(page.getByText('Project template')).toHaveCount(0)

  const list = page.getByRole('listbox', { name: 'Inbox messages' })
  await expect(list).toBeVisible()
  await list.getByRole('option', { name: new RegExp(SEED_SUBJECT) }).click()
  await expect(page.getByRole('heading', { level: 2, name: SEED_SUBJECT })).toBeVisible()
  await expect(
    page.getByRole('region', { name: /Message from sender@example\.test/ }).getByText(SEED_BODY),
  ).toBeVisible()

  await page.getByRole('link', { name: 'Reply', exact: true }).click()
  await expect(page).toHaveURL(/\/compose\?reply=[^&]+&mode=reply$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Reply' })).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'Subject' })).toHaveValue(`Re: ${SEED_SUBJECT}`)
  await expect(page.getByText('sender@example.test')).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('link', { name: 'Reply all' })).toBeVisible()

  await page.getByRole('link', { name: 'New message' }).click()
  await expect(page).toHaveURL(/\/compose$/)
  await expect(page.getByRole('heading', { level: 1, name: 'New message' })).toBeVisible()
  const to = page.getByLabel('To', { exact: true })
  await to.fill('friend@example.test')
  await to.press('Enter')
  await page.getByRole('textbox', { name: 'Subject' }).fill('A reply from the local test')
  await page.getByRole('textbox', { name: 'Message' }).fill('This text stays in the local backend.')
  await page.getByRole('button', { name: 'Send' }).click()
  await expect(page.getByRole('alert')).toHaveText(SEND_OFF)

  await page.goto('/mail/inbox')
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page).toHaveURL(/\/sign-in$/)
  await page.goto('/mail/inbox')
  await expect(page).toHaveURL(/\/sign-in$/)
})

test('the owner marks a thread unread, filters, bulk archives and moves it back', async ({
  page,
}) => {
  await page.goto('/sign-in')
  await page.getByRole('button', { name: FAKE_SIGN_IN }).click()
  await expect(page).toHaveURL(/\/mail\/inbox$/)
  const inboxTab = page.getByRole('navigation', { name: 'Folders' }).getByRole('link', {
    name: /^Inbox/,
  })

  const list = page.getByRole('listbox', { name: 'Inbox messages' })
  await list.getByRole('option', { name: new RegExp(SEED_SUBJECT) }).click()
  await expect(page.getByRole('heading', { level: 2, name: SEED_SUBJECT })).toBeVisible()
  await page.getByRole('button', { name: 'Mark unread' }).click()
  await expect(page.getByText('Marked unread.')).toBeVisible()
  await expect(inboxTab).toContainText('1 unread')

  await page.getByRole('button', { name: 'Unread only' }).click()
  await expect(list.getByRole('option')).toHaveCount(1)
  await page.getByRole('button', { name: 'Select' }).click()
  await list.getByRole('option', { name: new RegExp(SEED_SUBJECT) }).click()
  await expect(page.getByText('1 selected')).toBeVisible()
  await page.getByRole('button', { name: 'Archive' }).click()
  await expect(page.getByText('1 conversations moved to the archive.')).toBeVisible()
  await expect(page.getByText('No unread mail in this folder.')).toBeVisible()
  await expect(inboxTab).not.toContainText('unread')

  await page
    .getByRole('navigation', { name: 'Folders' })
    .getByRole('link', { name: 'Archive' })
    .click()
  await page
    .getByRole('listbox', { name: 'Archive messages' })
    .getByRole('option', { name: new RegExp(SEED_SUBJECT) })
    .click()
  await page.getByRole('button', { name: 'Move back' }).click()
  await expect(page).toHaveURL(/\/mail\/archive$/)
  await page
    .getByRole('navigation', { name: 'Folders' })
    .getByRole('link', { name: /^Inbox/ })
    .click()
  await expect(
    page.getByRole('listbox', { name: 'Inbox messages' }).getByRole('option', {
      name: new RegExp(SEED_SUBJECT),
    }),
  ).toBeVisible()
})

test('a visitor without the session cookie still goes to the sign-in page', async ({ page }) => {
  await page.goto('/mail/inbox')
  await expect(page).toHaveURL(/\/sign-in$/)
})
