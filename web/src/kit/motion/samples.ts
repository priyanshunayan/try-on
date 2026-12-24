import type { BodyPhoto, Item } from '../../../../shared/types.ts'

function drawing(paths: string, viewBox = '0 0 200 300') {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}"
    fill="#101224" stroke="#101224" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round">
    ${paths}</svg>`
  return 'data:image/svg+xml,' + encodeURIComponent(svg)
}

const baseUrl = drawing(`
  <rect width="200" height="300" fill="#e6ecfd" stroke="none"/>
  <path d="M38 287Q88 283 169 286Q121 291 38 287Z" stroke="none" fill="#2356d6"/>
  <path fill="#b86b44" d="M89 40L88 56L70 64L47 103L40 158Q34 168 39 178L46 176L52 149L61 109L76 96L73 142L56 261L68 272L100 160L139 277L152 272L129 139L122 95L136 117L129 152L140 157L152 115L130 65L111 56L109 37Z"/>
  <path d="M82 46C71 41 72 26 78 23C74 10 90 7 96 11Q112 5 117 20Q125 26 116 38L106 48Z"/>
  <path fill="#bd7149" d="M88 38C80 39 80 29 87 31L92 26L96 19L113 24L114 34L118 39L114 40Q111 57 96 47"/>
  <path fill="none" d="M99 31l5-1m-3 4h1m3 9l5-1M76 24Q64 24 69 38"/>
  <circle cx="86" cy="40" r="3" fill="#fff4d9"/>
`)

const bottom = drawing(`
  <path fill="#fff4d9" d="M74 124L126 124L135 165L163 258L127 267L100 165L78 270L42 263L64 165Z"/>
  <path fill="none" d="M74 134L126 134M99 135V155L104 151L105 135M84 137Q81 148 69 150M115 137Q119 147 130 147M45 256L79 263M124 260L160 252"/>
  <path fill="#101224" opacity=".2" stroke="none" d="M100 165L78 262L68 261L94 170L82 175L100 157L120 163L105 163L126 257Z"/>
`)
const shoes = drawing(`
  <path d="M52 265L70 268Q73 275 87 279L88 286L45 285ZM135 265L153 260Q157 273 172 276L177 284L133 285Z"/>
  <path fill="none" stroke="#fff4d9" d="M47 282H86M136 281H174M71 273L75 272M155 270L159 269"/>
`)

export const photo: BodyPhoto = { id: 'sample', status: 'ready', baseUrl,
  defaults: { bottom, shoes, top: drawing('') } }

const shirts = [
  ['Striped T-shirt', '#fff4d9'],
  ['Blue T-shirt', '#2356d6'],
  ['Black T-shirt', '#101224'],
] as const

export const tops: Item[] = shirts.map(([name, fill], i) => {
  const shirt = `
    <path fill="${fill}" d="M86 54Q98 68 112 54L132 63L149 96L128 106L121 90L128 128Q102 134 70 128L77 88L67 105L45 96L65 63Z"/>
    <path stroke="${i ? '#fff4d9' : '#101224'}" stroke-width="2.5" fill="none" d="M82 57Q99 77 116 57M49 91L69 100M128 101L146 92"/>
    ${i === 0 ? '<path fill="none" stroke-width="5" d="M61 71H135M55 82H141M77 93H121M75 104H123M73 115H125M72 126H127"/>' :
    '<path fill="none" stroke="#fff4d9" d="M103 81L116 80L117 93L111 96L104 94Z"/>'}
    <path opacity=".2" stroke="none" d="M77 88L84 78L78 118L97 124L71 128ZM121 90L114 76L121 124L109 131L127 128Z"/>
  `
  return {
    name, id: String(i), category: 'top', reading: 'ready', list: 'closet', inWash: false,
    colours: [], pattern: i ? 'plain' : 'striped', warmth: 1, formality: 1, createdAt: 0,
    photoUrl: drawing(shirt, '41 37 112 112'), layer: { status: 'ready', url: drawing(shirt) },
  }
})
