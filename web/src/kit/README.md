# Swish app kit

Import from `../kit/index.ts` in a screen. The entry point loads `kit.css`.

```tsx
import { api, ApiProblem, Shell, Stage, useSwish, type Item } from '../kit/index.ts'
```

## Live state

```ts
const { state, loading, problem, refresh, update } = useSwish()
```

All screens share one store. Render the initial loading or error state while `state` is null. Background reads keep the previous data visible. `problem` is a plain string or null. The store refreshes on focus and polls every two seconds while visible and work is pending.

For an upload or another direct API write, call `await refresh()` afterwards. For optimistic edits, pass a **pure, immutable** change and a request function. The store replays changes in order, rolls back a failed change, and refreshes after success. The promise returns the request result or rejects on failure. Handle the rejection in your event handler.

```ts
await update(
  s => ({ ...s, items: s.items.map(i => i.id === id ? { ...i, inWash } : i) }),
  () => api.updateItem(id, { inWash }),
)
```

## Components

```tsx
<Shell><main>{content}</main></Shell>
<Stage photo={state.photo} items={state.items} worn={outfit.itemIds} />
<FirstOutfitSweep><Stage photo={state.photo} items={state.items} worn={ids} /></FirstOutfitSweep>
<Tray open={open} title="Change your jacket" onClose={() => setOpen(false)}>{choices}</Tray>
<Button variant="secondary" onClick={another}>Show another outfit</Button>
<ItemTile item={item} selected={ids.includes(item.id)} onClick={() => choose(item)} />
<PhotoPicker multiple onPick={files => addClothes(files)} />
<Notice onRetry={refresh}>{problem}</Notice>
<EmptyState title="Add clothes to your closet"><Button onClick={add}>Add clothes</Button></EmptyState>
```

- Shell centers a column up to 480 px wide. Pass `nav={false}` for a full screen without the bottom bar.
- Pass the full items list to Stage for preloading. `worn` is an array of IDs. A null or unfinished photo gives a flat arrangement. Use `className` to adjust the panel height. FirstOutfitSweep runs once per page load and skips motion when requested.
- Tray is controlled. Close it by setting `open` to false. Button defaults to `type="button"` and supports `primary` (ink), `secondary` (mist), `blue` and `plain`.
- ItemTile accepts a `label` override. Omit `onClick` for a static tile. PhotoPicker always passes a nonempty File array. Omit `multiple` for one photo, use `label` for custom button text, and pass a secondary button as children for “Skip for now”.

## API

`api` manages the session and retries a 401 once. Uploads accept a File. Private links use browser navigation. Only submit a link in response to deliberate confirmation.

```tsx
if (error instanceof ApiProblem) setProblem(error.message)
await api.startSession() // optional, automatic on first request
const state = await api.getState()
const { url } = await api.createLink()
<a href={api.openLinkUrl(token)}>Open my closet</a>
<Button onClick={() => api.submitLink(token)}>Open my closet</Button>
const photo = await api.uploadPhoto(file)
const added = await api.addItem(file, 'checking') // defaults to 'closet'
const edited = await api.updateItem(id, { name, category, inWash, list })
await api.deleteItem(id)
const retried = await api.retryItem(id)
const { outfits } = await api.getSuggestions({ occasion: 'work', item: id, count: 3 })
const saved = await api.createOutfit({ ...suggestion, saved: true })
const worn = await api.updateOutfit(saved.id, { wornOn: date })
const verdict = await api.getVerdict(id)
const blob = await api.getFile(name) // file name only, use photoUrl directly for <img>
```

## Shared constants and types

```ts
const categories = CATEGORIES.map(value => ({ value }))
const occasions = OCCASIONS.map(value => ({ value }))
const canWear = WEARABLE.some(value => value === item.category)
const state: State = await api.getState()
const photo: BodyPhoto | null = state.photo
const items: Item[] = state.items
const category: Category = item.category
const list: ItemList = item.list
const layer: Layer = item.layer
const status: WorkStatus = item.reading
const occasion: Occasion = 'work'
const saved: Outfit[] = state.outfits.filter(outfit => outfit.saved)
const suggestions: Suggestion[] = (await api.getSuggestions({ occasion })).outfits
const verdict: Verdict = await api.getVerdict(item.id)
```
