import { create } from 'zustand'
import { DataFailure, type DataErrorDetail } from '@/core/domain/data-error'
import { organizationService } from '../composition'
import type { OrganizationValues } from '../application/schemas'
import type { Organization, OrgRole } from '../domain/organization'

interface OrganizationsState {
  organizations: Organization[]
  loading: boolean
  pending: boolean
  error: DataErrorDetail | null

  clearError: () => void
  loadOrganizations: (workspaceId: string) => Promise<void>
  createOrganization: (
    workspaceId: string,
    values: OrganizationValues,
    lead: string,
  ) => Promise<Organization | null>
  updateOrganization: (
    workspaceId: string,
    orgId: string,
    values: OrganizationValues,
  ) => Promise<boolean>
  setMember: (
    workspaceId: string,
    orgId: string,
    userId: string,
    role: OrgRole | null,
    collectionIds: string[],
  ) => Promise<boolean>
  removeOrganization: (
    workspaceId: string,
    orgId: string,
    collectionIds: string[],
  ) => Promise<boolean>
}

function toDetail(error: unknown): DataErrorDetail {
  return error instanceof DataFailure
    ? error.detail
    : { kind: 'unknown', message: String(error) }
}

export const useOrganizationsStore = create<OrganizationsState>((set, get) => {
  async function run(action: () => Promise<void>): Promise<boolean> {
    if (get().pending) return false
    set({ pending: true, error: null })
    try {
      await action()
      set({ pending: false })
      return true
    } catch (error) {
      set({ pending: false, error: toDetail(error) })
      return false
    }
  }

  function replace(org: Organization) {
    set((state) => ({
      organizations: state.organizations.map((item) => (item.id === org.id ? org : item)),
    }))
  }

  return {
    organizations: [],
    loading: false,
    pending: false,
    error: null,

    clearError: () => set({ error: null }),

    loadOrganizations: async (workspaceId) => {
      set({ loading: true, error: null })
      try {
        const organizations = await organizationService.list(workspaceId)
        set({ organizations, loading: false })
      } catch (error) {
        set({ loading: false, error: toDetail(error) })
      }
    },

    createOrganization: async (workspaceId, values, lead) => {
      let created: Organization | null = null
      await run(async () => {
        created = await organizationService.create(workspaceId, values, lead)
        set((state) => ({ organizations: [...state.organizations, created as Organization] }))
      })
      return created
    },

    updateOrganization: (workspaceId, orgId, values) =>
      run(async () => {
        await organizationService.update(workspaceId, orgId, values)
        const current = get().organizations.find((item) => item.id === orgId)
        if (current) {
          replace({ ...current, ...values, updatedAt: Date.now() })
        }
      }),

    setMember: (workspaceId, orgId, userId, role, collectionIds) =>
      run(async () => {
        await organizationService.setMember(workspaceId, orgId, userId, role, collectionIds)
        const current = get().organizations.find((item) => item.id === orgId)
        if (!current) return
        const members = { ...current.members }
        if (role) members[userId] = role
        else delete members[userId]
        replace({ ...current, members, updatedAt: Date.now() })
      }),

    removeOrganization: (workspaceId, orgId, collectionIds) =>
      run(async () => {
        await organizationService.remove(workspaceId, orgId, collectionIds)
        set((state) => ({
          organizations: state.organizations.filter((item) => item.id !== orgId),
        }))
      }),
  }
})
