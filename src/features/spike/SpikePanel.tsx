import { Button } from 'react-aria-components/Button'
import { Dialog, DialogTrigger } from 'react-aria-components/Dialog'
import { Heading } from 'react-aria-components/Heading'
import { ListBox, ListBoxItem } from 'react-aria-components/ListBox'
import { Modal, ModalOverlay } from 'react-aria-components/Modal'
import { cssClass } from '../../global/cssClass.ts'
import styles from './Spike.module.css'

const c = (name: string) => cssClass(styles, name)

export const SPIKE_MESSAGES = [
  { id: 'm1', sender: 'ada@example.test', subject: 'Lunch on Friday' },
  { id: 'm2', sender: 'grace@example.test', subject: 'Draft of the report' },
  { id: 'm3', sender: 'alan@example.test', subject: 'Build is green' },
] as const

export function SpikePanel() {
  return (
    <section className={c('panel')} aria-labelledby="spike-title">
      <h2 id="spike-title">Sample messages</h2>
      <ListBox
        className={c('list')}
        aria-label="Messages"
        selectionMode="single"
        items={SPIKE_MESSAGES}
      >
        {(message) => (
          <ListBoxItem className={c('item')} textValue={message.subject}>
            <span className={c('sender')}>{message.sender}</span>
            <span className={c('subject')}>{message.subject}</span>
          </ListBoxItem>
        )}
      </ListBox>
      <DialogTrigger>
        <Button className={c('button')}>Write a message</Button>
        <ModalOverlay className={c('overlay')} isDismissable>
          <Modal className={c('modal')}>
            <Dialog className={c('dialog')} aria-label="New message">
              {({ close }) => (
                <>
                  <Heading slot="title" className={c('title')}>
                    New message
                  </Heading>
                  <p>This dialog is a spike. It sends nothing.</p>
                  <Button className={c('button')} onPress={close}>
                    Close
                  </Button>
                </>
              )}
            </Dialog>
          </Modal>
        </ModalOverlay>
      </DialogTrigger>
    </section>
  )
}
