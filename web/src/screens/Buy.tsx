import { useEffect, useState } from 'react'
import { Link } from 'wouter'
import { api, Notice, PhotoPicker, useSwish, type Item } from '../kit/index.ts'
import { Check } from './buy/Check.tsx'
import { limitMessage, message } from './buy/verdict.ts'
import jacket from './buy/jacket.svg'
import './Buy.css'

type Upload = { file: File; url: string; id?: string; error?: string }

export function Buy() {
  const { state, problem, refresh } = useSwish()
  const [upload, setUpload] = useState<Upload>()
  const [dismissed, setDismissed] = useState<string>()
  const [saved, setSaved] = useState<Item>()
  const checking = state?.items.find(i => i.list === 'checking' && i.id !== dismissed)
  const item = saved ? state?.items.find(i => i.id === saved.id) ?? saved
    : !upload || checking?.id === upload.id ? checking : undefined

  const url = upload?.url
  useEffect(() => () => { if (url) URL.revokeObjectURL(url) }, [url])
  useEffect(() => {
    if (upload?.id && upload.id === checking?.id) setUpload(undefined)
  }, [upload, checking])

  async function send(photo: Upload) {
    setUpload(photo)
    try {
      const added = await api.addItem(photo.file, 'checking')
      setUpload({ ...photo, id: added.id })
      await refresh()
    } catch (error) {
      setUpload({ ...photo, error: message(error) })
    }
  }

  function another() {
    // The server replaces this check when the next photo arrives.
    if (checking) setDismissed(checking.id)
    setUpload(undefined)
    setSaved(undefined)
    window.scrollTo(0, 0)
  }

  return <main className="buy kit-split">
    <Link href="/today" className="buy-close" aria-label="Close">
      <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
        <path d="M4 4l12 12M16 4 4 16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
    </Link>
    {!state ? <div className="buy-wait">
      {problem ? <Notice onRetry={refresh}>{problem}</Notice> : <p role="status">Loading your closet</p>}
    </div> : item || upload ? <Check state={state} item={item} preview={url}
      uploadError={upload?.error} retryUpload={() => upload && send({ file: upload.file, url: upload.url })}
      onSaved={setSaved} saved={saved?.list} another={another} />
      : <div className="buy-start">
        <h1>Should I<br />buy this?</h1>
        <div className="buy-example">
          <img src={jacket} alt="" />
          <strong>Add a photo or screenshot</strong>
          <p>Make sure the whole item is visible.</p>
        </div>
        <section>
          <strong>Swish will show you:</strong>
          <ul>
            <li>Outfits that include it</li>
            <li>Similar items in your closet</li>
            <li>How it might look on you if you've added your photo</li>
          </ul>
        </section>
        <Notice onRetry={refresh}>{problem || (!state.aiAvailable && limitMessage)}</Notice>
        <PhotoPicker disabled={!state.aiAvailable} onPick={([file]) => {
          if (file) void send({ file, url: URL.createObjectURL(file) })
        }} label={<>Add a photo <span aria-hidden="true">→</span></>} />
      </div>}
  </main>
}
