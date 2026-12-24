// Makes fictional test people as everyday phone photos, so no real person's photo is needed.
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
const PEOPLE = {
  maya: 'a 34-year-old plus-size Black woman, UK size 22, long loose curly hair falling over the front of both shoulders, wearing a loose patterned blouse and wide-leg trousers, one hand on hip, in a living room',
  ines: 'a 27-year-old tall slim Latina woman with very long straight dark hair over her chest, wearing an oversized jumper and long skirt, arms crossed, on a city pavement',
  tom: 'a 58-year-old heavy-set white man with a large belly, short grey hair and beard, wearing a checked shirt and baggy jeans, hands in pockets, in a garden',
  kenji: 'a 41-year-old short, slightly built Japanese man with a shaved head and round glasses, wearing a puffer coat and joggers, holding a coffee cup, standing slightly turned, in a kitchen',
}
const ledger = JSON.parse(await readFile('data/spend.json'))
const made = await Promise.all(Object.entries(PEOPLE).map(async ([id, who]) => {
  const file = `data/people/${id}/person.jpg`
  if (existsSync(file)) return
  const started = Date.now()
  const res = await fetch('https://api.openai.com/v1/images/generations', {
    method: 'POST', headers: { authorization: `Bearer ${process.env.OPENAI_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({ model: 'gpt-image-2.6-flare', quality: 'low', size: '1024x1536', output_format: 'jpeg', prompt: `Ordinary, unedited phone photo of a fictional adult: ${who}. Whole body visible from head to shoes, filling most of the frame height, face clear, looking at the camera. Mixed everyday lighting, cluttered real background, natural skin texture, not a professional photo.` }),
    signal: AbortSignal.timeout(100_000),
  })
  const body = await res.json()
  if (!res.ok) throw new Error(`${id}: ${body.error?.message}`)
  await mkdir(`data/people/${id}`, { recursive: true })
  await writeFile(file, Buffer.from(body.data[0].b64_json, 'base64'))
  const u = body.usage
  return { name: `person-${id}`, usd: u.input_tokens * 5e-6 + u.output_tokens * 30e-6, seconds: (Date.now() - started) / 1000, usage: u }
}))
ledger.push(...made.filter(Boolean))
await writeFile('data/spend.json', JSON.stringify(ledger, null, 2))
console.log(`Total spent so far: $${ledger.reduce((s, e) => s + e.usd, 0).toFixed(3)}`)
