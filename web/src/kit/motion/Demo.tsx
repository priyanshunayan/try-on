import { useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Button, ItemTile, Notice, Shell, Stage, Tray } from '../index.ts'
import {
  BrushStroke, flyTo, HangIn, HeartDab, HopIn, Rail, SketchFigure, Stamp,
  StrokeWipe, SwipeDeck, SwingAway, TabMarker,
} from './index.ts'
import { photo, tops } from './samples.ts'
import './demo.css'

const ids = tops.map(item => item.id)
const tiles = tops.map(item => <ItemTile key={item.id} item={item} />)
const rail = tops.map(item => <img key={item.id} src={item.photoUrl} alt="" />)
const first = tops[0]!

function Example({ title, children }: { title: string; children: ReactNode }) {
  const [round, setRound] = useState(0)
  return <section className="demo-example">
    <header><h2>{title}</h2>
      <Button variant="plain" onClick={() => setRound(n => n + 1)}>Replay</Button>
    </header>
    <div key={round}>{children}</div>
  </section>
}

function Outfit() {
  const [saved, setSaved] = useState(false)
  const [open, setOpen] = useState(false)
  const [shirt, setShirt] = useState(first.id)
  return <>
    <div className="demo-stage">
      <StrokeWipe first>
        <Stage photo={photo} items={tops} worn={[shirt]} preload={ids} />
      </StrokeWipe>
      <Button className="demo-heart" variant="plain" aria-label="Save outfit" aria-pressed={saved}
        onClick={() => setSaved(!saved)}><HeartDab saved={saved} /></Button>
    </div>
    <Button onClick={() => setOpen(true)}>Change your T-shirt</Button>
    <Tray title="Change your T-shirt" open={open} onClose={() => setOpen(false)}>
      <div className="demo-grid">{tops.map(item =>
        <ItemTile key={item.id} item={item} selected={shirt === item.id} onClick={() => setShirt(item.id)} />)}
      </div>
      <Button onClick={() => setOpen(false)}>Done</Button>
    </Tray>
  </>
}

function Outfits() {
  const [index, setIndex] = useState(0)
  const [wipe, setWipe] = useState(0)
  return <>
    <StrokeWipe replay={wipe}>
      <SwipeDeck index={index} onChange={setIndex}>
        {tops.map(item => <div key={item.id}>
          <Stage photo={photo} items={tops} worn={[item.id]} />
          <p>{item.name} and cream jeans</p>
        </div>)}
      </SwipeDeck>
    </StrokeWipe>
    <Button variant="secondary" onClick={() => {
      setIndex((index + 1) % tops.length)
      setWipe(n => n + 1)
    }}>Show another outfit</Button>
  </>
}

function Preparing() {
  const [ready, setReady] = useState(false)
  return <>
    <div className="demo-prepare">
      <SketchFigure>{ready && <Stage photo={photo} items={tops} worn={['0']} />}</SketchFigure>
    </div>
    <div className="demo-grid">
      <ItemTile item={ready ? first : { ...first, name: 'T-shirt', reading: 'working' }} />
      <ItemTile item={{ ...tops[1]!, layer: { status: ready ? 'ready' : 'working' } }} />
    </div>
    <Button variant="secondary" onClick={() => setReady(!ready)}>{ready ? 'Start again' : 'Show photo'}</Button>
  </>
}

function Checking() {
  const [answer, setAnswer] = useState<'buy' | 'skip'>()
  return <>
    <div className="demo-check">
      <ItemTile item={first} />
      <Rail items={rail} matches={answer && <div className="demo-grid">{tiles.slice(1)}</div>} />
    </div>
    <div className="demo-actions">
      <Button variant="secondary" onClick={() => setAnswer('buy')}>We'd buy it</Button>
      <Button variant="secondary" onClick={() => setAnswer('skip')}>We'd skip it</Button>
    </div>
    {answer === 'buy' && <div className="demo-answer">
      <Stamp><h3>We'd buy it</h3></Stamp>
      <div className="demo-grid">{tiles.map((tile, i) => <HopIn index={i} key={i}>{tile}</HopIn>)}</div>
    </div>}
    {answer === 'skip' && <div className="demo-answer">
      <h3>We'd skip it</h3>
      <SwingAway similar={<div className="demo-grid">{tiles.slice(1)}</div>}>{tiles[0]}</SwingAway>
    </div>}
  </>
}

function Closet() {
  const source = useRef<HTMLDivElement>(null)
  const target = useRef<HTMLButtonElement>(null)
  const [closet, setCloset] = useState(false)
  return <>
    <div className="demo-grid" ref={source}>
      {tiles.map((tile, i) => <HangIn key={i} index={i}>{tile}</HangIn>)}
    </div>
    <Button variant="secondary" onClick={() => flyTo(source.current!.querySelector('img')!, target.current!)}>
      Add to closet
    </Button>
    <div className="demo-actions">
      <Button variant="plain" onClick={() => setCloset(false)} aria-pressed={!closet}>Today<TabMarker active={!closet} /></Button>
      <Button variant="plain" ref={target} onClick={() => setCloset(true)} aria-pressed={closet}>Closet<TabMarker active={closet} /></Button>
    </div>
  </>
}

export default function Demo() {
  return <Shell nav={false}><main className="demo">
    <div className="demo-heading"><h1>Swish in motion</h1><BrushStroke /></div>
    <Example title="Your first outfit"><Outfit /></Example>
    <Example title="Swipe outfits"><Outfits /></Example>
    <Example title="Getting this ready"><Preparing /></Example>
    <Example title="Should I buy this?"><Checking /></Example>
    <Example title="Closet"><Closet /></Example>
    <Example title="Brushstrokes">
      <div className="demo-paint"><BrushStroke /><BrushStroke mode="wipe" /><BrushStroke mode="flick" /></div>
      <Notice>Something went wrong. Try again.</Notice>
    </Example>
  </main></Shell>
}
