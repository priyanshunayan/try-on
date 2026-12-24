import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium, type Browser, type Page } from 'playwright-core'
import sharp from 'sharp'

async function freePort() {
  const probe = createServer()
  probe.listen(0, '127.0.0.1')
  await once(probe, 'listening')
  const address = probe.address()
  assert(address && typeof address !== 'string')
  probe.close()
  await once(probe, 'close')
  return String(address.port)
}

async function journey(browser: Browser, origin: string) {
  const errors: string[] = []
  async function phone() {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
    })
    context.setDefaultTimeout(15_000)
    context.on('console', msg => {
      if (msg.type() === 'error') errors.push('console error at line ' + msg.location().lineNumber)
    })
    context.on('weberror', () => errors.push('uncaught page error'))
    return context.newPage()
  }

  const page = await phone()
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const railItem = (p: Page, name: string) => p.locator('.closet-item').filter({ hasText: name })
  const closet = (p: Page) => p.getByRole('link', { name: 'Closet', exact: true }).click()
  const heading = (name: string | RegExp) => page.getByRole('heading', { name }).waitFor()
  const buffer = await sharp({ create: { width: 160, height: 240, channels: 3, background: '#2356d6' } }).png().toBuffer()
  async function upload(label: string, count = 1) {
    const chooser = page.waitForEvent('filechooser')
    await button(label).click()
    await (await chooser).setFiles(Array.from({ length: count }, (_, i) => ({
      name: 'photo-' + i + '.png', mimeType: 'image/png', buffer,
    })))
  }

  await page.goto(origin)
  await heading(/find you something to wear/)
  await page.getByRole('link', { name: 'Style me' }).first().click()
  await upload('Choose a photo')
  await upload('Choose photos', 7)
  await page.getByText('Your photo is ready.').waitFor()
  for (const name of ['Striped T-shirt', 'Cream jeans', 'Green jacket', 'White trainers', 'Red dress', 'Brown bag', 'Black sunglasses']) {
    await page.getByText(name, { exact: true }).waitFor()
  }
  await page.getByText('Getting this ready').first().waitFor({ state: 'hidden' })
  await button('Show me an outfit').click()
  await heading(/first outfit/)
  await button('Dress').waitFor()
  await page.getByRole('img', { name: /Your outfit.*Red dress/ }).waitFor()
  const enlarge = button('Enlarge outfit')
  await enlarge.click()
  await page.getByRole('dialog', { name: 'Enlarged outfit' }).waitFor()
  await page.keyboard.press('Escape')
  assert(await enlarge.evaluate(el => document.activeElement === el))
  await button('Jacket').click()
  const opinion = page.waitForResponse(response => response.url().endsWith('/api/opinion'))
  await button('No jacket').click()
  await page.getByText('Checking the outfit…').waitFor()
  assert.ok((await opinion).ok())
  await page.getByText('Checking the outfit…').waitFor({ state: 'hidden' })
  await button('Green jacket').click()
  await button('Done').click()
  await page.getByText('Another', { exact: true }).click()
  await button('Top').click()
  await button('Switch to a dress').click()
  await button('Done').click()
  await button('Dress').waitFor()
  await button('Save outfit').click()
  await page.getByRole('button', { name: 'Save outfit', pressed: true }).waitFor()

  await closet(page)
  await page.getByRole('tab', { name: 'Saved outfits' }).click()
  await button('Green jacket and red dress').waitFor()
  await page.getByRole('tab', { name: 'Clothes' }).click()
  await railItem(page, 'Striped T-shirt').click()
  await heading('Outfits with your striped T-shirt')
  await button('Wear this today').click()
  await heading('Wear this today')
  await page.getByRole('img', { name: /Your outfit.*Striped T-shirt/ }).waitFor()
  await closet(page)
  await railItem(page, 'Brown bag').click()
  await button('Edit item').click()
  await page.getByRole('switch', { name: 'In the wash' }).check()
  await button('Done').click()
  await heading('In the wash')
  await button('Close').click()
  await railItem(page, 'Brown bag').getByText('In the wash').waitFor()

  await page.getByRole('link', { name: 'Should I buy this?' }).click()
  // Fake reads 8 and 9 duplicate the only top and bottom. The jacket goes with both outfits.
  for (const name of ['Pink shirt', 'Blue jeans']) {
    await upload('Add a photo')
    await heading("We'd skip it")
    await page.getByText(name, { exact: true }).waitFor()
    await button('Check another item').click()
  }
  await upload('Add a photo')
  await heading("We'd buy it")
  await button('Save to wishlist').click()
  await page.getByText('Saved to your wishlist.').waitFor()
  await closet(page)
  await page.getByRole('tab', { name: 'Wishlist' }).click()
  await button('Black jacket').waitFor()
  await page.getByRole('tab', { name: 'Clothes' }).click()
  await button('Open my closet on another device').click()
  await button('Make a link').click()
  const url = await page.getByLabel('Private link').inputValue()
  assert.equal(new URL(url).origin, origin)
  const second = await phone()
  await second.goto(url)
  await second.getByRole('button', { name: 'Open my closet' }).click()
  await second.waitForURL(origin + '/today')
  await closet(second)
  await railItem(second, 'Brown bag').getByText('In the wash').waitFor()
  await second.getByRole('tab', { name: 'Saved outfits' }).click()
  await second.getByRole('button', { name: /^Green jacket and red dress/ }).waitFor()
  assert.deepEqual(errors, [])
}

async function run() {
  const port = await freePort()
  const origin = 'http://127.0.0.1:' + port
  const data = mkdtempSync(join(tmpdir(), 'swish-e2e-'))
  const server = spawn(process.execPath, ['server/index.ts'], {
    env: { ...process.env, PORT: port, DATA_DIR: data, SWISH_FAKE_AI: '1', NODE_ENV: 'test',
      OPENAI_API_KEY: '', DAILY_AI_USD: '10' }, stdio: 'inherit',
  })
  const exited = once(server, 'exit')
  let browser: Browser | undefined
  try {
    const deadline = Date.now() + 15_000
    while (!(await fetch(origin, { method: 'HEAD' }).catch(() => null))?.ok) {
      if (server.exitCode !== null || Date.now() > deadline) throw new Error('Swish did not start')
      await delay(100)
    }
    browser = await chromium.launch({ channel: 'chrome' })
    await journey(browser, origin)
    console.log('Swish journey passed')
  } finally {
    try {
      await browser?.close()
    } finally {
      server.kill('SIGTERM')
      await exited
      rmSync(data, { recursive: true, force: true })
    }
  }
}

run().catch(error => {
  console.error(String(error).replaceAll(/\/open\/[^\s"'?]+/g, '/open/[private]'))
  process.exitCode = 1
})
