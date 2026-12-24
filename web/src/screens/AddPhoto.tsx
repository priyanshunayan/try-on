import { useEffect, useRef, useState } from 'react'
import { api, Button, Notice, PhotoPicker, useSwish } from '../kit/index.ts'
import { Breeze, StrokeWipe } from '../kit/motion/index.ts'
import { errorMessage, markStarted, useVisit } from './start/visit.tsx'
import './AddPhoto.css'

export function AddPhoto() {
  const { state, problem, refresh } = useSwish()
  const [selection, setSelection] = useState<{ file: File; url: string }>()
  const [failure, setFailure] = useState('')
  const [sending, setSending] = useState(false)
  const { close, go, query, navigate } = useVisit(sending)
  const next = '/start/clothes' + query
  const screen = useRef<HTMLElement>(null)
  const example = useRef<HTMLImageElement>(null)

  useEffect(() => () => {
    if (selection) URL.revokeObjectURL(selection.url)
  }, [selection])

  async function send(file: File) {
    setFailure('')
    setSending(true)
    try {
      await api.uploadPhoto(file)
    } catch (error) {
      setFailure(errorMessage(error))
      setSending(false)
      return
    }
    markStarted()
    setSending(false)
    if (screen.current) navigate(next)
    await refresh()
  }

  function choose([file]: File[]) {
    if (!file || sending) return
    setSelection({ file, url: URL.createObjectURL(file) })
    void send(file)
  }

  return <main ref={screen} className="start start-photo kit-split">
    <header>
      <h1>Add a photo <br />of yourself</h1>
      {close}
    </header>
    <div className="start-frame">
      {selection
        ? <StrokeWipe replay={selection.url}><img src={selection.url} alt="Your photo" /></StrokeWipe>
        : <><img ref={example} src="/img/coat.webp" alt="" /><Breeze image={example} /></>}
    </div>
    <section className="start-sheet">
      <p>Face the camera. Make sure your whole body is in the photo.</p>
      {!state && (problem ? <Notice onRetry={refresh}>{problem}</Notice> : <p role="status">Loading…</p>)}
      {failure && selection && <Notice onRetry={() => send(selection.file)}>{failure}</Notice>}
      <PhotoPicker disabled={!state || sending} onPick={choose}
        label={sending ? <span role="status">Uploading your photo…</span> : 'Choose a photo'}>
        <Button variant="secondary" onClick={() => go(next)}>Skip for now</Button>
      </PhotoPicker>
      <p>We store your photo to show you outfits. OpenAI uses it to create the previews and suggest outfits.</p>
    </section>
  </main>
}
