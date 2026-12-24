// Interfaces between server modules, so each one can be built and tested alone.
import type { Category, Item, ItemTags, Occasion, Suggestion, Verdict } from '../shared/types.ts'

export type SpendKind = 'read' | 'style' | 'base' | 'layer' | 'iron'
export type OnSpend = (kind: SpendKind, usd: number) => void
export type AiConfig = { apiKey: string; onSpend: OnSpend }

/** A problem the person can fix. `message` is shown to them as is, so keep it plain. */
export class UserFacingError extends Error {}

/** What the stylist may know about an item. */
export type StylistItem = Pick<Item, 'id' | 'name' | 'category' | 'colours' | 'pattern' | 'formality' | 'warmth' | 'fit'>

export type SuggestInput = {
  items: StylistItem[]
  occasion: Occasion
  /** Every suggestion must contain this item. */
  mustInclude?: string
  /** Item-id sets not to repeat. */
  avoid?: string[][]
  count: number
}

export type FoundItem = {
  tags: ItemTags
  /** Already a clean shop photo. Anything else is redrawn ironed and laid flat for the closet. */
  studio: boolean
  /** Degrees to turn the photo clockwise so the item is upright. */
  turn: 0 | 90 | 180 | 270
  /** Left, top, right and bottom of the item in the photo, from 0 to 1000. */
  box: [number, number, number, number]
}

/** What the stylist sees: small pictures of the clothes by item ID and, once it is ready, of the person. */
export type Pictures = { items: Map<string, Buffer>; person?: Buffer }

/** server/ai/index.ts */
export interface Stylist {
  /** Finds the main item, or with `many` every item in a screenshot of past orders. Throws UserFacingError if there is none. */
  readItems(image: Buffer, many: boolean): Promise<FoundItem[]>
  // With pictures these ask the AI and throw if it fails. Without, they use our own rules, which are instant and free.
  /** Returns [] only if no outfit is possible. */
  suggest(input: SuggestInput, pictures?: () => Promise<Pictures>): Promise<Suggestion[]>
  /** Whether an item is worth buying. */
  judge(candidate: StylistItem, closet: StylistItem[], pictures?: () => Promise<Pictures>): Promise<Verdict>
  /** One honest sentence about clothes someone put together. */
  opinion(clothes: StylistItem[], occasion: Occasion, pictures?: () => Promise<Pictures>): Promise<string>
}

/** Opaque measurements layers.ts needs from the base step. Stored as JSON. */
export type BaseMeta = Record<string, unknown>
export type PreparedBase = { base: Buffer; reference: Buffer; defaults: { top: Buffer; bottom: Buffer; shoes: Buffer }; meta: BaseMeta }
export type PreparedLayer = { layer: Buffer; clip?: Buffer }

/** server/tryon/index.ts. All image buffers out are WebP, 1024x1536, except `reference` (PNG). */
export interface TryOn {
  /** Photo of a person -> clean standing photo. Throws UserFacingError for unusable photos. */
  prepareBase(photo: Buffer): Promise<PreparedBase>
  /** `reference` and `meta` come from prepareBase. */
  prepareLayer(input: { reference: Buffer; meta: BaseMeta; garment: Buffer; item: Pick<Item, 'name' | 'category'> }): Promise<PreparedLayer>
  /** The item without its background. Nothing if it can't be cut out well. Free. */
  cutOut(photo: Buffer, category: Category): Promise<Buffer | undefined>
  /** Redraws an item ironed and laid flat, without its background. Costs money. */
  iron(photo: Buffer, item: Pick<Item, 'name' | 'category'>): Promise<Buffer | undefined>
}
