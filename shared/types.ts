// The contract between server and web. Change it only in its own reviewed commit.

export const CATEGORIES = ['top', 'bottom', 'dress', 'jacket', 'shoes', 'bag', 'accessory'] as const
export type Category = (typeof CATEGORIES)[number]
/** Categories that can be shown on the person's photo. Bags and accessories appear as a small picture instead. */
export const WEARABLE = ['top', 'bottom', 'dress', 'jacket', 'shoes'] as const satisfies readonly Category[]

export const OCCASIONS = ['everyday', 'work', 'evening', 'weekend'] as const
export type Occasion = (typeof OCCASIONS)[number]

/** Where an item lives. "checking" = being looked at in "Should I buy this?", never counted as owned. */
export type ItemList = 'closet' | 'wishlist' | 'checking'

export type ItemTags = {
  /** Plain name shown to people, e.g. "Striped T-shirt". */
  name: string
  category: Category
  /** Plain colour words, main colour first, e.g. ["navy", "white"]. */
  colours: string[]
  pattern: 'plain' | 'striped' | 'checked' | 'patterned'
  /** 1 = very casual, 5 = formal. */
  formality: 1 | 2 | 3 | 4 | 5
  /** 1 = hot weather, 5 = cold weather. */
  warmth: 1 | 2 | 3 | 4 | 5
  /** Missing for items read before Swish looked at the fit. */
  fit?: 'slim' | 'regular' | 'loose'
}

/** waiting -> working -> ready | failed. "none" = not started (no body photo yet, or not wearable). */
export type WorkStatus = 'none' | 'waiting' | 'working' | 'ready' | 'failed'

export type Layer = { status: WorkStatus; url?: string; clipUrl?: string }

export type Item = ItemTags & {
  id: string
  list: ItemList
  inWash: boolean
  /** The item without its background once that is ready, until then the person's own photo. */
  photoUrl: string
  /** `photoUrl` has a transparent background. */
  cutOut?: boolean
  /** Reading the photo to fill in the tags. Until "ready", tags are placeholders. */
  reading: WorkStatus
  layer: Layer
  /** Its picture is being cut out or ironed. `photoUrl` changes when that is done. */
  tidying?: boolean
  /** Plain sentence to show when reading or the layer has failed. */
  problem?: string
  createdAt: number
}

export type BodyPhoto = {
  id: string
  status: WorkStatus
  /** Plain sentence to show when status is "failed". */
  problem?: string
  /** 1024x1536. Layers stack on top of this. */
  baseUrl?: string
  /** Plain clothes used when an outfit has no top, bottom or shoes of its own. */
  defaults?: { top: string; bottom: string; shoes: string }
}

export type Outfit = {
  id: string
  itemIds: string[]
  occasion: Occasion
  /** One plain sentence. */
  reason: string
  saved: boolean
  /** "YYYY-MM-DD" when worn. */
  wornOn?: string
}

/** Not stored until saved or worn. */
export type Suggestion = Pick<Outfit, 'itemIds' | 'occasion' | 'reason'>

export type Verdict = {
  buy: boolean
  /** One sentence on what decided it. */
  reason: string
  /** Every new outfit the item makes with closet items, best first. */
  outfits: Suggestion[]
  /** Similar items already in the closet. */
  similarIds: string[]
}

/** GET /api/state. The web app polls it every 2 s while anything is waiting or working. */
export type State = {
  photo: BodyPhoto | null
  items: Item[]
  outfits: Outfit[]
  /** False when today's AI budget is used up. Existing previews keep working. */
  aiAvailable: boolean
  /** Roughly how long until every item can be tried on. 0 when nothing is on its way. */
  waitSeconds: number
}

export type ApiError = { error: string; code: 'bad_request' | 'not_found' | 'too_large' | 'limit' | 'unavailable' }
