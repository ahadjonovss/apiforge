import { create } from 'zustand'
import {
  createRequest,
  describeRawError,
  runScript,
  sendRequest,
  HttpRequestFailure,
} from '@/features/request'
import type { RequestDef, RequestError } from '@/features/request'
import type { InheritedConfig } from '@/features/request/domain/request'
import { applyCaptures } from '@/features/request/application/apply-captures'
import { applyRequestPatch } from '@/features/request/application/apply-request-patch'
import { mergeScriptOutcomes } from '@/features/request/application/run-script'
import type { Tab } from '../domain/tab'

interface TabsState {
  tabs: Tab[]
  activeTabId: string | null
  openTab: (request?: RequestDef, inherited?: InheritedConfig | null) => string
  closeTab: (tabId: string) => void
  setActiveTab: (tabId: string) => void
  patchRequest: (tabId: string, patch: Partial<RequestDef>) => void
  markSaved: (tabId: string, revision: number) => void
  setFile: (tabId: string, key: string, file: File | null) => void
  clearCaptures: (tabId: string) => void
  syncInherited: (collectionId: string, inherited: InheritedConfig) => void
  send: (tabId: string) => Promise<void>
}

function makeTab(request: RequestDef, inherited: InheritedConfig | null): Tab {
  return {
    id: request.id,
    request,
    inherited,
    response: null,
    error: null,
    isSending: false,
    dirty: false,
    revision: 0,
    captures: null,
    captureMisses: [],
    script: null,
    files: {},
  }
}

export const useTabsStore = create<TabsState>((set, get) => ({
  tabs: [],
  activeTabId: null,

  openTab: (request, inherited = null) => {
    const tab = makeTab(request ?? createRequest(), inherited)
    set((state) => ({ tabs: [...state.tabs, tab], activeTabId: tab.id }))
    return tab.id
  },

  closeTab: (tabId) =>
    set((state) => {
      const index = state.tabs.findIndex((tab) => tab.id === tabId)
      if (index === -1) return state

      const tabs = state.tabs.filter((tab) => tab.id !== tabId)
      if (state.activeTabId !== tabId) return { tabs, activeTabId: state.activeTabId }

      const neighbour = tabs[index] ?? tabs[index - 1] ?? null
      return { tabs, activeTabId: neighbour?.id ?? null }
    }),

  setActiveTab: (tabId) => set({ activeTabId: tabId }),

  patchRequest: (tabId, patch) =>
    set((state) => ({
      tabs: state.tabs.map((tab) =>
        tab.id === tabId
          ? {
              ...tab,
              request: { ...tab.request, ...patch, updatedAt: Date.now() },
              dirty: true,
              revision: tab.revision + 1,
            }
          : tab,
      ),
    })),

  markSaved: (tabId, revision) =>
    set((state) => ({
      tabs: state.tabs.map((tab) =>
        tab.id === tabId && tab.revision === revision ? { ...tab, dirty: false } : tab,
      ),
    })),

  setFile: (tabId, key, file) =>
    set((state) => ({
      tabs: state.tabs.map((tab) => {
        if (tab.id !== tabId) return tab
        const files = { ...tab.files }
        if (file) files[key] = file
        else delete files[key]
        return { ...tab, files }
      }),
    })),

  clearCaptures: (tabId) =>
    set((state) => ({
      tabs: state.tabs.map((tab) => (tab.id === tabId ? { ...tab, captures: null } : tab)),
    })),

  syncInherited: (collectionId, inherited) =>
    set((state) => ({
      tabs: state.tabs.map((tab) =>
        tab.request.collectionId === collectionId ? { ...tab, inherited } : tab,
      ),
    })),

  send: async (tabId) => {
    const tab = get().tabs.find((item) => item.id === tabId)
    if (!tab || tab.isSending) return

    const patchTab = (patch: Partial<Tab>) =>
      set((state) => ({
        tabs: state.tabs.map((item) => (item.id === tabId ? { ...item, ...patch } : item)),
      }))

    patchTab({ isSending: true, error: null })

    try {
      const baseScope = tab.inherited?.variables ?? {}
      const environmentActive = Boolean(tab.inherited?.environmentName)

      const preScript = await runScript(tab.request.preScript ?? '', tab.request, null, {
        variables: baseScope,
        environmentActive,
        inherited: tab.inherited ?? undefined,
        phase: 'prerequest',
      })

      if (preScript && (preScript.error || preScript.timedOut)) {
        const failed = [...preScript.variables]
        patchTab({
          response: null,
          isSending: false,
          captures: failed.length > 0 ? failed : null,
          captureMisses: [],
          script: preScript,
          error: {
            kind: 'invalid',
            title: 'error.title.preScript',
            message: preScript.timedOut ? 'error.msg.preScriptTimeout' : 'error.msg.preScript',
            hint: 'error.hint.preScript',
            params: { error: preScript.error ?? '' },
          },
        })
        return
      }

      const preVariables = Object.fromEntries(
        (preScript?.variables ?? []).map((item) => [item.key, item.value]),
      )
      const scope = { ...baseScope, ...preVariables }
      const outgoing = applyRequestPatch(tab.request, preScript?.request)

      const response = await sendRequest(outgoing, {
        inherited: tab.inherited ?? undefined,
        files: tab.files,
        scope,
      })

      const outcome = applyCaptures(tab.request.captures ?? [], response, environmentActive)

      const workspaceScript = await runScript(
        tab.inherited?.script ?? '',
        outgoing,
        response,
        { variables: scope, environmentActive, inherited: tab.inherited ?? undefined },
      )
      const endpointScript = await runScript(tab.request.script, outgoing, response, {
        inherited: tab.inherited ?? undefined,
        variables: {
          ...scope,
          ...Object.fromEntries(
            (workspaceScript?.variables ?? []).map((item) => [item.key, item.value]),
          ),
        },
        environmentActive,
      })
      const script = mergeScriptOutcomes(preScript, workspaceScript, endpointScript)

      const captured = [...outcome.captured, ...(script?.variables ?? [])]
      patchTab({
        response,
        isSending: false,
        captures: captured.length > 0 ? captured : null,
        captureMisses: outcome.missed,
        script,
      })
    } catch (error) {
      const detail: RequestError =
        error instanceof HttpRequestFailure
          ? error.detail
          : describeRawError(String(error), 0)
      patchTab({
        error: detail,
        response: null,
        isSending: false,
        captures: null,
        captureMisses: [],
        script: null,
      })
    }
  },
}))
