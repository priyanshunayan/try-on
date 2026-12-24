import { useState } from 'react'
import { useLocation } from 'wouter'
import { api, ApiProblem, Button, CATEGORIES, Notice, Tray, useSwish, type Category, type Item } from '../../kit/index.ts'
import { categoryNames, setRemoval } from './outfits.ts'

export function EditItem({ item, close }: { item: Item; close: () => void }) {
  const { state, refresh } = useSwish()
  const [, navigate] = useLocation()
  const [draft, setDraft] = useState<Partial<Pick<Item, 'name' | 'category' | 'inWash'>>>({})
  const { name, category, inWash } = { ...item, ...draft }
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')

  async function save() {
    setBusy(true)
    setProblem('')
    try {
      if (confirm) {
        await api.deleteItem(item.id)
        for (const outfit of state?.outfits ?? []) {
          if (outfit.saved && outfit.itemIds.includes(item.id)) setRemoval(outfit.id, true)
        }
        navigate('/closet', { replace: true })
      } else {
        if (!Object.keys(draft).length) return close()
        await api.updateItem(item.id, { ...draft, name: draft.name?.trim() })
      }
      await refresh()
      close()
    } catch (error) {
      setProblem(error instanceof ApiProblem ? error.message : "Couldn't save your changes. Try again.")
    } finally {
      setBusy(false)
    }
  }

  return <Tray open title={confirm ? 'Remove from closet?' : 'Edit item'} onClose={close}>
    <Notice>{problem}</Notice>
    {confirm ? <>
      <p>This removes {item.name} from your closet and any saved outfits. You can’t undo this.</p>
      <Button variant="secondary" disabled={busy} onClick={() => setConfirm(false)}>Keep item</Button>
      <Button disabled={busy} onClick={save}>Remove from closet</Button>
    </> : <form className="closet-edit" onSubmit={event => { event.preventDefault(); void save() }}>
      <label>Name
        <input className="closet-field" required maxLength={120} value={name}
          onChange={event => setDraft({ ...draft, name: event.target.value })} />
      </label>
      <label>Category
        <select className="closet-field" value={category}
          onChange={event => setDraft({ ...draft, category: event.target.value as Category })}>
          {CATEGORIES.map(value => <option key={value} value={value}>{categoryNames[value]}</option>)}
        </select>
      </label>
      <label className="closet-switch">In the wash
        <input type="checkbox" role="switch" checked={inWash}
          onChange={event => setDraft({ ...draft, inWash: event.target.checked })} />
      </label>
      <Button type="submit" disabled={busy || !name.trim()}>Done</Button>
      <Button variant="plain" disabled={busy} onClick={() => { setProblem(''); setConfirm(true) }}>
        Remove from closet
      </Button>
    </form>}
  </Tray>
}
