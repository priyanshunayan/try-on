import { useState } from 'react'
import './hero.css'

export function HeroArt() {
  const [loaded, setLoaded] = useState(0)
  const onLoad = () => setLoaded(count => count + 1)

  return (
    <div className="landing-art" aria-hidden="true" data-ready={loaded === 2}>
      <svg viewBox="0 0 390 474" preserveAspectRatio="none" fill="var(--cream)">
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
      <img src="/img/coat.webp" width="614" height="1052" alt="" onLoad={onLoad} />
      <img src="/img/dress.webp" width="614" height="1052" alt="" onLoad={onLoad} />
    </div>
  )
}
