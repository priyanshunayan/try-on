import { useRef, useState } from 'react'
import type { ComponentProps, ReactNode } from 'react'
import type { Item } from '../../../shared/types.ts'
import { BrushStroke, Hanger, PaintedEdge, WriteIn } from './motion/index.ts'
import { itemStatus } from './layers.ts'

type ButtonProps = ComponentProps<'button'> & { variant?: 'primary' | 'secondary' | 'blue' | 'plain' }

export function Button({ variant = 'primary', className = '', type = 'button', ...props }: ButtonProps) {
  return <button type={type} className={`kit-button kit-${variant} ${className}`} {...props} />
}

type TileProps = {
  item: Item
  label?: string
  selected?: boolean
  onClick?: () => void
  className?: string
}

export function ItemTile({ item, label, selected, onClick, className = '' }: TileProps) {
  const status = itemStatus(item)
  const reading = item.reading === 'working' || item.reading === 'waiting'
  const [startedReading] = useState(reading)
  const preparing = item.layer.status === 'working' || item.layer.status === 'waiting'
  const content = <>
    {reading && <Hanger />}
    <img src={item.photoUrl} alt="" />
    {startedReading && item.reading === 'ready'
      ? <WriteIn>{label ?? item.name}</WriteIn>
      : <span>{label ?? item.name}</span>}
    {preparing && <PaintedEdge />}
    {status && <small>{status}</small>}
    {item.inWash && <small>In the wash</small>}
  </>
  const classes = `kit-item ${item.inWash ? 'kit-wash' : ''} ${className}`
  return onClick
    ? <button type="button" className={classes} aria-pressed={selected} onClick={onClick}>{content}</button>
    : <div className={classes}>{content}</div>
}

type PickerProps = {
  onPick: (files: File[]) => void
  multiple?: boolean
  disabled?: boolean
  label?: ReactNode
  children?: ReactNode
}

export function PhotoPicker({ onPick, multiple, disabled, label = 'Choose a photo', children }: PickerProps) {
  const library = useRef<HTMLInputElement>(null)
  const camera = useRef<HTMLInputElement>(null)
  function pick(input: HTMLInputElement) {
    const files = Array.from(input.files ?? [])
    input.value = ''
    if (files.length) onPick(files)
  }
  return <div className="kit-picker">
    <input hidden ref={library} type="file" accept="image/*" multiple={multiple}
      onChange={event => pick(event.currentTarget)} />
    <input hidden ref={camera} type="file" accept="image/*" capture="environment"
      onChange={event => pick(event.currentTarget)} />
    <Button disabled={disabled} onClick={() => library.current?.click()}>{label}</Button>
    <Button className="kit-camera" variant="secondary" disabled={disabled} onClick={() => camera.current?.click()}>
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M3 7h5l2-3h4l2 3h5v13H3Z" strokeLinejoin="round" />
        <circle cx="12" cy="13" r="4" />
      </svg>
      Take a photo
    </Button>
    {children}
  </div>
}

export function Notice({ children, onRetry }: { children: ReactNode; onRetry?: () => void }) {
  if (!children) return null
  return <div className="kit-notice" role="alert">
    <span><BrushStroke mode="half" />{children}</span>
    {onRetry && <Button variant="plain" onClick={onRetry}>Try again</Button>}
  </div>
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return <section className="kit-empty">
    <h2>{title}</h2>
    {children}
  </section>
}
