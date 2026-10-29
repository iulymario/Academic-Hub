import { getWorkspace, getWorkspaceGeneration, onWorkspaceChange } from './workspace'

/** An output capability, not a storage namespace. Once invalidated it never revives, even A → B → A. */
export function createWorkspaceLifetime(owner: string) {
  const generation = getWorkspaceGeneration(), controller = new AbortController()
  const active = () => !controller.signal.aborted && getWorkspace() === owner && getWorkspaceGeneration() === generation
  const unsubscribe = onWorkspaceChange(() => controller.abort())
  const dispose = () => { controller.abort(); unsubscribe() }
  // Remove the listener on account changes as well as normal component teardown.
  controller.signal.addEventListener('abort', unsubscribe, { once: true })
  if (getWorkspace() !== owner) controller.abort()
  return {
    owner, signal: controller.signal, active, dispose,
    check: () => { if (!active()) throw new DOMException('Workspace closed', 'AbortError') },
  }
}
export type WorkspaceLifetime = ReturnType<typeof createWorkspaceLifetime>
