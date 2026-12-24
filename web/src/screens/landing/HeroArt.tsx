import { useEffect, useRef, useState } from 'react'
import { Breeze } from '../../kit/motion/index.ts'
import './hero.css'

const outfits = ['dress', 'coat', 'knit', 'yellow', 'suit']
const HOLD = 2600
const CHANGE = 1600

function still() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

type OutfitProps = {
  name: string
  first: boolean
  state: string
  paused: boolean
  place: (image: HTMLImageElement | null) => void
  onLoad: () => void
}

function Outfit({ name, first, state, paused, place, onLoad }: OutfitProps) {
  const image = useRef<HTMLImageElement>(null)
  useEffect(() => place(image.current))
  return (
    <div className={'landing-outfit ' + state}>
      <img ref={image} src={first ? `/img/${name}.webp` : undefined} width="614" height="1052" alt=""
        onLoad={first ? onLoad : undefined} />
      <Breeze image={image} active={!!state && !paused} />
    </div>
  )
}

export function HeroArt() {
  const art = useRef<HTMLDivElement>(null)
  const images = useRef<(HTMLImageElement | null)[]>([])
  const [ready, setReady] = useState(false)
  // Which outfit is on, and which one it replaced.
  const [{ on, off }, setOutfit] = useState({ on: 0, off: -1 })
  const [paused, setPaused] = useState(false)
  const [visible, setVisible] = useState(true)

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setVisible(entry!.isIntersecting))
    observer.observe(art.current!)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!ready || paused || !visible || still()) return
    let current = true
    const next = (on + 1) % outfits.length
    const timer = setTimeout(async () => {
      const image = images.current[next]!
      image.src ||= `/img/${outfits[next]}.webp`
      // Wait for the picture, so a slow connection never shows half an outfit.
      await image.decode().catch(() => {})
      if (current && image.naturalWidth && !document.hidden) setOutfit({ on: next, off: on })
    }, off < 0 ? HOLD : HOLD + CHANGE)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [ready, paused, visible, on, off])

  return (
    <div className="landing-art" data-ready={ready} ref={art}>
      <svg aria-hidden="true" viewBox="0 0 390 474" preserveAspectRatio="none" fill="var(--cream)">
        <path d="M10 344C26 262 180 244 297 157C374 100 348 59 235 115
          L249 132C348 80 376 104 297 169C180 270 31 308 32 346
          L30 338 26 348 27 336 20 344 23 333 15 345 17 335Z" />
        <g fill="none" stroke="var(--cream)" strokeLinecap="round">
          <path d="M8 343C26 259 180 242 297 156C373 99 348 58 241 113
            M13 347C27 298 180 254 297 165C377 104 348 72 243 125" />
          <path strokeWidth="2" d="M15 339C28 272 180 252 297 163C374 101 348 69 237 122
            M24 346C30 285 180 258 297 166C377 103 348 76 245 129" />
          <path opacity=".65" d="M7 336C26 253 180 239 297 155C373 99 348 56 235 112
            M34 349C30 312 180 272 297 170C377 105 348 81 250 133" />
        </g>
      </svg>
      {outfits.map((outfit, i) => (
        <Outfit key={outfit} name={outfit} first={i === 0} state={i === on ? 'is-on' : i === off ? 'is-off' : ''}
          paused={paused} place={image => { images.current[i] = image }} onLoad={() => setReady(true)} />
      ))}
      <button type="button" className="landing-pause" onClick={() => setPaused(!paused)}>
        {paused ? 'Play animation' : 'Pause animation'}
      </button>
    </div>
  )
}
