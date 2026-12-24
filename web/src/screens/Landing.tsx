import { useEffect, useState } from 'react'
import { HeroArt } from './landing/HeroArt.tsx'
import './Landing.css'

function hasCloset() {
  try {
    return localStorage.getItem('swish-started') === '1'
  } catch {
    return false
  }
}

function Start() {
  return (
    <>
      <a href="/start/photo" className="landing-start">
        Try it with my clothes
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
      <h1><span>You have</span> more outfits <span>than you think.</span></h1>
      <HeroArt />
      <Start />
      {hasCloset() && <a className="landing-closet" href="/today">Open my closet</a>}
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
      <section className="landing-wear">
        <div>
          <h2>What should I wear today?</h2>
          <p>Say where you're going. Swish suggests an outfit from the clothes you already have.</p>
        </div>
        <img src={browsing ? '/img/wear.webp' : undefined} width="1200" height="800" loading="lazy" alt="" />
      </section>
      <section className="landing-shirt">
        <div>
          <h2>What goes with this shirt?</h2>
          <p>Tap the shirt in your closet to see outfits that include it.</p>
        </div>
        <img src={browsing ? '/img/shirt.webp' : undefined} width="1440" height="960" loading="lazy" alt="" />
      </section>
      <section className="landing-mirror">
        <div>
          <h2>How would this look on me?</h2>
          <p>Add a full-length photo of yourself to see outfits on you. Tap any item to change it.</p>
          <p>Swish can't tell you how clothes will fit.</p>
        </div>
        <img src={browsing ? '/img/mirror.webp' : undefined} width="864" height="1296" loading="lazy" alt="" />
      </section>
      <section className="landing-shop">
        <div>
          <h2>Should I buy this?</h2>
          <p>Add a photo or screenshot. Swish checks your closet for clothes that go with it, and for anything similar.</p>
        </div>
        <img src={browsing ? '/img/shop.webp' : undefined} width="1200" height="800" loading="lazy" alt="" />
      </section>
      <section className="landing-same">
        <img src={browsing ? '/img/same.webp' : undefined} width="960" height="640" loading="lazy" alt="" />
        <div>
          <h3>We'd skip it.</h3>
          <p>You have 4 similar jackets in your closet.</p>
        </div>
      </section>
      <section className="landing-end">
        <h2>What will you wear tomorrow?</h2>
        <Start />
        <img src={browsing ? '/img/street.webp' : undefined} width="1536" height="1024" loading="lazy" alt="" />
      </section>
      <footer><a href="/privacy">Privacy</a></footer>
    </main>
  )
}
