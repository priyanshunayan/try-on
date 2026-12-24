import { useEffect, useState } from 'react'
import { opinion } from '../../../../shared/style.ts'
import { api, ApiProblem, type Item, type Occasion, type Suggestion } from '../../kit/index.ts'
import { readToday, remember, sameItems } from './outfit.ts'

type Selection = { current?: Suggestion; index: number; wrapped?: boolean }

export function withSuggestions(current: Suggestion | undefined, outfits: Suggestion[]): Selection {
  if (!current) return { current: outfits[0], index: 0 }
  return { current, index: outfits.findIndex(o => sameItems(o.itemIds, current.itemIds)) }
}

export function atIndex(outfits: Suggestion[], next: number): Selection {
  const wrapped = next >= outfits.length
  const index = wrapped ? 0 : next
  return { index, current: outfits[index], wrapped }
}

export function useOutfits(items: Item[], date: string, chosen?: Occasion) {
  const [selection, setSelection] = useState(() => {
    const stored = readToday(items, date)
    return withSuggestions(chosen && chosen !== stored?.occasion ? undefined : stored, [])
  })
  const { current, index, wrapped } = selection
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
      setSelection(prev => withSuggestions(prev.current, outfits))
    }, error => {
      if (active) setProblem(error instanceof ApiProblem ? error.message : "Couldn't get outfits. Try again.")
    })
    return () => { active = false }
  }, [occasion, attempt])

  useEffect(() => {
    if (current) remember(current, date)
  }, [current, date])

  function changeItems(chosen: Item[]) {
    const itemIds = chosen.map(i => i.id)
    if (!current || !itemIds.length || sameItems(current.itemIds, itemIds)) return
    setSelection({ index, current: { occasion, itemIds, reason: opinion(chosen, occasion) } })
  }

  function show(next: number) {
    if (!outfits?.length) return
    setSelection(atIndex(outfits, next))
    setWipe(n => n + 1)
  }

  function retry() {
    setProblem('')
    setAttempt(n => n + 1)
  }

  return { current, index, wrapped, outfits, occasion, problem, wipe, changeItems, show, retry }
}
