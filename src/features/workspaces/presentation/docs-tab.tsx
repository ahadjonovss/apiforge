import { useWorkspacesStore } from './workspaces-store'
import { useWorkspaceActions } from './use-workspace-actions'
import { WorkspaceDocs } from './workspace-docs'

export function DocsTab({ workspaceId }: { workspaceId: string }) {
  const current = useWorkspacesStore((state) => state.current)
  const members = useWorkspacesStore((state) => state.members)
  const actions = useWorkspaceActions(workspaceId)

  if (!current) return null

  return <WorkspaceDocs workspace={current} members={members} canEdit={actions.manages} />
}
