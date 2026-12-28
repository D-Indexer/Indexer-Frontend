import { getPool } from './rpcPool'

/** SEP-1 stellar.toml fetch limits. */
export const TOML_MAX_BYTES = 100 * 1024
export const TOML_TIMEOUT_MS = 5_000

export type HomeDomainStatus = 'verified' | 'unverified' | 'unreachable'

export interface HomeDomainCheck {
  status: HomeDomainStatus
  /** The account's home_domain, when the account record exposed one. */
  domain: string | null
  /** The URL that was fetched, when a domain was known. */
  url: string | null
  /** Human-readable detail for the UI and proof bundle. */
  detail: string
}

const cache = new Map<string, HomeDomainCheck>()

/** Test seam: clears the per-account cache. */
export const clearHomeDomainCache = () => cache.clear()

const HOME_DOMAIN_RE = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/i

/** Extracts `home_domain` from a Horizon account record, tolerating the RPC account shape. */
export const readHomeDomain = (account: unknown): string | null => {
  const record = account as { home_domain?: unknown; homeDomain?: unknown } | null
  const raw = record?.home_domain ?? record?.homeDomain
  if (typeof raw !== 'string') return null
  const domain = raw.trim().toLowerCase()
  return HOME_DOMAIN_RE.test(domain) ? domain : null
}

/** Parses the `ACCOUNTS` array out of a stellar.toml document without a TOML dependency. */
export const parseTomlAccounts = (toml: string): string[] => {
  const accounts: string[] = []
  const lines = toml.split(/\r?\n/)
  let inAccounts = false
  for (const line of lines) {
    const trimmed = line.trim()
    if (trimmed === '' || trimmed.startsWith('#')) continue
    const keyMatch = /^([A-Za-z0-9_-]+)\s*=\s*(.*)$/.exec(trimmed)
    if (keyMatch && !inAccounts) {
      if (keyMatch[1] === 'ACCOUNTS') {
        inAccounts = true
        const inline = /^\[(.*)\]$/.exec(keyMatch[2].trim())
        if (inline) {
          for (const part of inline[1].split(',')) {
            const value = part.trim().replace(/^["']|["']$/g, '')
            if (value) accounts.push(value)
          }
          inAccounts = false
        }
      }
      continue
    }
    if (inAccounts) {
      if (trimmed.startsWith(']')) {
        inAccounts = false
        continue
      }
      const value = trimmed.replace(/,$/, '').trim().replace(/^["']|["']$/g, '')
      if (value) accounts.push(value)
    }
  }
  return accounts
}

const fetchToml = async (url: string): Promise<string> => {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TOML_TIMEOUT_MS)
  try {
    const response = await fetch(url, { signal: controller.signal })
    if (!response.ok) throw new Error(`stellar.toml returned ${response.status}`)
    const reader = response.body?.getReader()
    if (!reader) {
      const text = await response.text()
      if (text.length > TOML_MAX_BYTES) throw new Error('stellar.toml exceeds 100 KB')
      return text
    }
    const chunks: Uint8Array[] = []
    let total = 0
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      total += value.byteLength
      if (total > TOML_MAX_BYTES) {
        await reader.cancel()
        throw new Error('stellar.toml exceeds 100 KB')
      }
      chunks.push(value)
    }
    const merged = new Uint8Array(total)
    let offset = 0
    for (const chunk of chunks) {
      merged.set(chunk, offset)
      offset += chunk.byteLength
    }
    return new TextDecoder().decode(merged)
  } finally {
    clearTimeout(timer)
  }
}

/**
 * SEP-1 home domain verification for an account: read `home_domain` from the account record,
 * fetch `https://<domain>/.well-known/stellar.toml` (100 KB / 5 s caps) and check `ACCOUNTS`.
 * Results are cached per account.
 */
export const verifyHomeDomain = async (account: string): Promise<HomeDomainCheck> => {
  const cached = cache.get(account)
  if (cached) return cached

  let domain: string | null = null
  try {
    const record = await getPool().read((server) => server.getAccount(account))
    domain = readHomeDomain(record)
  } catch {
    const result: HomeDomainCheck = {
      status: 'unreachable',
      domain: null,
      url: null,
      detail: 'Could not read the account record to find a home domain.',
    }
    cache.set(account, result)
    return result
  }

  if (!domain) {
    const result: HomeDomainCheck = {
      status: 'unverified',
      domain: null,
      url: null,
      detail: 'The account does not declare a home_domain.',
    }
    cache.set(account, result)
    return result
  }

  const url = `https://${domain}/.well-known/stellar.toml`
  let result: HomeDomainCheck
  try {
    const toml = await fetchToml(url)
    const accounts = parseTomlAccounts(toml)
    result = accounts.includes(account)
      ? { status: 'verified', domain, url, detail: `ACCOUNTS in ${domain} lists this account.` }
      : { status: 'unverified', domain, url, detail: `ACCOUNTS in ${domain} does not list this account.` }
  } catch (error) {
    result = {
      status: 'unreachable',
      domain,
      url,
      detail: error instanceof Error ? error.message : 'stellar.toml could not be fetched.',
    }
  }
  cache.set(account, result)
  return result
}
