const families = {
  black: ['black', 'charcoal'],
  grey: ['grey', 'gray', 'silver', 'light grey', 'dark grey'],
  white: ['white', 'cream', 'ivory', 'off-white'],
  brown: ['brown', 'tan', 'camel', 'beige', 'sand', 'khaki', 'taupe', 'chocolate'],
  blue: ['blue', 'navy', 'denim', 'light blue', 'dark blue', 'sky blue', 'cobalt'],
  green: ['green', 'olive', 'sage', 'mint', 'teal', 'emerald', 'dark green'],
  red: ['red', 'burgundy', 'maroon', 'wine', 'rust'],
  pink: ['pink', 'blush', 'rose', 'coral', 'hot pink'],
  orange: ['orange', 'peach'],
  yellow: ['yellow', 'mustard', 'gold'],
  purple: ['purple', 'lilac', 'lavender', 'violet'],
}

export const colours = Object.values(families).flat()
const byColour = new Map(Object.entries(families).flatMap(([family, names]) =>
  names.map(name => [name, family] as const),
))
const neutrals = new Set([...families.black, ...families.grey, ...families.white, ...families.brown, 'navy', 'denim'])

export function mainColour(names: string[]) {
  const name = names[0]?.trim().toLowerCase() ?? ''
  return { name, family: byColour.get(name) ?? name, neutral: neutrals.has(name) }
}
