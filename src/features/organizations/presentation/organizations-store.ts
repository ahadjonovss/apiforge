import { create } from 'zustand'
import { DataFailure, type DataErrorDetail } from '@/core/domain/data-error'
import { organizationService } from '../composition'
import type { OrganizationValues } from '../application/schemas'
import type { OrganizationUser } from '../domain/organization-gateway'
import type { Organization, OrganizationMember, OrganizationRole } from '../domain/organization'

interface OrganizationsState {
  organizations: Organization[]
  current: Organization | null
  members: OrganizationMember[]
  loading: boolean
  pending: boolean
  error: DataErrorDetail | null

  clearError: () => void
  loadOrganizations: (userId: string) => Promise<void>
  createOrganization: (
    values: OrganizationValues,
    owner: OrganizationUser,
  ) => Promise<Organization | null>
  openOrganization: (organizationId: string) => Promise<void>
  updateOrganization: (organizationId: string, values: OrganizationValues) => Promise<boolean>
  addMember: (organizationId: string, email: string, role: OrganizationRole) => Promise<boolean>
  removeMember: (organizationId: string, userId: string) => Promise<boolean>
  changeMemberRole: (
    organizationId: string,
    userId: string,
    role: OrganizationRole,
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

  async function refresh(organizationId: string) {
    const [current, members] = await Promise.all([
      organizationService.get(organizationId),
      organizationService.listMembers(organizationId),
    ])
    set({ current, members })
  }

  return {
    organizations: [],
    current: null,
    members: [],
    loading: false,
    pending: false,
    error: null,

    clearError: () => set({ error: null }),

    loadOrganizations: async (userId) => {
      set({ loading: true, error: null })
      try {
        set({ organizations: await organizationService.list(userId), loading: false })
      } catch (error) {
        set({ loading: false, error: toDetail(error) })
      }
    },

    createOrganization: async (values, owner) => {
      let created: Organization | null = null
      await run(async () => {
        created = await organizationService.create(values, owner)
        set((state) => ({ organizations: [created as Organization, ...state.organizations] }))
      })
      return created
    },

    openOrganization: async (organizationId) => {
      set({ loading: true, error: null, current: null, members: [] })
      try {
        await refresh(organizationId)
        set({ loading: false })
      } catch (error) {
        set({ loading: false, error: toDetail(error) })
      }
    },

    updateOrganization: (organizationId, values) =>
      run(async () => {
        await organizationService.update(organizationId, values)
        await refresh(organizationId)
      }),

    addMember: (organizationId, email, role) =>
      run(async () => {
        await organizationService.addMemberByEmail(organizationId, email, role)
        await refresh(organizationId)
      }),

    removeMember: (organizationId, userId) =>
      run(async () => {
        await organizationService.removeMember(organizationId, userId)
        await refresh(organizationId)
      }),

    changeMemberRole: (organizationId, userId, role) =>
      run(async () => {
        await organizationService.changeRole(organizationId, userId, role)
        set({ members: await organizationService.listMembers(organizationId) })
      }),
  }
})
