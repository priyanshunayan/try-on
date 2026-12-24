import { useEffect, useState } from 'react'
import { opinion } from '../../../../shared/style.ts'
import { api, ApiProblem, type Item, type Occasion, type Suggestion } from '../../kit/index.ts'
import { readToday, remember, sameItems } from './outfit.ts'

type Selection = { current?: Suggestion; index: number; wrapped?: boolean; opinionState?: 'asking' | 'answered' }

export function withSuggestions(current: Suggestion | undefined, outfits: Suggestion[]): Selection {
  if (!current) return { current: outfits[0], index: 0 }
  return { current, index: outfits.findIndex(o => sameItems(o.itemIds, current.itemIds)) }
}

export function atIndex(outfits: Suggestion[], next: number): Selection {
  const wrapped = next >= outfits.length
  const index = wrapped ? 0 : next
  return { index, current: outfits[index], wrapped }
}

export function swap(chosen: Item[], occasion: Occasion, index: number, outfits?: Suggestion[]): Selection {
  const itemIds = chosen.map(i => i.id)
  const match = outfits?.findIndex(o => sameItems(o.itemIds, itemIds)) ?? -1
  if (outfits && match >= 0) return atIndex(outfits, match)
  return { index, opinionState: 'asking', current: { itemIds, occasion, reason: opinion(chosen, occasion) } }
}

export function askStylist(outfit: Suggestion, done: (reason: string) => void) {
  let active = true
  const timer = setTimeout(async () => {
    const { reason } = await api.getOpinion(outfit.itemIds, outfit.occasion).catch(() => outfit)
    if (active) done(reason || outfit.reason)
  }, 600)
  return () => {
    active = false
    clearTimeout(timer)
  }
}

export function useOutfits(items: Item[], date: string, chosen?: Occasion) {
  const [selection, setSelection] = useState(() => {
    const stored = readToday(items, date)
    const current = stored && (!chosen || chosen === stored.occasion) ? stored : undefined
    return withSuggestions(current, [])
  })
  const { index, wrapped, current, opinionState } = selection
  const occasion = chosen ?? current?.occasion ?? 'everyday'
  const [outfits, setOutfits] = useState<Suggestion[]>()
  const [problem, setProblem] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [wipe, setWipe] = useState(0)

  useEffect(() => {
    let active = true
    api.getSuggestions({ occasion, count: 8 }).then(({ outfits }) => {
      if (!active) return
      setOutfits(outfits)
      setSelection(prev => {
        const next = withSuggestions(prev.current, outfits)
        if (prev.opinionState !== 'asking') return next
        return next.index < 0 ? prev : atIndex(outfits, next.index)
      })
    }, error => {
      if (active) setProblem(error instanceof ApiProblem ? error.message : "Couldn't get outfits. Try again.")
    })
    return () => { active = false }
  }, [occasion, attempt])

  useEffect(() => {
    if (current) remember(current, date)
  }, [current, date])

  useEffect(() => {
    if (opinionState !== 'asking' || !current || (!outfits && !problem)) return
    return askStylist(current, reason => {
      setSelection(prev => prev.current === current
        ? { ...prev, opinionState: 'answered', current: { ...current, reason } }
        : prev)
    })
  }, [opinionState, current, outfits, problem])

  function changeItems(chosen: Item[]) {
    const itemIds = chosen.map(i => i.id)
    if (!current || !itemIds.length || sameItems(current.itemIds, itemIds)) return
    setSelection(swap(chosen, occasion, index, outfits))
  }

  function show(next: number, paint = true) {
    if (!outfits?.length) return
    setSelection(atIndex(outfits, next))
    if (paint) setWipe(n => n + 1)
  }

  function retry() {
    setProblem('')
    setAttempt(n => n + 1)
  }

  return { current, index, wrapped, opinionState, outfits, occasion, problem, wipe, changeItems, show, retry }
}
