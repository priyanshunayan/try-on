import sharp from 'sharp'
import type { Category, WEARABLE } from '../../shared/types.ts'

export type Slot = (typeof WEARABLE)[number]
export type Key = keyof typeof KEY

const FACE_LOCK = 'FACE LOCK: the face, ears and hair must be a faithful copy of the first image. The only change allowed to the face is its position or overall size, with proportions unchanged. Do not add, remove, sharpen, smooth, relight, recolour or beautify anything. Same eyebrows, eyes, nose, lips, skin marks, wrinkles, facial hair and its colour, glasses, earrings, expression, head tilt and skin tone.'
const KEEP = FACE_LOCK + ' Keep the same body shape and pose. Keep the camera angle, framing, scale and position in the frame exactly the same.'
// Everyone gets the same neutral stance. It suits an outfit photo, and arms clear of the body cut out
// cleanly. The head keeps its original angle so the face can be copied as it is.
export const BASE_PROMPT = `Edit this photo into a full-body outfit photo of the same person. ${FACE_LOCK} Keep the same age, height, weight, build and body proportions. Do not slim, flatter or retouch the person. Change only the body pose: standing upright and relaxed, shoulders level, weight on both feet, feet hip-width apart, legs straight, arms hanging naturally at the sides with a small visible gap between each arm and the body, hands open and empty. Long hair falls behind the shoulders. Eye-level camera, centred, whole body from head to shoes in frame with a small margin. Plain, evenly lit light grey studio background. Remove bags, straps and anything held. Dress the person in a plain fitted mid-grey short-sleeve T-shirt, plain slim light-grey trousers and plain white sneakers. Photorealistic, natural skin.`
const WEAR = {
  top: 'Replace only the T-shirt with the top in the second image, worn untucked, with natural folds.',
  bottom: 'Replace only the trousers with the garment in the second image, at its true length, with natural folds.',
  dress: 'Replace the T-shirt and trousers with the dress in the second image, at its true length, with bare legs below.',
  shoes: 'Replace only the shoes with the shoes in the second image, worn as a pair.',
}
const KEY = { magenta: 'vivid magenta (#ff00c8)', green: 'vivid green (#00e000)' }
// The bright T-shirt is a colour key: we remove it so any top can sit under the jacket.
const jacketWear = (key: Key) => `Add the jacket, coat or cardigan in the second image, worn open. Change the T-shirt to a flat, solid, ${KEY[key]} T-shirt, clearly visible in the opening. Do not let its colour reflect onto the jacket or skin.`
export function garmentPrompt(slot: Slot, key: Key = 'magenta') {
  const wear = slot === 'jacket' ? jacketWear(key) : WEAR[slot]
  return `The first image is a photo of a person. ${wear} Use only that garment from the second image and ignore any person or other clothes in it. Match its colour, pattern, collar, buttons and pockets exactly. If it is creased or crumpled in the second image, show it freshly ironed. ${KEEP} Do not add any garment, accessory or object. Change nothing else: the other clothes, shoes, hands and background stay identical.`
}

const pose = (category: Category) => category === 'shoes' ? 'Show the pair standing side by side, seen from the front and slightly above, clean and complete.'
  : category === 'bag' || category === 'accessory' ? 'Show it upright and straight, seen from the front, complete.'
  : 'Lay it flat and straight, seen from directly above, complete and unfolded, front side up. It has just been washed and steam ironed.'

export const ironPrompt = (name: string, category: Category) => `Turn this into a clean shop photo of the same item (${JSON.stringify(name)}). ${pose(category)} Copy the design exactly: same colour, printed or knitted pattern and its scale, stripes, collar, neckline, sleeve length, buttons, pockets, seams, logos, text and signs of wear. Do not add, remove or redesign any detail. Remove everything else: other clothes, belts, hangers, hands, feet, people, furniture and shadows. Plain light grey background, even light, whole item in frame with a small margin.${category === 'shoes' || category === 'bag' || category === 'accessory' ? '' : ' The photo you were given shows the cloth badly wrinkled. The wrinkles are not a texture. In your picture the cloth is flat, even and smooth like a new item in a shop, without a single wrinkle, crinkle, ripple or line in it.'}`

export function keyStrength(key: Key, r: number, g: number, b: number) {
  const difference = key === 'green' ? g - Math.max(r, b) : Math.min(r, b) - g
  return difference / Math.max(r, g, b, 1)
}

export async function keyColour(garment: Buffer): Promise<Key> {
  const rgb = await sharp(garment).resize(200, 200, { fit: 'cover' }).removeAlpha().raw().toBuffer()
  let pinkish = 0
  for (let i = 0; i < rgb.length; i += 3) {
    if (keyStrength('magenta', rgb[i]!, rgb[i + 1]!, rgb[i + 2]!) > 0.08) pinkish++
  }
  return pinkish / (rgb.length / 3) > 0.08 ? 'green' : 'magenta'
}
