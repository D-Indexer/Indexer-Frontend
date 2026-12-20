import { canonicalizeJson } from '@/services/ipfs/canonicalJson'
import type { PortfolioContent } from '@/types'

/** Metadata stored alongside the canonical portfolio document in a draft file. */
export interface DraftMeta {
  kind: 'indexer-portfolio-draft'
  version: 1
  saved_at: string
  folder: string
  template_id: number
}

export interface PortfolioDraftFile {
  draft_meta: DraftMeta
  content: PortfolioContent
}

export class DraftFileError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'DraftFileError'
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string')

const isStringRecord = (value: unknown): value is Record<string, string> =>
  isRecord(value) && Object.values(value).every((item) => typeof item === 'string')

/** Validates a parsed draft document against the portfolio content schema. */
export const validateDraftFile = (value: unknown): PortfolioDraftFile => {
  if (!isRecord(value)) throw new DraftFileError('The file is not a portfolio draft.')
  const meta = value.draft_meta
  const content = value.content
  if (!isRecord(meta) || meta.kind !== 'indexer-portfolio-draft' || meta.version !== 1) {
    throw new DraftFileError('The file is missing valid draft_meta for an Indexer portfolio draft.')
  }
  if (typeof meta.saved_at !== 'string' || typeof meta.folder !== 'string' || typeof meta.template_id !== 'number') {
    throw new DraftFileError('The draft_meta block is incomplete.')
  }
  if (!isRecord(content)) throw new DraftFileError('The draft has no portfolio content.')
  if (content.schema_version !== 1) throw new DraftFileError('Unsupported portfolio schema_version.')
  if (typeof content.folder !== 'string' || typeof content.template_id !== 'number') {
    throw new DraftFileError('The draft content is missing folder or template_id.')
  }
  if (typeof content.name !== 'string' || typeof content.bio !== 'string' || typeof content.headline !== 'string') {
    throw new DraftFileError('The draft content is missing name, headline or bio.')
  }
  if (!isStringArray(content.skills) || !isStringArray(content.links)) {
    throw new DraftFileError('The draft content has invalid skills or links.')
  }
  if (!isStringRecord(content.sections)) throw new DraftFileError('The draft content has invalid sections.')
  if (typeof content.updated_at !== 'string') throw new DraftFileError('The draft content is missing updated_at.')
  if (content.content_format !== undefined && content.content_format !== 'markdown') {
    throw new DraftFileError('The draft content has an unsupported content_format.')
  }
  return { draft_meta: meta as unknown as DraftMeta, content: content as unknown as PortfolioContent }
}

/** Serialises a draft as canonical JSON (JCS) so identical drafts produce identical files. */
export const serializeDraftFile = (content: PortfolioContent, savedAt: string): string => {
  const draft: PortfolioDraftFile = {
    draft_meta: {
      kind: 'indexer-portfolio-draft',
      version: 1,
      saved_at: savedAt,
      folder: content.folder,
      template_id: content.template_id,
    },
    content,
  }
  return `${canonicalizeJson(draft)}\n`
}

/** Parses and validates draft file text, throwing a DraftFileError with a clear message. */
export const parseDraftFile = (text: string): PortfolioDraftFile => {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new DraftFileError('The file is not valid JSON.')
  }
  return validateDraftFile(parsed)
}

export const draftFileName = (content: PortfolioContent): string => {
  const slug = content.name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return `${slug || 'portfolio'}-draft.json`
}

const HANDLE_DB = 'indexer-drafts'
const HANDLE_STORE = 'file-handles'

const openHandleDb = (): Promise<IDBDatabase> =>
  new Promise((resolve, reject) => {
    const request = indexedDB.open(HANDLE_DB, 1)
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(HANDLE_STORE)) {
        request.result.createObjectStore(HANDLE_STORE)
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('Could not open the draft handle store.'))
  })

const withHandleStore = async <T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
  const db = await openHandleDb()
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(HANDLE_STORE, mode)
      const request = run(tx.objectStore(HANDLE_STORE))
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error ?? new Error('Draft handle store request failed.'))
    })
  } finally {
    db.close()
  }
}

/** Persists the last saved file handle so "Save draft" can re-save without a picker. */
export const saveDraftHandle = async (key: string, handle: FileSystemFileHandle): Promise<void> => {
  if (typeof indexedDB === 'undefined') return
  await withHandleStore('readwrite', (store) => store.put(handle, key))
}

export const loadDraftHandle = async (key: string): Promise<FileSystemFileHandle | null> => {
  if (typeof indexedDB === 'undefined') return null
  try {
    const handle = await withHandleStore<FileSystemFileHandle | undefined>('readonly', (store) => store.get(key))
    return handle ?? null
  } catch {
    return null
  }
}

export const clearDraftHandle = async (key: string): Promise<void> => {
  if (typeof indexedDB === 'undefined') return
  try {
    await withHandleStore('readwrite', (store) => store.delete(key))
  } catch {
    // Clearing a stale handle is best-effort.
  }
}

export const supportsFileSystemAccess = (): boolean =>
  typeof window !== 'undefined' && typeof (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker === 'function'

/** Writes the draft through the File System Access API, falling back to a download. */
export const saveDraftToFile = async (
  content: PortfolioContent,
  handleKey: string,
): Promise<{ mode: 'picker' | 'download'; handle: FileSystemFileHandle | null }> => {
  const text = serializeDraftFile(content, new Date().toISOString())
  const name = draftFileName(content)
  if (supportsFileSystemAccess()) {
    const picker = (window as unknown as {
      showSaveFilePicker: (options: unknown) => Promise<FileSystemFileHandle>
    }).showSaveFilePicker
    const handle = await picker({
      suggestedName: name,
      types: [{ description: 'Portfolio draft', accept: { 'application/json': ['.json'] } }],
    })
    const writable = await handle.createWritable()
    await writable.write(text)
    await writable.close()
    await saveDraftHandle(handleKey, handle)
    return { mode: 'picker', handle }
  }
  const blob = new Blob([text], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = name
  anchor.click()
  URL.revokeObjectURL(url)
  return { mode: 'download', handle: null }
}

/** Re-saves to a previously stored handle when permission is still granted. */
export const resaveDraftToHandle = async (handle: FileSystemFileHandle, content: PortfolioContent): Promise<void> => {
  const text = serializeDraftFile(content, new Date().toISOString())
  const writable = await handle.createWritable()
  await writable.write(text)
  await writable.close()
}

/** Opens a draft via the File System Access API, falling back to a file input. */
export const openDraftFromFile = async (handleKey: string): Promise<{ draft: PortfolioDraftFile; handle: FileSystemFileHandle | null }> => {
  if (supportsFileSystemAccess()) {
    const picker = (window as unknown as {
      showOpenFilePicker: (options: unknown) => Promise<FileSystemFileHandle[]>
    }).showOpenFilePicker
    const [handle] = await picker({
      multiple: false,
      types: [{ description: 'Portfolio draft', accept: { 'application/json': ['.json'] } }],
    })
    if (!handle) throw new DraftFileError('No file was selected.')
    const file = await handle.getFile()
    const draft = parseDraftFile(await file.text())
    await saveDraftHandle(handleKey, handle)
    return { draft, handle }
  }
  const file = await pickDraftFileWithInput()
  if (!file) throw new DraftFileError('No file was selected.')
  return { draft: parseDraftFile(await file.text()), handle: null }
}

const pickDraftFileWithInput = (): Promise<File | null> =>
  new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'application/json,.json'
    input.onchange = () => resolve(input.files?.[0] ?? null)
    input.oncancel = () => resolve(null)
    input.click()
  })
