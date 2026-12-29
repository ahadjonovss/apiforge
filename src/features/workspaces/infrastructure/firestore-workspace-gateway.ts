import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type CollectionReference,
  type DocumentData,
} from 'firebase/firestore'
import { db } from '@/core/config/firebase'
import { toDataFailure } from '@/core/domain/data-error'
import { WORKSPACE_APPEARANCE, readAppearance } from '@/core/domain/entity-appearance'
import { newId } from '@/core/lib/id'
import type {
  AddMemberInput,
  CreateWorkspaceInput,
  WorkspaceGateway,
} from '../domain/workspace-gateway'
import type { Workspace, WorkspaceMember } from '../domain/workspace'

const WORKSPACES = 'workspaces'
const MEMBERS = 'members'

function toWorkspace(id: string, data: DocumentData): Workspace {
  return {
    id,
    name: data.name ?? '',
    description: data.description ?? '',
    ...readAppearance(data, WORKSPACE_APPEARANCE),
    docs: data.docs ?? '',
    script: data.script ?? '',
    ownerId: data.ownerId ?? '',
    organizationId: data.organizationId ?? null,
    memberIds: data.memberIds ?? [],
    createdAt: data.createdAt ?? 0,
    updatedAt: data.updatedAt ?? 0,
  }
}

function toMember(id: string, data: DocumentData): WorkspaceMember {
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

const BATCH_SIZE = 400

async function deleteAll(ref: CollectionReference): Promise<void> {
  const snapshot = await getDocs(ref)
  for (let index = 0; index < snapshot.docs.length; index += BATCH_SIZE) {
    const batch = writeBatch(db)
    for (const entry of snapshot.docs.slice(index, index + BATCH_SIZE)) batch.delete(entry.ref)
    await batch.commit()
  }
}

export const firestoreWorkspaceGateway: WorkspaceGateway = {
  async stats(workspaceId, userId) {
    try {
      const [collections, member] = await Promise.all([
        getCountFromServer(collection(db, WORKSPACES, workspaceId, 'collections')),
        getDoc(doc(db, WORKSPACES, workspaceId, MEMBERS, userId)),
      ])
      return {
        collections: collections.data().count,
        role: member.exists() ? (member.data().role ?? 'member') : null,
      }
    } catch (error) {
      throw toDataFailure(error)
    }
  },

  async listForUser(userId) {
    try {
      const snapshot = await getDocs(
        query(
          collection(db, WORKSPACES),
          where('memberIds', 'array-contains', userId),
          orderBy('createdAt', 'desc'),
        ),
      )
      return snapshot.docs.map((entry) => toWorkspace(entry.id, entry.data()))
    } catch (error) {
      throw toDataFailure(error)
    }
  },

  async get(workspaceId) {
    try {
      const snapshot = await getDoc(doc(db, WORKSPACES, workspaceId))
      return snapshot.exists() ? toWorkspace(snapshot.id, snapshot.data()) : null
    } catch (error) {
      throw toDataFailure(error)
    }
  },

  async create({ name, description, icon, color, owner, organizationId }: CreateWorkspaceInput) {
    try {
      const id = newId()
      const now = Date.now()
      const workspace: Workspace = {
        id,
        name,
        description,
        icon,
        color,
        docs: '',
        script: '',
        ownerId: owner.id,
        organizationId: organizationId ?? null,
        memberIds: [owner.id],
        createdAt: now,
        updatedAt: now,
      }

      await setDoc(doc(db, WORKSPACES, id), {
        name: workspace.name,
        description: workspace.description,
        icon,
        color,
        docs: workspace.docs,
        script: workspace.script,
        ownerId: workspace.ownerId,
        ...(organizationId ? { organizationId } : {}),
        memberIds: workspace.memberIds,
        createdAt: now,
        updatedAt: now,
      })

      await setDoc(doc(db, WORKSPACES, id, MEMBERS, owner.id), {
        userId: owner.id,
        email: owner.email,
        displayName: owner.displayName,
        photoUrl: owner.photoUrl,
        role: 'owner',
        joinedAt: now,
      })

      return workspace
    } catch (error) {
      throw toDataFailure(error)
    }
  },

  async update(workspaceId, patch) {
    try {
      await updateDoc(doc(db, WORKSPACES, workspaceId), {
        ...patch,
        updatedAt: Date.now(),
      })
    } catch (error) {
      throw toDataFailure(error)
    }
  },

  async remove(workspaceId) {
    try {
      const root = doc(db, WORKSPACES, workspaceId)
      const collections = await getDocs(collection(root, 'collections'))

      await deleteAll(collection(root, MEMBERS))
      await deleteAll(collection(root, 'environments'))
      await deleteAll(collection(root, 'teams'))

      for (const entry of collections.docs) {
        await deleteAll(collection(entry.ref, 'endpoints'))
        await deleteAll(collection(entry.ref, 'folders'))
      }

      await deleteAll(collection(root, 'collections'))
      await deleteDoc(root)
    } catch (error) {
      throw toDataFailure(error)
    }
  },

  async attachToOrganization(workspaceId, organizationId) {
    try {
      await updateDoc(doc(db, WORKSPACES, workspaceId), {
        organizationId,
        updatedAt: Date.now(),
      })
    } catch (error) {
      throw toDataFailure(error)
    }
  },

  async saveDocs(workspaceId, docs) {
    try {
      await updateDoc(doc(db, WORKSPACES, workspaceId), { docs, updatedAt: Date.now() })
    } catch (error) {
      throw toDataFailure(error)
    }
  },

  async saveScript(workspaceId, script) {
    try {
      await updateDoc(doc(db, WORKSPACES, workspaceId), { script, updatedAt: Date.now() })
    } catch (error) {
      throw toDataFailure(error)
    }
  },

  async listMembers(workspaceId) {
    try {
      const snapshot = await getDocs(collection(db, WORKSPACES, workspaceId, MEMBERS))
      return snapshot.docs
        .map((entry) => toMember(entry.id, entry.data()))
        .sort((a, b) => a.joinedAt - b.joinedAt)
    } catch (error) {
      throw toDataFailure(error)
    }
  },

  async addMember({ workspaceId, user, role }: AddMemberInput) {
    try {
      const now = Date.now()
      const member: WorkspaceMember = {
        id: user.id,
        userId: user.id,
        email: user.email,
        displayName: user.displayName,
        photoUrl: user.photoUrl,
        role,
        joinedAt: now,
      }

      await setDoc(doc(db, WORKSPACES, workspaceId, MEMBERS, user.id), {
        userId: member.userId,
        email: member.email,
        displayName: member.displayName,
        photoUrl: member.photoUrl,
        role: member.role,
        joinedAt: now,
      })

      await updateDoc(doc(db, WORKSPACES, workspaceId), {
        memberIds: arrayUnion(user.id),
        updatedAt: now,
      })

      return member
    } catch (error) {
      throw toDataFailure(error)
    }
  },

  async changeRole(workspaceId, userId, role) {
    try {
      await updateDoc(doc(db, WORKSPACES, workspaceId, MEMBERS, userId), { role })
    } catch (error) {
      throw toDataFailure(error)
    }
  },

  async removeMember(workspaceId, userId) {
    try {
      await deleteDoc(doc(db, WORKSPACES, workspaceId, MEMBERS, userId))
      await updateDoc(doc(db, WORKSPACES, workspaceId), {
        memberIds: arrayRemove(userId),
        updatedAt: Date.now(),
      })
    } catch (error) {
      throw toDataFailure(error)
    }
  },
}
