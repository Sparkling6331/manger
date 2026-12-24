import { T } from '../i18n.ts'
import type { Snapshot } from './types'

const API = 'https://www.googleapis.com/drive/v3/files'
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files'
// Only gives access to the files this app created, not to the rest of the Drive.
const SCOPE = 'https://www.googleapis.com/auth/drive.file'
const FILE_NAME = 'manger-data.json'
// Public by design: it names the app, gives access to nothing, and Google only accepts it from the declared addresses.
const CLIENT_ID = '591429044605-d1oakt9vrr408jevq56koafb3fgu3gae.apps.googleusercontent.com'
const K = { token: 'manger.token', linked: 'manger.linked', account: 'manger.account', owner: 'manger.owner' }

interface TokenResponse { access_token?: string; expires_in?: number | string; scope?: string; error?: string }
interface TokenClient { requestAccessToken(o?: { prompt?: string }): void }
declare global {
  interface Window {
    google?: { accounts: { oauth2: {
      initTokenClient(o: {
        client_id: string; scope: string; prompt?: string; login_hint?: string
        callback(r: TokenResponse): void
        error_callback?(e: { type: string }): void
      }): TokenClient
    } } }
  }
}

export class AuthError extends Error {}

export const isLinked = () => localStorage.getItem(K.linked) === '1'

interface Token { value: string; exp: number; client: string; checked?: boolean }
function storedToken(): Token | null {
  try {
    const t = JSON.parse(localStorage.getItem(K.token) ?? 'null')
    // An access given to another client ID (Scores', before 2.9) does not see this app's file.
    return t && t.exp > Date.now() && t.client === CLIENT_ID ? t : null
  } catch { return null }
}
const readToken = () => storedToken()?.value ?? null
export const hasToken = () => readToken() !== null
export const dropToken = () => localStorage.removeItem(K.token)
export function unlink() {
  const known = owner()
  if (known) localStorage.setItem(K.owner, known)
  dropToken()
  localStorage.removeItem(K.linked)
  localStorage.removeItem(K.account)
}

let script: Promise<void> | null = null
/** Load this ahead of the tap: a browser only allows the Google window right after a tap. */
export function preloadGoogle(): Promise<void> {
  script ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement('script')
    s.src = 'https://accounts.google.com/gsi/client'
    s.onload = () => resolve()
    s.onerror = () => { script = null; s.remove(); reject(new Error(T('Google est injoignable. Vérifie ta connexion.'))) }
    document.head.append(s)
  })
  return script
}

export async function signIn(): Promise<void> {
  if (!window.google) await preloadGoogle()
  await new Promise<void>((resolve, reject) => {
    window.google!.accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID,
      scope: SCOPE,
      // Spares the account list when several Google accounts are open.
      login_hint: localStorage.getItem(K.account) ?? undefined,
      callback: r => {
        if (!r.access_token) return reject(new Error(T('Google a refusé la connexion.')))
        if (r.scope && !r.scope.includes('drive.file')) return reject(new Error(T('Coche l’accès à Google Drive pour activer la synchronisation.')))
        localStorage.setItem(K.token, JSON.stringify({
          value: r.access_token,
          client: CLIENT_ID,
          exp: Date.now() + (Number(r.expires_in ?? 3600) - 60) * 1000,
        }))
        localStorage.setItem(K.linked, '1')
        resolve()
      },
      error_callback: e => reject(new Error(e.type === 'popup_failed_to_open'
        ? T('La fenêtre Google a été bloquée. Autorise les fenêtres pour ce site.')
        : T('Connexion Google interrompue.'))),
    }).requestAccessToken({ prompt: '' })
  })
}

/** The account whose data is on this device. Kept after signing out, and never sent anywhere. */
export const owner = () => localStorage.getItem(K.owner) ?? localStorage.getItem(K.account)
export function setOwner(email: string | null) {
  if (email) { localStorage.setItem(K.owner, email); localStorage.setItem(K.account, email) }
  else { localStorage.removeItem(K.owner); localStorage.removeItem(K.account) }
}

export class OtherAccount extends Error {
  email: string
  constructor(email: string) { super(T('Autre compte Google')); this.email = email }
}

/** Each new access is checked once: one person's data must never go to another person's Drive. */
export async function checkAccount(): Promise<void> {
  if (storedToken()?.checked) return
  const { user } = await (await call('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)')).json()
  const email: string | undefined = user?.emailAddress
  if (!email) throw new Error(T('Google n’a pas indiqué quel compte est connecté. Réessaie.'))
  const known = owner()
  if (known && known !== email) throw new OtherAccount(email)
  setOwner(email)
  const token = storedToken()
  if (token) localStorage.setItem(K.token, JSON.stringify({ ...token, checked: true }))
}

async function call(url: string, init: RequestInit = {}): Promise<Response> {
  const token = readToken()
  if (!token) throw new AuthError()
  const r = await fetch(url, {
    ...init,
    cache: 'no-store',
    headers: { ...init.headers, Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(20000),
  })
  if (r.status === 401) { dropToken(); throw new AuthError() }
  if (!r.ok) throw new Error(T('Google Drive a répondu {0}.', r.status))
  return r
}

/** Oldest first: every device settles on the same file even if two were created at once. */
export async function findFiles(): Promise<string[]> {
  const q = `name='${FILE_NAME}' and trashed=false and appProperties has { key='app' and value='manger' }`
  const r = await call(`${API}?q=${encodeURIComponent(q)}&orderBy=createdTime&fields=files(id)&pageSize=10`)
  return ((await r.json()).files as { id: string }[]).map(f => f.id)
}

export async function revision(id: string): Promise<string> {
  return (await (await call(`${API}/${id}?fields=headRevisionId`)).json()).headRevisionId
}

export async function download(id: string): Promise<string> {
  return (await call(`${API}/${id}?alt=media`)).text()
}

export async function create(content: Snapshot): Promise<{ id: string; rev: string }> {
  const boundary = `manger${Math.random().toString(36).slice(2)}`
  const part = (o: unknown) => `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(o)}\r\n`
  const r = await call(`${UPLOAD}?uploadType=multipart&fields=id,headRevisionId`, {
    method: 'POST',
    headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
    body: `${part({ name: FILE_NAME, mimeType: 'application/json', appProperties: { app: 'manger' } })}${part(content)}--${boundary}--`,
  })
  const j = await r.json()
  return { id: j.id, rev: j.headRevisionId }
}

export async function update(id: string, content: Snapshot): Promise<string> {
  const r = await call(`${UPLOAD}/${id}?uploadType=media&fields=headRevisionId`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(content),
  })
  return (await r.json()).headRevisionId
}
