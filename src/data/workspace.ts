/** Browser-local namespaces, never a cloud authorization boundary. Guest keys stay unchanged. */
export type Workspace = string
export const GUEST = 'guest'
let active: Workspace = GUEST
let generation = 0
const invalidations = new Set<() => void>()
export const getWorkspace = () => active
export const getWorkspaceGeneration = () => generation
export function onWorkspaceChange(invalidate: () => void) {
  invalidations.add(invalidate)
  return () => { invalidations.delete(invalidate) }
}
export function setWorkspace(owner: Workspace) {
  if (owner === active) return
  active = owner; generation++
  for (const invalidate of [...invalidations]) invalidate()
}
export const workspaceKey = (key: string, owner = getWorkspace()) => owner === GUEST ? key : `academic-hub-account:${encodeURIComponent(owner)}:${key}`
export const workspaceDatabase = (name: string, owner = getWorkspace()) => owner === GUEST ? name : `${name}:account:${encodeURIComponent(owner)}`
/** The returned adapter captures its owner: pending writes cannot follow a later account switch. */
export const workspaceEnvelopeKey = (owner: string) => workspaceKey('state-v1', owner)
function envelope(owner: string): Record<string, string> {
  const raw = window.localStorage.getItem(workspaceEnvelopeKey(owner))
  if (!raw) return {}
  const value = JSON.parse(raw)
  if (!value || value.version !== 1 || !value.values || typeof value.values !== 'object' || Array.isArray(value.values) || !Object.values(value.values).every(v => typeof v === 'string')) throw new Error('workspace.corrupt')
  return value.values
}
export function writeWorkspaceBatch(owner: string, values: Record<string, string>) {
  if (owner === GUEST) throw new Error('workspace.guestWriteForbidden')
  window.localStorage.setItem(workspaceEnvelopeKey(owner), JSON.stringify({ version: 1, values: { ...envelope(owner), ...values } }))
}
export function workspaceStorage(owner = getWorkspace()): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  return {
    getItem: key => owner === GUEST ? window.localStorage.getItem(key) : envelope(owner)[key] ?? null,
    setItem: (key, value) => { if (owner === GUEST) window.localStorage.setItem(key, value); else writeWorkspaceBatch(owner, { [key]: value }) },
    removeItem: key => { if (owner === GUEST) window.localStorage.removeItem(key); else { const values = envelope(owner); delete values[key]; window.localStorage.setItem(workspaceEnvelopeKey(owner), JSON.stringify({ version: 1, values })) } },
  }
}
