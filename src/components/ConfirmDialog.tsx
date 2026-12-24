import { useEffect, useId, useRef, useState } from 'react'
import { T } from '../i18n.ts'

interface ConfirmProps {
  open: boolean
  title: string
  message?: string
  confirmLabel?: string
  cancelLabel?: string
  danger?: boolean
  onConfirm: () => void
  onCancel: () => void
}

/** Accessible native modal <dialog> for confirmations (replaces browser window.confirm). */
export function ConfirmDialog({
  open, title, message, confirmLabel, cancelLabel, danger = false, onConfirm, onCancel,
}: ConfirmProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const descId = useId()

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    else if (!open && dialog.open) dialog.close()
  }, [open])

  // Pointer-based light dismiss fallback for browsers without <dialog closedby="any">
  const pressedOutside = useRef(false)
  const isOutside = (e: React.PointerEvent<HTMLDialogElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={message ? descId : undefined}
      className="app-dialog"
      onCancel={e => { e.preventDefault(); onCancel() }}
      onPointerDown={e => { pressedOutside.current = isOutside(e) }}
      onPointerUp={e => { if (pressedOutside.current && isOutside(e)) onCancel(); pressedOutside.current = false }}
    >
      <div className="p-6 text-center space-y-3">
        <h1 id={titleId} className="font-display text-xl font-extrabold text-gray-900 leading-tight">{title}</h1>
        {message && <p id={descId} className="text-sm text-gray-500 leading-relaxed">{message}</p>}
        <div className="flex gap-3 pt-3">
          <button
            type="button"
            autoFocus={danger}
            onClick={onCancel}
            className="btn-secondary flex-1"
          >
            {cancelLabel ?? T('Annuler')}
          </button>
          <button
            type="button"
            autoFocus={!danger}
            onClick={onConfirm}
            className={danger
              ? 'flex-1 py-3.5 rounded-2xl text-base font-bold bg-red-500 text-white active:scale-[0.98] transition-transform'
              : 'btn-primary flex-1'}
          >
            {confirmLabel ?? T('Confirmer')}
          </button>
        </div>
      </div>
    </dialog>
  )
}

interface PromptProps {
  open: boolean
  title: string
  message?: string
  defaultValue?: string
  placeholder?: string
  confirmLabel?: string
  onSubmit: (value: string) => void
  onCancel: () => void
}

/** Accessible native modal <dialog> for short text prompts (e.g. saving a meal combo). */
export function PromptDialog({
  open, title, message, defaultValue = '', placeholder, confirmLabel, onSubmit, onCancel,
}: PromptProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const [prevOpen, setPrevOpen] = useState(open)
  const [value, setValue] = useState(defaultValue)
  const titleId = useId()
  const descId = useId()

  if (open !== prevOpen) {
    setPrevOpen(open)
    if (open) setValue(defaultValue)
  }

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) {
      dialog.showModal()
      requestAnimationFrame(() => inputRef.current?.select())
    } else if (!open && dialog.open) dialog.close()
  }, [open])

  const pressedOutside = useRef(false)
  const isOutside = (e: React.PointerEvent<HTMLDialogElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={message ? descId : undefined}
      className="app-dialog"
      onCancel={e => { e.preventDefault(); onCancel() }}
      onPointerDown={e => { pressedOutside.current = isOutside(e) }}
      onPointerUp={e => { if (pressedOutside.current && isOutside(e)) onCancel(); pressedOutside.current = false }}
    >
      <form
        className="p-6 text-center space-y-3"
        onSubmit={e => {
          e.preventDefault()
          const clean = value.trim()
          if (clean) onSubmit(clean)
        }}
      >
        <h1 id={titleId} className="font-display text-xl font-extrabold text-gray-900 leading-tight">{title}</h1>
        {message && <p id={descId} className="text-sm text-gray-500 leading-relaxed">{message}</p>}
        <input
          ref={inputRef}
          autoFocus
          type="text"
          placeholder={placeholder}
          className="field text-center font-semibold"
          value={value}
          onChange={e => setValue(e.target.value)}
        />
        <div className="flex gap-3 pt-2">
          <button type="button" onClick={onCancel} className="btn-secondary flex-1">{T('Annuler')}</button>
          <button type="submit" disabled={!value.trim()} className="btn-primary flex-1 disabled:opacity-40">
            {confirmLabel ?? T('Enregistrer')}
          </button>
        </div>
      </form>
    </dialog>
  )
}
