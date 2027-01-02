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
import {
  buildAccessIndex,
  readersFor,
  withoutSubject,
  type AccessGrant,
} from '@/features/collections/domain/access'
import type {
  AddMemberInput,
  CreateWorkspaceInput,
  TeamInput,
  WorkspaceGateway,
} from '../domain/workspace-gateway'
import { TEAM_APPEARANCE, teamIdsFromKeys, teamKey, type Team } from '../domain/team'
import type { Workspace, WorkspaceMember } from '../domain/workspace'

const WORKSPACES = 'workspaces'
const MEMBERS = 'members'
const TEAMS = 'teams'
const COLLECTIONS = 'collections'

function toWorkspace(id: string, data: DocumentData): Workspace {
  return {
    id,
    name: data.name ?? '',
    description: data.description ?? '',
    ...readAppearance(data, WORKSPACE_APPEARANCE),
    docs: data.docs ?? '',
    script: data.script ?? '',
    ownerId: data.ownerId ?? '',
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
    teamIds: teamIdsFromKeys(data.teamKeys),
    joinedAt: data.joinedAt ?? 0,
  }
}

function toTeam(id: string, data: DocumentData): Team {
  return {
    id,
    name: data.name ?? '',
    description: data.description ?? '',
    ...readAppearance(data, TEAM_APPEARANCE),
    createdAt: data.createdAt ?? 0,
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
      const member = await getDoc(doc(db, WORKSPACES, workspaceId, MEMBERS, userId))
      const data = member.exists() ? member.data() : null
      const role = data ? (data.role ?? 'member') : null
      const ref = collection(db, WORKSPACES, workspaceId, COLLECTIONS)
      const keys = ['all', `user:${userId}`, ...((data?.teamKeys as string[] | undefined) ?? [])]
      const scoped =
        role === 'owner' || role === 'admin'
          ? ref
          : query(ref, where('readers', 'array-contains-any', keys.slice(0, 30)))
      const collections = await getCountFromServer(scoped)
      return { collections: collections.data().count, role }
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

  async create({ name, description, icon, color, owner }: CreateWorkspaceInput) {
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
      await deleteAll(collection(root, TEAMS))
      await deleteAll(collection(root, 'environments'))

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
        teamIds: [],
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

  async listTeams(workspaceId) {
    try {
      const snapshot = await getDocs(collection(db, WORKSPACES, workspaceId, TEAMS))
      return snapshot.docs
        .map((entry) => toTeam(entry.id, entry.data()))
        .sort((a, b) => a.createdAt - b.createdAt)
    } catch (error) {
      throw toDataFailure(error)
    }
  },

  async createTeam(workspaceId, input: TeamInput) {
    try {
      const id = newId()
      const now = Date.now()
      await setDoc(doc(db, WORKSPACES, workspaceId, TEAMS, id), { ...input, createdAt: now })
      return { id, ...input, createdAt: now }
    } catch (error) {
      throw toDataFailure(error)
    }
  },

  async updateTeam(workspaceId, teamId, input: TeamInput) {
    try {
      await updateDoc(doc(db, WORKSPACES, workspaceId, TEAMS, teamId), { ...input })
    } catch (error) {
      throw toDataFailure(error)
    }
  },

  async removeTeam(workspaceId, teamId) {
    try {
      const key = teamKey(teamId)
      const [members, collections] = await Promise.all([
        getDocs(
          query(
            collection(db, WORKSPACES, workspaceId, MEMBERS),
            where('teamKeys', 'array-contains', key),
          ),
        ),
        getDocs(collection(db, WORKSPACES, workspaceId, COLLECTIONS)),
      ])

      const writes: ((batch: ReturnType<typeof writeBatch>) => void)[] = []
      for (const entry of members.docs) {
        writes.push((batch) => batch.update(entry.ref, { teamKeys: arrayRemove(key) }))
      }
      for (const entry of collections.docs) {
        const data = entry.data()
        const current = (data.access ?? {}) as Record<string, AccessGrant>
        if (!(key in current)) continue
        const access = withoutSubject(current, key)
        writes.push((batch) =>
          batch.update(entry.ref, {
            access,
            accessIndex: buildAccessIndex(access),
            readers: readersFor(access, data.visibility === 'restricted'),
            updatedAt: Date.now(),
          }),
        )
      }
      writes.push((batch) => batch.delete(doc(db, WORKSPACES, workspaceId, TEAMS, teamId)))

      for (let index = 0; index < writes.length; index += BATCH_SIZE) {
        const batch = writeBatch(db)
        for (const write of writes.slice(index, index + BATCH_SIZE)) write(batch)
        await batch.commit()
      }
    } catch (error) {
      throw toDataFailure(error)
    }
  },

  async setTeamMembership(workspaceId, userId, teamId, joined) {
    try {
      const key = teamKey(teamId)
      await updateDoc(doc(db, WORKSPACES, workspaceId, MEMBERS, userId), {
        teamKeys: joined ? arrayUnion(key) : arrayRemove(key),
      })
    } catch (error) {
      throw toDataFailure(error)
    }
  },
}
