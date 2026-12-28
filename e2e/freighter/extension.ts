import { createHash } from 'node:crypto'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium, type BrowserContext } from '@playwright/test'

/**
 * Loads a pinned, checksum-verified Freighter extension into a persistent Chromium context.
 *
 * The pin lives in `e2e/freighter/pin.json` (version + sha256 of the Chrome Web Store CRX).
 * The CRX is downloaded once, verified against the pin, unpacked and then loaded with
 * `--load-extension`. Nothing here touches the network unless the CRX is not cached yet, and
 * the checksum is always re-verified before the extension is loaded.
 */

export interface FreighterPin {
  version: string
  /** sha256 of the CRX file, lowercase hex. */
  sha256: string
  /** Chrome Web Store extension id. */
  extensionId: string
  /** Chrome Web Store CRX download URL for the pinned version. */
  url: string
}

export const readPin = async (pinPath = new URL('./pin.json', import.meta.url)): Promise<FreighterPin> => {
  const raw = await readFile(pinPath, 'utf8')
  const pin = JSON.parse(raw) as Partial<FreighterPin>
  for (const key of ['version', 'sha256', 'extensionId', 'url'] as const) {
    if (typeof pin[key] !== 'string' || pin[key] === '') {
      throw new Error(`e2e/freighter/pin.json is missing "${key}"`)
    }
  }
  return pin as FreighterPin
}

export const sha256 = (data: Buffer): string => createHash('sha256').update(data).digest('hex')

/** Verifies the CRX bytes against the pin. Throws with both digests so a bump is a one-line fix. */
export const verifyCrx = (crx: Buffer, pin: FreighterPin): void => {
  const actual = sha256(crx)
  if (actual !== pin.sha256.toLowerCase()) {
    throw new Error(
      `Freighter CRX checksum mismatch for ${pin.version}: expected ${pin.sha256}, got ${actual}. ` +
        'Refusing to load an unverified extension.',
    )
  }
}

/** Minimal CRX3 reader: returns the zip payload that follows the CRX header. */
export const crxToZip = (crx: Buffer): Buffer => {
  if (crx.subarray(0, 4).toString('latin1') !== 'Cr24') {
    throw new Error('Not a CRX file (missing Cr24 magic)')
  }
  const version = crx.readUInt32LE(4)
  if (version === 3) {
    const headerSize = crx.readUInt32LE(8)
    return crx.subarray(12 + headerSize)
  }
  if (version === 2) {
    const keySize = crx.readUInt32LE(8)
    const sigSize = crx.readUInt32LE(12)
    return crx.subarray(16 + keySize + sigSize)
  }
  throw new Error(`Unsupported CRX version ${version}`)
}

const download = async (url: string): Promise<Buffer> => {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`Failed to download Freighter CRX (${response.status}) from ${url}`)
  return Buffer.from(await response.arrayBuffer())
}

export interface FreighterContext {
  context: BrowserContext
  extensionId: string
  /** Absolute path of the unpacked extension, for diagnostics. */
  extensionPath: string
  close: () => Promise<void>
}

/**
 * Downloads (or reuses) the pinned CRX, verifies its checksum, unpacks it and launches a
 * persistent Chromium context with the extension loaded.
 */
export const launchWithFreighter = async (
  options: { pin?: FreighterPin; userDataDir?: string; headless?: boolean } = {},
): Promise<FreighterContext> => {
  const pin = options.pin ?? (await readPin())
  const workDir = options.userDataDir ?? (await mkdtemp(join(tmpdir(), 'freighter-e2e-')))
  const crxPath = join(workDir, `freighter-${pin.version}.crx`)
  const extensionPath = join(workDir, 'extension')

  let crx: Buffer
  try {
    crx = await readFile(crxPath)
  } catch {
    crx = await download(pin.url)
    await writeFile(crxPath, crx)
  }
  verifyCrx(crx, pin)

  const { default: extract } = await import('extract-zip')
  await extract(crxToZip(crx), { dir: extensionPath })

  const context = await chromium.launchPersistentContext(join(workDir, 'profile'), {
    headless: options.headless ?? false,
    args: [
      `--disable-extensions-except=${extensionPath}`,
      `--load-extension=${extensionPath}`,
      '--no-sandbox',
    ],
  })

  return {
    context,
    extensionId: pin.extensionId,
    extensionPath,
    close: async () => {
      await context.close()
      if (!options.userDataDir) await rm(workDir, { recursive: true, force: true })
    },
  }
}
