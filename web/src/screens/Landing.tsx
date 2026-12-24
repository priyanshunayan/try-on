import { useEffect, useRef, useState } from 'react'
import { Breeze } from '../kit/motion/index.ts'
import { HeroArt } from './landing/HeroArt.tsx'
import './Landing.css'

function hasCloset() {
  try {
    return localStorage.getItem('swish-started') === '1'
  } catch {
    return false
  }
}

type ArtProps = { name: string; show: boolean; width: number; height: number; tall?: boolean }

// Phones and upright tablets get a tall drawing that fills the screen under the words.
function Art({ name, show, width, height, tall = true }: ArtProps) {
  const image = useRef<HTMLImageElement>(null)
  return (
    <><picture>
      {tall && <source media="(max-width: 767px), (orientation: portrait)" srcSet={show ? `/img/${name}-tall.webp` : undefined} width="900" height="1350" />}
      <img ref={image} src={show ? `/img/${name}.webp` : undefined} width={width} height={height} loading="lazy" alt="" />
    </picture><Breeze image={image} /></>
  )
}

function Start() {
  return (
    <>
      <a href="/start/photo" className="landing-start">
        Style me
        <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none"
          stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 12h14m-6-6 6 6-6 6" />
        </svg>
      </a>
      <p>Free. No sign-up needed.</p>
    </>
  )
}

function Hero() {
  return (
    <header className="landing-hero">
      <div className="landing-brand">
        <svg aria-hidden="true" viewBox="0 0 100 100" fill="currentColor">
          {[0, 60, 120, 180, 240, 300].map(angle => (
            <ellipse key={angle} cx="50" cy="25" rx="15" ry="24" transform={`rotate(${angle} 50 50)`} />
          ))}
          <circle cx="50" cy="50" r="13" fill="var(--red)" />
        </svg>
        Swish
      </div>
      <div className="landing-words">
        <h1>Let’s find you <span>something <span>to wear.</span></span></h1>
        <p>Your personal stylist, here <br />to make you look good.</p>
        <Start />
      </div>
      {hasCloset() && <a className="landing-closet" href="/today">Open my closet</a>}
      <HeroArt />
      <a className="landing-more" href="#wear">
        See how it works
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none"
          stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 5v14m-6-6 6 6 6-6" />
        </svg>
      </a>
    </header>
  )
}

export function Landing() {
  const [browsing, setBrowsing] = useState(false)

  // Native lazy loading alone can fetch several large illustrations before the first scroll.
  useEffect(() => {
    const showImages = () => setBrowsing(true)
    if (window.scrollY > 0) return showImages()
    window.addEventListener('scroll', showImages, { once: true })
    return () => window.removeEventListener('scroll', showImages)
  }, [])

  return (
    <main className="landing">
      <Hero />
      <section className="landing-wear" id="wear">
        <div>
          <h2>What should I wear today?</h2>
          <p>Say where you're going. Swish suggests an outfit from the clothes you already have.</p>
        </div>
        <Art name="wear" show={browsing} width={1200} height={800} />
      </section>
      <section className="landing-shirt">
        <div>
          <h2>What goes with this shirt?</h2>
          <p>Tap the shirt in your closet to see outfits that include it.</p>
        </div>
        <Art name="shirt" show={browsing} width={1440} height={960} />
      </section>
      <section className="landing-mirror">
        <div>
          <h2>How would this look on me?</h2>
          <p>Add a full-length photo of yourself to see outfits on you. Tap any item to change it.</p>
          <p>Swish can't tell you how clothes will fit.</p>
        </div>
        <Art name="mirror" show={browsing} width={864} height={1296} tall={false} />
      </section>
      <section className="landing-shop">
        <div>
          <h2>Should I buy this?</h2>
          <p>Add a photo or screenshot. Swish checks your closet for clothes that go with it, and for anything similar.</p>
        </div>
        <Art name="shop" show={browsing} width={1200} height={800} />
      </section>
      <section className="landing-same">
        <div>
          <h2>We'd skip this jacket.</h2>
          <p>Nothing in your closet goes with it.</p>
        </div>
        <Art name="same" show={browsing} width={1200} height={800} />
      </section>
      <section className="landing-end">
        <h2>What will you wear tomorrow?</h2>
        <Start />
        <Art name="street" show={browsing} width={1536} height={1024} />
      </section>
      <footer><a href="/privacy">Privacy</a></footer>
    </main>
  )
}
