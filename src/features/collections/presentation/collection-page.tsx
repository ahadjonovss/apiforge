import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { Group, Panel, Separator, usePanelRef } from 'react-resizable-panels'
import {
  ChevronLeft,
  ChevronRight,
  Search,
  BookOpen,
  BookText,
  Check,
  FilePlus2,
  Link2,
  FolderPlus,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Share2,
} from 'lucide-react'
import { cn } from '@/core/lib/cn'
import { Button } from '@/shared/ui/button'
import { EntityTile } from '@/shared/ui/entity-tile'
import { DataErrorNote } from '@/shared/ui/data-error-note'
import type { RequestDef } from '@/features/request/domain/request'
import { readOpenTabs, useTabsStore, writeOpenTabs } from '@/features/tabs'
import { useWorkspacesStore } from '@/features/workspaces'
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
import { EndpointResponses } from '@/features/request/presentation/endpoint-responses'
import { ancestorFolderIds, endpointLink, folderChainIds, folderLink } from '../application/endpoint-link'
import { endpointScope, folderScope, type ExportScope } from '../application/export-scope'
import { buildPostmanCollection } from '@/features/import/application/build-postman'
import { downloadJson, slugify } from '@/core/lib/download'
import { CopyCurlButton } from '@/features/request/presentation/copy-curl-button'
import {
  buildTree,
  descendantFolderIds,
  filterTree,
  folderPath,
} from '../application/tree'
import type { Folder } from '../domain/folder'
import { useConfirm } from '@/shared/ui/confirm-dialog'
import { useCollectionsStore } from './collections-store'
import { CollectionHome } from './collection-home'
import { SaveStatus } from './save-status'
import { useAutoSave } from './use-auto-save'
import { CollectionTree, type TreeHandlers } from './collection-tree'
import { useTreeDrag } from './use-tree-drag'
import { EndpointModal } from './endpoint-modal'
import { VariableEditModal } from './variable-edit-modal'
import { FolderModal } from './folder-modal'
import { collectionAppearance } from '../domain/label'
import { useT } from '@/app/providers/i18n-provider'

export function CollectionPage({
  workspaceId,
  collectionId,
  linkedEndpointId = null,
  linkedFolderId = null,
}: {
  workspaceId: string
  collectionId: string
  linkedEndpointId?: string | null
  linkedFolderId?: string | null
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
  const duplicateEndpoint = useCollectionsStore((state) => state.duplicateEndpoint)
  const reorderNode = useCollectionsStore((state) => state.reorderNode)

  const tabs = useTabsStore((state) => state.tabs)
  const activeTabId = useTabsStore((state) => state.activeTabId)
  const openTab = useTabsStore((state) => state.openTab)
  const setActiveTab = useTabsStore((state) => state.setActiveTab)
  const syncInherited = useTabsStore((state) => state.syncInherited)
  const closeTab = useTabsStore((state) => state.closeTab)

  const navigate = useNavigate()
  const { ask, dialog } = useConfirm()
  const [view, setView] = useState<'home' | 'endpoint'>('home')
  const [panel, setPanel] = useState<'none' | 'responses' | 'docs'>('none')
  const [restoredId, setRestoredId] = useState<string | null>(null)
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [query, setQuery] = useState('')
  const searchInput = useRef<HTMLInputElement>(null)
  const [folderModal, setFolderModal] = useState<{ folder: Folder | null; parentId: string | null } | null>(null)
  const [endpointModal, setEndpointModal] = useState<{ endpoint: RequestDef | null; parentId: string | null } | null>(null)
  const [variableEdit, setVariableEdit] = useState<string | null>(null)
  const [collapsed, setCollapsed] = useState(false)
  const [linkedId, setLinkedId] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [highlightId, setHighlightId] = useState<string | null>(null)
  const sidebarRef = usePanelRef()

  const drag = useTreeDrag((dragged, target, position) => {
    if (position === 'inside' && target?.kind === 'folder') {
      setExpanded((open) => new Set(open).add(target.id))
    }
    void reorderNode(workspaceId, dragged, target, position)
  })

  const activeEnvironment = useActiveEnvironment()
  const ensureWorkspace = useWorkspacesStore((state) => state.ensureWorkspace)
  const workspaceScript = useWorkspacesStore((state) =>
    state.current?.id === workspaceId ? state.current.script : '',
  )
  const workspaceName = useWorkspacesStore((state) =>
    state.current?.id === workspaceId ? state.current.name : '',
  )

  useEffect(() => {
    void openCollection(workspaceId, collectionId)
    setView('home')
    setPanel('none')
    setRestoredId(null)
  }, [workspaceId, collectionId, openCollection])

  useEffect(() => {
    void ensureWorkspace(workspaceId)
  }, [workspaceId, ensureWorkspace])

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
      script: workspaceScript,
    }
  }, [current, environmentScope, activeEnvironment, workspaceScript])

  useEffect(() => {
    if (current && inherited) syncInherited(current.id, inherited)
  }, [current, inherited, syncInherited])

  useEffect(() => {
    if (!current || current.id !== collectionId || loading) return
    if (restoredId === current.id) return
    setRestoredId(current.id)

    const saved = readOpenTabs(current.id)
    if (!saved) return

    const found = saved.ids
      .map((id) => endpoints.find((endpoint) => endpoint.id === id))
      .filter((endpoint): endpoint is RequestDef => endpoint !== undefined)
    if (found.length === 0) return

    const open = useTabsStore.getState()
    for (const endpoint of found) {
      if (!open.tabs.some((tab) => tab.id === endpoint.id)) openTab(endpoint, inherited)
    }

    const active = saved.activeId && found.some((endpoint) => endpoint.id === saved.activeId)
    if (active && saved.activeId) setActiveTab(saved.activeId)
    if (saved.onEndpoint) setView('endpoint')
  }, [
    current,
    collectionId,
    loading,
    endpoints,
    restoredId,
    inherited,
    openTab,
    setActiveTab,
  ])

  useEffect(() => {
    if (!linkedEndpointId || linkedEndpointId === linkedId) return
    if (!current || current.id !== collectionId || loading) return

    setLinkedId(linkedEndpointId)
    void navigate({
      to: '/workspace/$workspaceId/collection/$collectionId',
      params: { workspaceId, collectionId },
      search: {},
      replace: true,
    })

    const found = endpoints.find((endpoint) => endpoint.id === linkedEndpointId)
    if (!found) return

    setExpanded((open) => {
      const next = new Set(open)
      for (const id of ancestorFolderIds(folders, found)) next.add(id)
      return next
    })

    const open = useTabsStore.getState()
    if (open.tabs.some((tab) => tab.id === found.id)) setActiveTab(found.id)
    else openTab(found, inherited)
    setView('endpoint')
  }, [
    linkedEndpointId,
    linkedId,
    current,
    collectionId,
    loading,
    endpoints,
    folders,
    inherited,
    navigate,
    workspaceId,
    openTab,
    setActiveTab,
  ])

  useEffect(() => {
    if (!linkedFolderId || linkedFolderId === linkedId) return
    if (!current || current.id !== collectionId || loading) return

    setLinkedId(linkedFolderId)
    void navigate({
      to: '/workspace/$workspaceId/collection/$collectionId',
      params: { workspaceId, collectionId },
      search: {},
      replace: true,
    })

    const chain = folderChainIds(folders, linkedFolderId)
    if (chain.length === 0) return

    setExpanded((open) => {
      const next = new Set(open)
      for (const id of chain) next.add(id)
      return next
    })
    setHighlightId(linkedFolderId)
    window.setTimeout(() => setHighlightId(null), 2500)
  }, [linkedFolderId, linkedId, current, collectionId, loading, folders, navigate, workspaceId])

  const openIds = useMemo(
    () =>
      tabs
        .filter((tab) => tab.request.collectionId === (current?.id ?? null))
        .map((tab) => tab.id)
        .join(','),
    [tabs, current],
  )

  useEffect(() => {
    if (!current || restoredId !== current.id) return
    writeOpenTabs(current.id, {
      ids: openIds ? openIds.split(',') : [],
      activeId: activeTabId,
      onEndpoint: view === 'endpoint',
    })
  }, [current, restoredId, openIds, activeTabId, view])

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

  const copy = (link: string) => {
    void navigator.clipboard.writeText(link).then(() => {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    })
  }

  const copyLink = (endpointId: string) =>
    copy(endpointLink(window.location.origin, workspaceId, collectionId, endpointId))

  const exportScope = (scope: ExportScope | null) => {
    if (!current || !scope) return
    downloadJson(
      `${slugify(scope.name)}.postman_collection.json`,
      buildPostmanCollection({
        name: scope.name,
        docs: current.docs,
        baseUrl: current.baseUrl,
        headers: current.headers,
        auth: current.auth,
        variables: current.variables,
        folders: scope.folders,
        endpoints: scope.endpoints,
      }),
    )
  }

  const handlers: TreeHandlers = {
    activeId: activeTabId,
    expanded,
    forceOpen: query.trim() !== '',
    highlightId,
    drag,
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
        onConfirm: async () => {
          const inside = new Set([folderId, ...descendantFolderIds(folders, folderId)])
          const affected = endpoints
            .filter((item) => item.folderId && inside.has(item.folderId))
            .map((item) => item.id)

          if (await removeFolder(workspaceId, folderId)) {
            for (const id of affected) closeTab(id)
          }
        },
      }),
    onEditEndpoint: (endpoint) => setEndpointModal({ endpoint, parentId: endpoint.folderId }),
    onDuplicateEndpoint: (endpoint) => {
      void duplicateEndpoint(workspaceId, endpoint).then((created) => {
        if (created) openEndpoint(created)
      })
    },
    onAddExample: (endpoint) => {
      openEndpoint(endpoint)
      setPanel('responses')
    },
    onCopyLink: (endpoint) => copyLink(endpoint.id),
    onCopyFolderLink: (folder) =>
      copy(folderLink(window.location.origin, workspaceId, collectionId, folder.id)),
    onExportEndpoint: (endpoint) => exportScope(endpointScope(endpoint)),
    onExportFolder: (folder) => exportScope(folderScope(folders, endpoints, folder.id)),
    onDeleteEndpoint: (endpointId) =>
      ask({
        title: t('confirm.deleteEndpoint', {
          name: endpoints.find((item) => item.id === endpointId)?.name ?? '',
        }),
        onConfirm: async () => {
          if (await removeEndpoint(workspaceId, endpointId)) closeTab(endpointId)
        },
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
      <Panel
        panelRef={sidebarRef}
        collapsible
        collapsedSize="40px"
        defaultSize="26"
        minSize="18"
        maxSize="45"
        onResize={() => setCollapsed(sidebarRef.current?.isCollapsed() ?? false)}
      >
        <aside className={cn('flex h-full flex-col bg-card', collapsed && 'hidden')}>
          <Link
            to="/workspace/$workspaceId"
            params={{ workspaceId }}
            title={t('collection.backToWorkspace')}
            className="mx-3 mt-2.5 flex min-w-0 items-center gap-1 self-start rounded px-1 py-0.5 text-[11px] text-muted-foreground transition hover:bg-accent hover:text-foreground"
          >
            <ChevronLeft className="size-3 shrink-0" />
            <span className="truncate">{workspaceName || t('collection.backToWorkspace')}</span>
          </Link>
          <div className="flex items-center gap-3 px-3 pb-2 pt-1.5">
            <EntityTile {...collectionAppearance(current)} size="md" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{current.name}</p>
              <p className="truncate font-mono text-[11px] text-muted-foreground">
                {current.baseUrl || `${t('collection.baseUrl')} — ${t('collection.baseUrlUnset')}`}
              </p>
            </div>
            <button
              type="button"
              aria-label={t('collection.export')}
              title={t('collection.export')}
              onClick={() => exportScope({ name: current.name, folders, endpoints })}
              className="rounded p-1 text-muted-foreground transition hover:bg-accent hover:text-foreground"
            >
              <Share2 className="size-3.5" />
            </button>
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
            <Button
              size="sm"
              variant="ghost"
              className="ml-auto"
              aria-label={t('tree.collapse')}
              onClick={() => sidebarRef.current?.collapse()}
            >
              <PanelLeftClose className="size-3.5" />
            </Button>
          </div>

          <div
            className={cn(
              'min-h-0 flex-1 overflow-auto p-1',
              drag.hint && !drag.hint.target && 'ring-1 ring-inset ring-primary',
            )}
            onDragOver={(event) => {
              if (!drag.active) return
              event.preventDefault()
              drag.onOver(null, 'inside')
            }}
            onDrop={(event) => {
              event.preventDefault()
              drag.onDrop()
            }}
          >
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

          {copied && (
            <div className="flex items-center gap-1.5 border-t border-border px-3 py-2 text-[11px] text-status-success">
              <Check className="size-3" />
              {t('tree.linkCopied')}
            </div>
          )}

          {error && (
            <div className="border-t border-border p-2">
              <DataErrorNote error={error} />
            </div>
          )}
        </aside>

        {collapsed && (
          <div className="flex h-full flex-col items-center overflow-hidden bg-card py-2">
            <Button
              size="sm"
              variant="ghost"
              aria-label={t('tree.expand')}
              onClick={() => sidebarRef.current?.expand()}
            >
              <PanelLeftOpen className="size-4" />
            </Button>
          </div>
        )}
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
                  aria-label={t('tree.copyLink')}
                  title={t('tree.copyLink')}
                  onClick={() => copyLink(activeTab.id)}
                  className="flex items-center gap-1 rounded border border-border px-2 py-1 text-[11px] text-muted-foreground transition hover:text-foreground"
                >
                  {copied ? (
                    <Check className="size-3 text-status-success" />
                  ) : (
                    <Link2 className="size-3" />
                  )}
                  {t('tree.copyLink')}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setPanel((open) => (open === 'responses' ? 'none' : 'responses'))
                  }
                  className={cn(
                    'flex items-center gap-1 rounded border px-2 py-1 text-[11px] transition',
                    panel === 'responses'
                      ? 'border-primary bg-accent text-foreground'
                      : 'border-border text-muted-foreground hover:text-foreground',
                  )}
                >
                  <BookOpen className="size-3" />
                  {t('request.responses')}
                  {(activeTab.request.responseDocs?.length ?? 0) > 0 && (
                    <span className="rounded-full bg-muted px-1.5 text-[10px] leading-4 text-muted-foreground">
                      {activeTab.request.responseDocs.length}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setPanel((open) => (open === 'docs' ? 'none' : 'docs'))}
                  className={cn(
                    'flex items-center gap-1 rounded border px-2 py-1 text-[11px] transition',
                    panel === 'docs'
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

            {panel !== 'none' ? (
              <div className="min-h-0 flex-1">
                {panel === 'docs' ? (
                  <EndpointDocs tab={activeTab} />
                ) : (
                  <EndpointResponses tab={activeTab} />
                )}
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
