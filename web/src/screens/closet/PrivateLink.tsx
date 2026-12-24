import { useRef, useState } from 'react'
import { api, ApiProblem, Button, Notice, Tray } from '../../kit/index.ts'

export function PrivateLink({ close }: { close: () => void }) {
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const [message, setMessage] = useState('')
  const field = useRef<HTMLInputElement>(null)

  async function create() {
    setBusy(true)
    setProblem('')
    try {
      setUrl((await api.createLink()).url)
    } catch (error) {
      setProblem(error instanceof ApiProblem ? error.message : "Couldn't make a link. Try again.")
    } finally {
      setBusy(false)
    }
  }

  async function send(share: boolean) {
    setMessage('')
    try {
      if (share && navigator.share) {
        await navigator.share({ title: 'My Swish closet', url })
      } else if (!share && navigator.clipboard) {
        await navigator.clipboard.writeText(url)
        setMessage('Link copied.')
      } else {
        field.current?.select()
        setMessage('Copy the selected link to share it.')
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
      field.current?.select()
      setMessage('Copy the selected link to share it.')
    }
  }

  return <Tray open title="Open my closet on another device" onClose={close}>
    <p>Anyone with the link can see and change your closet. Keep it private.</p>
    {url ? <>
      <input className="closet-field" aria-label="Private link" ref={field} value={url} readOnly
        onFocus={event => event.currentTarget.select()} />
      <div className="closet-actions">
        <Button variant="secondary" onClick={() => send(false)}>Copy link</Button>
        <Button onClick={() => send(true)}>Share link</Button>
      </div>
      {message && <p role="status">{message}</p>}
    </> : <>
      <p>Making a new link stops the old one from working.</p>
      <Notice>{problem}</Notice>
      <Button disabled={busy} onClick={create}>{busy ? 'Making your link…' : 'Make a link'}</Button>
    </>}
  </Tray>
}
