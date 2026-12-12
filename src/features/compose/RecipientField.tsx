import { useId, useState, type KeyboardEvent } from 'react'
import { Button } from 'react-aria-components/Button'
import { Tag, TagGroup, TagList } from 'react-aria-components/TagGroup'
import { cssClass } from '../../global/cssClass.ts'
import styles from './Compose.module.css'
import { addAddresses, RECIPIENT_LIMIT, splitAddresses } from './composeModel.ts'

const c = (name: string) => cssClass(styles, name)

type Props = Readonly<{
  label: string
  addresses: readonly string[]
  onChange: (next: string[]) => void
  placeholder?: string
}>

function RemoveIcon() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
      <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.75" fill="none" />
    </svg>
  )
}

export function RecipientField({ label, addresses, onChange, placeholder = '' }: Props) {
  const inputId = useId()
  const errorId = useId()
  const [text, setText] = useState('')
  const [invalid, setInvalid] = useState<string[]>([])

  const commit = () => {
    const { valid, invalid: bad } = splitAddresses(text)
    const next = addAddresses(addresses, valid).slice(0, RECIPIENT_LIMIT)
    if (next.length !== addresses.length) onChange(next)
    setInvalid(bad)
    setText(bad.join(' '))
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' || event.key === ',' || event.key === ';') {
      event.preventDefault()
      commit()
    } else if (event.key === 'Backspace' && text === '' && addresses.length > 0) {
      onChange(addresses.slice(0, -1))
    }
  }

  const remove = (keys: Set<unknown>) => {
    onChange(addresses.filter((address) => !keys.has(address)))
  }

  return (
    <div className={c('field')}>
      <label className={c('fieldLabel')} htmlFor={inputId}>
        {label}
      </label>
      <div className={c('recipientBox')} data-invalid={invalid.length > 0 || undefined}>
        {addresses.length > 0 && (
          <TagGroup aria-label={`${label} recipients`} onRemove={remove} className={c('tagGroup')}>
            <TagList className={c('tagList')}>
              {addresses.map((address) => (
                <Tag key={address} id={address} textValue={address} className={c('tag')}>
                  <span className={c('tagText')}>{address}</span>
                  <Button slot="remove" aria-label="Remove" className={c('tagRemove')}>
                    <RemoveIcon />
                  </Button>
                </Tag>
              ))}
            </TagList>
          </TagGroup>
        )}
        <input
          id={inputId}
          className={c('recipientInput')}
          type="text"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="off"
          spellCheck={false}
          placeholder={addresses.length === 0 ? placeholder : ''}
          value={text}
          aria-invalid={invalid.length > 0}
          aria-describedby={invalid.length > 0 ? errorId : undefined}
          onChange={(event) => {
            setText(event.target.value)
          }}
          onKeyDown={onKeyDown}
          onBlur={commit}
        />
      </div>
      {invalid.length > 0 && (
        <p id={errorId} className={c('fieldError')}>
          Not a valid address: {invalid.join(', ')}
        </p>
      )}
    </div>
  )
}
