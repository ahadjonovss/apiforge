import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  type DocumentData,
} from 'firebase/firestore'
import { db } from '@/core/config/firebase'
import { toDataFailure } from '@/core/domain/data-error'
import { ORGANIZATION_APPEARANCE, readAppearance } from '@/core/domain/entity-appearance'
import { newId } from '@/core/lib/id'
import { stripUndefined } from '@/core/lib/plain'
import type { Organization, OrgRole } from '../domain/organization'
import type { OrganizationGateway } from '../domain/organization-gateway'

const WORKSPACES = 'workspaces'
const ORGANIZATIONS = 'organizations'

function toMembers(data: DocumentData): Record<string, OrgRole> {
  const raw = data.members
  if (!raw || typeof raw !== 'object') return {}
  const members: Record<string, OrgRole> = {}
  for (const [userId, role] of Object.entries(raw as Record<string, unknown>)) {
    members[userId] = role === 'lead' ? 'lead' : 'member'
  }
  return members
}

function toOrganization(workspaceId: string, id: string, data: DocumentData): Organization {
  return {
    id,
    workspaceId,
    name: data.name ?? '',
    description: data.description ?? '',
    ...readAppearance(data, ORGANIZATION_APPEARANCE),
    members: toMembers(data),
    createdAt: data.createdAt ?? 0,
    updatedAt: data.updatedAt ?? 0,
  }
}

export const firestoreOrganizationGateway: OrganizationGateway = {
  async list(workspaceId) {
    try {
      const snapshot = await getDocs(collection(db, WORKSPACES, workspaceId, ORGANIZATIONS))
      return snapshot.docs
        .map((entry) => toOrganization(workspaceId, entry.id, entry.data()))
        .sort((a, b) => a.createdAt - b.createdAt)
    } catch (error) {
      throw toDataFailure(error)
    }
  },

  async get(workspaceId, orgId) {
    try {
      const snapshot = await getDoc(doc(db, WORKSPACES, workspaceId, ORGANIZATIONS, orgId))
      return snapshot.exists()
        ? toOrganization(workspaceId, snapshot.id, snapshot.data())
        : null
    } catch (error) {
      throw toDataFailure(error)
    }
  },

  async create({ workspaceId, name, description, icon, color, lead }) {
    try {
      const id = newId()
      const now = Date.now()
      const members: Record<string, OrgRole> = lead ? { [lead]: 'lead' } : {}
      const created: Organization = {
        id,
        workspaceId,
        name,
        description,
        icon,
        color,
        members,
        createdAt: now,
        updatedAt: now,
      }

      await setDoc(
        doc(db, WORKSPACES, workspaceId, ORGANIZATIONS, id),
        stripUndefined({
          name,
          description,
          icon,
          color,
          members,
          createdAt: now,
          updatedAt: now,
        }),
      )

      return created
    } catch (error) {
      throw toDataFailure(error)
    }
  },

  async update(workspaceId, orgId, patch) {
    try {
      await updateDoc(
        doc(db, WORKSPACES, workspaceId, ORGANIZATIONS, orgId),
        stripUndefined({ ...patch, updatedAt: Date.now() }),
      )
    } catch (error) {
      throw toDataFailure(error)
    }
  },

  async setMember(workspaceId, orgId, userId, role) {
    try {
      await updateDoc(doc(db, WORKSPACES, workspaceId, ORGANIZATIONS, orgId), {
        [`members.${userId}`]: role ?? deleteField(),
        updatedAt: Date.now(),
      })
    } catch (error) {
      throw toDataFailure(error)
    }
  },

  async remove(workspaceId, orgId) {
    try {
      await deleteDoc(doc(db, WORKSPACES, workspaceId, ORGANIZATIONS, orgId))
    } catch (error) {
      throw toDataFailure(error)
    }
  },
}
