import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
  type DocumentData,
} from 'firebase/firestore'
import { db } from '@/core/config/firebase'
import { toDataFailure } from '@/core/domain/data-error'
import { newId } from '@/core/lib/id'
import type { OrganizationGateway } from '../domain/organization-gateway'
import type { Organization, OrganizationMember } from '../domain/organization'

const ORGANIZATIONS = 'organizations'
const MEMBERS = 'members'

function toOrganization(id: string, data: DocumentData): Organization {
  return {
    id,
    name: data.name ?? '',
    description: data.description ?? '',
    ownerId: data.ownerId ?? '',
    memberIds: data.memberIds ?? [],
    createdAt: data.createdAt ?? 0,
    updatedAt: data.updatedAt ?? 0,
  }
}

function toMember(id: string, data: DocumentData): OrganizationMember {
  return {
    id,
    userId: data.userId ?? id,
    email: data.email ?? '',
    displayName: data.displayName ?? null,
    photoUrl: data.photoUrl ?? null,
    role: data.role ?? 'member',
    joinedAt: data.joinedAt ?? 0,
  }
}

export const firestoreOrganizationGateway: OrganizationGateway = {
  async listForUser(userId) {
    try {
      const snapshot = await getDocs(
        query(collection(db, ORGANIZATIONS), where('memberIds', 'array-contains', userId)),
      )
      return snapshot.docs.map((entry) => toOrganization(entry.id, entry.data()))
    } catch (error) {
      throw toDataFailure(error)
    }
  },

  async get(organizationId) {
    try {
      const snapshot = await getDoc(doc(db, ORGANIZATIONS, organizationId))
      return snapshot.exists() ? toOrganization(snapshot.id, snapshot.data()) : null
    } catch (error) {
      throw toDataFailure(error)
    }
  },

  async create({ name, description, owner }) {
    try {
      const id = newId()
      const now = Date.now()

      await setDoc(doc(db, ORGANIZATIONS, id), {
        name,
        description,
        ownerId: owner.id,
        memberIds: [owner.id],
        createdAt: now,
        updatedAt: now,
      })

      await setDoc(doc(db, ORGANIZATIONS, id, MEMBERS, owner.id), {
        userId: owner.id,
        email: owner.email,
        displayName: owner.displayName,
        photoUrl: owner.photoUrl,
        role: 'owner',
        joinedAt: now,
      })

      return { id, name, description, ownerId: owner.id, memberIds: [owner.id], createdAt: now, updatedAt: now }
    } catch (error) {
      throw toDataFailure(error)
    }
  },

  async update(organizationId, patch) {
    try {
      await updateDoc(doc(db, ORGANIZATIONS, organizationId), { ...patch, updatedAt: Date.now() })
    } catch (error) {
      throw toDataFailure(error)
    }
  },

  async listMembers(organizationId) {
    try {
      const snapshot = await getDocs(collection(db, ORGANIZATIONS, organizationId, MEMBERS))
      return snapshot.docs
        .map((entry) => toMember(entry.id, entry.data()))
        .sort((a, b) => a.joinedAt - b.joinedAt)
    } catch (error) {
      throw toDataFailure(error)
    }
  },

  async addMember(organizationId, user, role) {
    try {
      const now = Date.now()

      await setDoc(doc(db, ORGANIZATIONS, organizationId, MEMBERS, user.id), {
        userId: user.id,
        email: user.email,
        displayName: user.displayName,
        photoUrl: user.photoUrl,
        role,
        joinedAt: now,
      })

      await updateDoc(doc(db, ORGANIZATIONS, organizationId), {
        memberIds: arrayUnion(user.id),
        updatedAt: now,
      })

      return {
        id: user.id,
        userId: user.id,
        email: user.email,
        displayName: user.displayName,
        photoUrl: user.photoUrl,
        role,
        joinedAt: now,
      }
    } catch (error) {
      throw toDataFailure(error)
    }
  },

  async removeMember(organizationId, userId) {
    try {
      await updateDoc(doc(db, ORGANIZATIONS, organizationId), {
        memberIds: arrayRemove(userId),
        updatedAt: Date.now(),
      })
      await deleteDoc(doc(db, ORGANIZATIONS, organizationId, MEMBERS, userId))
    } catch (error) {
      throw toDataFailure(error)
    }
  },

  async changeRole(organizationId, userId, role) {
    try {
      await updateDoc(doc(db, ORGANIZATIONS, organizationId, MEMBERS, userId), { role })
    } catch (error) {
      throw toDataFailure(error)
    }
  },
}
