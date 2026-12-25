import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { Group, Panel, Separator } from 'react-resizable-panels'
import { BookText, ChevronRight, FilePlus2, FolderPlus, Home, Search, Settings } from 'lucide-react'
import { cn } from '@/core/lib/cn'
import { Button } from '@/shared/ui/button'
import { EntityTile } from '@/shared/ui/entity-tile'
import { DataErrorNote } from '@/shared/ui/data-error-note'
import type { RequestDef } from '@/features/request/domain/request'
import { useTabsStore } from '@/features/tabs'
import {
  describeScope,
  mergeScopes,
  toScope,
  useActiveEnvironment,
  useEnvironmentsStore,
} from '@/features/environments'
import { RequestPanel } from '@/features/request/presentation/request-panel'
import { ResponsePanel } from '@/features/request/presentation/response-panel'
import { EndpointDocs } from '@/features/request/presentation/endpoint-docs'
import { CopyCurlButton } from '@/features/request/presentation/copy-curl-button'
import { buildTree, filterTree, folderPath } from '../application/tree'
import type { Folder } from '../domain/folder'
import { useConfirm } from '@/shared/ui/confirm-dialog'
import { useCollectionsStore } from './collections-store'
import { CollectionHome } from './collection-home'
import { SaveStatus } from './save-status'
import { useAutoSave } from './use-auto-save'
import { CollectionTree, type TreeHandlers } from './collection-tree'
import { EndpointModal } from './endpoint-modal'
import { VariableEditModal } from './variable-edit-modal'
import { FolderModal } from './folder-modal'
import { useT } from '@/app/providers/i18n-provider'

export function CollectionPage({
  workspaceId,
  collectionId,
}: {
  workspaceId: string
  collectionId: string
}) {
  const t = useT()
  const current = useCollectionsStore((state) => state.current)
  const endpoints = useCollectionsStore((state) => state.endpoints)
  const folders = useCollectionsStore((state) => state.folders)
  const loading = useCollectionsStore((state) => state.loading)
  const error = useCollectionsStore((state) => state.error)
  const openCollection = useCollectionsStore((state) => state.openCollection)
  const removeEndpoint = useCollectionsStore((state) => state.removeEndpoint)
  const removeFolder = useCollectionsStore((state) => state.removeFolder)

  const tabs = useTabsStore((state) => state.tabs)
  const activeTabId = useTabsStore((state) => state.activeTabId)
  const openTab = useTabsStore((state) => state.openTab)
  const setActiveTab = useTabsStore((state) => state.setActiveTab)
  const syncInherited = useTabsStore((state) => state.syncInherited)

  const navigate = useNavigate()
  const { ask, dialog } = useConfirm()
  const [view, setView] = useState<'home' | 'endpoint'>('home')
  const [docsOpen, setDocsOpen] = useState(false)
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [query, setQuery] = useState('')
  const searchInput = useRef<HTMLInputElement>(null)
  const [folderModal, setFolderModal] = useState<{ folder: Folder | null; parentId: string | null } | null>(null)
  const [endpointModal, setEndpointModal] = useState<{ endpoint: RequestDef | null; parentId: string | null } | null>(null)
  const [variableEdit, setVariableEdit] = useState<string | null>(null)

  const activeEnvironment = useActiveEnvironment()

  useEffect(() => {
    void openCollection(workspaceId, collectionId)
    setView('home')
    setDocsOpen(false)
  }, [workspaceId, collectionId, openCollection])

  const tree = useMemo(() => buildTree(folders, endpoints), [folders, endpoints])
  const visibleTree = useMemo(() => filterTree(tree, query), [tree, query])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        searchInput.current?.focus()
        searchInput.current?.select()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])
  const activeTab = tabs.find((tab) => tab.id === activeTabId) ?? null

  useAutoSave(workspaceId, current?.id ?? null)

  const captureVariables = useCollectionsStore((state) => state.captureVariables)
  const clearCaptures = useTabsStore((state) => state.clearCaptures)
  const pendingCaptures = activeTab?.captures ?? null

  const setEnvironmentVariables = useEnvironmentsStore((state) => state.setVariables)

  useEffect(() => {
    if (!pendingCaptures || !activeTab) return
    const tabId = activeTab.id
    const hasEnvironment = Boolean(activeEnvironment)
    const toEnvironment = hasEnvironment
      ? pendingCaptures.filter((entry) => entry.target === 'environment')
      : []
    const toCollection = pendingCaptures.filter(
      (entry) => !hasEnvironment || entry.target !== 'environment',
    )

    void Promise.all([
      toEnvironment.length > 0
        ? setEnvironmentVariables(workspaceId, toEnvironment)
        : Promise.resolve(true),
      toCollection.length > 0
        ? captureVariables(workspaceId, toCollection)
        : Promise.resolve(true),
    ]).finally(() => clearCaptures(tabId))
  }, [
    pendingCaptures,
    activeTab,
    workspaceId,
    activeEnvironment,
    captureVariables,
    setEnvironmentVariables,
    clearCaptures,
  ])

  const environmentScope = useMemo(
    () => (activeEnvironment ? toScope(activeEnvironment.variables) : {}),
    [activeEnvironment],
  )

  const inherited = useMemo(() => {
    if (!current) return null
    const collectionScope = toScope(current.variables)
    const origins = describeScope(collectionScope, environmentScope)
    return {
      baseUrl: current.baseUrl,
      headers: current.headers,
      auth: current.auth,
      variables: mergeScopes(collectionScope, environmentScope),
      variableSources: Object.fromEntries(
        Object.entries(origins).map(([key, origin]) => [key, origin.source]),
      ),
      environmentName: activeEnvironment?.name ?? null,
    }
  }, [current, environmentScope, activeEnvironment])

  useEffect(() => {
    if (current && inherited) syncInherited(current.id, inherited)
  }, [current, inherited, syncInherited])

  const openSettings = () =>
    navigate({
      to: '/workspace/$workspaceId/collection/$collectionId/settings',
      params: { workspaceId, collectionId },
    })

  const openEndpoint = (endpoint: RequestDef) => {
    const existing = tabs.find((tab) => tab.id === endpoint.id)
    if (existing) setActiveTab(existing.id)
    else openTab(endpoint, inherited)
    setView('endpoint')
  }

  const handlers: TreeHandlers = {
    activeId: activeTabId,
    expanded,
    forceOpen: query.trim() !== '',
    onToggle: (folderId) =>
      setExpanded((current) => {
        const next = new Set(current)
        if (next.has(folderId)) next.delete(folderId)
        else next.add(folderId)
        return next
      }),
    onOpenEndpoint: openEndpoint,
    onCreateFolder: (parentId) => {
      if (parentId) setExpanded((current) => new Set(current).add(parentId))
      setFolderModal({ folder: null, parentId })
    },
    onCreateEndpoint: (parentId) => {
      if (parentId) setExpanded((current) => new Set(current).add(parentId))
      setEndpointModal({ endpoint: null, parentId })
    },
    onEditFolder: (folder) => setFolderModal({ folder, parentId: folder.parentId }),
    onDeleteFolder: (folderId) =>
      ask({
        title: t('confirm.deleteFolder'),
        description: t('confirm.deleteFolderHint'),
        onConfirm: () => removeFolder(workspaceId, folderId),
      }),
    onEditEndpoint: (endpoint) => setEndpointModal({ endpoint, parentId: endpoint.folderId }),
    onDeleteEndpoint: (endpointId) =>
      ask({
        title: t('confirm.deleteEndpoint', {
          name: endpoints.find((item) => item.id === endpointId)?.name ?? '',
        }),
        onConfirm: () => removeEndpoint(workspaceId, endpointId),
      }),
  }

  if (loading && !current) {
    return (
      <div className="flex h-full items-center justify-center">
        <p className="text-xs text-muted-foreground">{t('common.loading')}</p>
      </div>
    )
  }

  if (!current) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3">
        <p className="text-sm">{t('collection.notFound')}</p>
        <DataErrorNote error={error} />
        <Link
          to="/workspace/$workspaceId"
          params={{ workspaceId }}
          className="text-xs text-primary hover:underline"
        >
          {t('collection.backToWorkspace')}
        </Link>
      </div>
    )
  }

  return (
    <Group orientation="horizontal" className="h-full">
      <Panel defaultSize="26" minSize="18" maxSize="45">
        <aside className="flex h-full flex-col bg-card">
          <div className="flex items-center gap-3 px-3 pb-2 pt-3">
            <EntityTile icon={current.icon} color={current.color} size="md" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{current.name}</p>
              <p className="truncate font-mono text-[11px] text-muted-foreground">
                {current.baseUrl || `${t('collection.baseUrl')} — ${t('collection.baseUrlUnset')}`}
              </p>
            </div>
            <Link
              to="/workspace/$workspaceId"
              params={{ workspaceId }}
              aria-label={t('collection.backToWorkspace')}
              title={t('collection.backToWorkspace')}
              className="rounded p-1 text-muted-foreground transition hover:bg-accent hover:text-foreground"
            >
              <Home className="size-3.5" />
            </Link>
            <button
              type="button"
              aria-label={t('collection.settings')}
              title={t('collection.settings')}
              onClick={() => void openSettings()}
              className="rounded p-1 text-muted-foreground transition hover:bg-accent hover:text-foreground"
            >
              <Settings className="size-4" />
            </button>
          </div>

          <div className="px-3 pb-2">
            <label className="relative block">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                ref={searchInput}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') {
                    setQuery('')
                    searchInput.current?.blur()
                  }
                }}
                placeholder={t('collection.searchRequests')}
                className="w-full rounded-md border border-border bg-card py-1.5 pl-8 pr-10 text-xs outline-none focus:ring-1 focus:ring-ring"
              />
              <kbd className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-muted-foreground">
                ⌘K
              </kbd>
            </label>
          </div>

          <div className="flex items-center gap-2 px-3 pb-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => setFolderModal({ folder: null, parentId: null })}
            >
              <FolderPlus className="size-3.5" />
              {t('collection.statFolders')}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setEndpointModal({ endpoint: null, parentId: null })}
            >
              <FilePlus2 className="size-3.5" />
              {t('collection.request')}
            </Button>
          </div>

          <div className="min-h-0 flex-1 overflow-auto p-1">
            <button
              type="button"
              onClick={() => setView('home')}
              className={cn(
                'mb-1 flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left transition',
                view === 'home' ? 'bg-accent text-foreground' : 'text-muted-foreground hover:bg-accent/50',
              )}
            >
              <BookText className="size-3.5 shrink-0" />
              <span className="truncate text-xs font-medium">{t('collection.home')}</span>
            </button>

            {tree.length === 0 ? (
              <p className="px-2 py-3 text-center text-[11px] text-muted-foreground">
                {t('endpoint.treeEmpty')}
              </p>
            ) : visibleTree.length === 0 ? (
              <p className="px-2 py-3 text-center text-[11px] text-muted-foreground">
                {t('members.noResults')}
              </p>
            ) : (
              <CollectionTree nodes={visibleTree} handlers={handlers} />
            )}
          </div>

          {error && (
            <div className="border-t border-border p-2">
              <DataErrorNote error={error} />
            </div>
          )}
        </aside>
      </Panel>

      <Separator className="w-px shrink-0 bg-border transition-colors hover:bg-primary data-[state=dragging]:bg-primary" />

      <Panel defaultSize="74">
        {view === 'home' || !activeTab ? (
          <CollectionHome
            workspaceId={workspaceId}
            collection={current}
            onOpenSettings={() => void openSettings()}
          />
        ) : (
          <div className="flex h-full flex-col">
            <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-1.5">
              <nav className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
                <button
                  type="button"
                  onClick={() => setView('home')}
                  className="truncate transition hover:text-foreground"
                >
                  {current.name}
                </button>
                {folderPath(folders, activeTab.request.folderId).map((folder) => (
                  <span key={folder.id} className="flex items-center gap-1.5">
                    <ChevronRight className="size-3 shrink-0" />
                    <span className="truncate">{folder.name}</span>
                  </span>
                ))}
                <ChevronRight className="size-3 shrink-0" />
                <span className="truncate font-semibold text-foreground">
                  {activeTab.request.name}
                </span>
              </nav>
              <div className="flex shrink-0 items-center gap-2">
                <SaveStatus tab={activeTab} />
                <button
                  type="button"
                  onClick={() => setDocsOpen((open) => !open)}
                  className={cn(
                    'flex items-center gap-1 rounded border px-2 py-1 text-[11px] transition',
                    docsOpen
                      ? 'border-primary bg-accent text-foreground'
                      : 'border-border text-muted-foreground hover:text-foreground',
                  )}
                >
                  <BookText className="size-3" />
                  {t('request.docs')}
                </button>
                <CopyCurlButton tab={activeTab} />
              </div>
            </div>

            {docsOpen ? (
              <div className="min-h-0 flex-1">
                <EndpointDocs tab={activeTab} />
              </div>
            ) : (
            <Group orientation="vertical" className="min-h-0 flex-1">
              <Panel defaultSize="45" minSize="20">
                <RequestPanel tab={activeTab} onEditVariable={setVariableEdit} />
              </Panel>

              <Separator className="h-px shrink-0 bg-border transition-colors hover:bg-primary data-[state=dragging]:bg-primary" />

              <Panel defaultSize="55" minSize="20">
                <ResponsePanel tab={activeTab} />
              </Panel>
            </Group>
            )}
          </div>
        )}
      </Panel>

      <FolderModal
        workspaceId={workspaceId}
        open={folderModal !== null}
        folder={folderModal?.folder ?? null}
        parentId={folderModal?.parentId ?? null}
        onClose={() => setFolderModal(null)}
      />
      <EndpointModal
        workspaceId={workspaceId}
        open={endpointModal !== null}
        endpoint={endpointModal?.endpoint ?? null}
        parentId={endpointModal?.parentId ?? null}
        onClose={() => setEndpointModal(null)}
        onCreated={openEndpoint}
      />

      <VariableEditModal
        workspaceId={workspaceId}
        name={variableEdit}
        onClose={() => setVariableEdit(null)}
      />
      {dialog}
    </Group>
  )
}
