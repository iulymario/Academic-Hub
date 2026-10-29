import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { getWorkspace } from '../data/workspace'
import { createWorkspaceLifetime } from '../data/workspaceLifetime'
import type { WorkspaceLifetime } from '../data/workspaceLifetime'

/** Each effect setup gets a fresh capability; StrictMode cannot revive an earlier operation. */
export function useWorkspaceLifetime() {
  const [owner] = useState(getWorkspace)
  const scope = useRef<WorkspaceLifetime | null>(null)
  useLayoutEffect(() => {
    const lifetime = createWorkspaceLifetime(owner)
    scope.current = lifetime
    return () => { lifetime.dispose(); if (scope.current === lifetime) scope.current = null }
  }, [owner])
  return useCallback(() => scope.current, [])
}
