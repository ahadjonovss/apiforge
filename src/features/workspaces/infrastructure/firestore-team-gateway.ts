import {
  arrayRemove,
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  writeBatch,
  type DocumentData,
} from 'firebase/firestore'
import { db } from '@/core/config/firebase'
import { toDataFailure } from '@/core/domain/data-error'
import { TEAM_APPEARANCE, readAppearance } from '@/core/domain/entity-appearance'
import { newId } from '@/core/lib/id'
import type { Team, TeamRole } from '../domain/team'
import type { CreateTeamInput, TeamGateway } from '../domain/workspace-gateway'

const WORKSPACES = 'workspaces'
const TEAMS = 'teams'
const MEMBERS = 'members'

function teamKey(teamId: string) {
  return `team:${teamId}`
}

async function backfillTeamKeys(workspaceId: string, teams: Team[]) {
  const members = await getDocs(collection(db, WORKSPACES, workspaceId, MEMBERS))
  const batch = writeBatch(db)
  let pending = 0
  for (const entry of members.docs) {
    const expected = teams
      .filter((team) => entry.id in team.members)
      .map((team) => teamKey(team.id))
      .sort()
    const current = [...((entry.data().teamKeys as string[] | undefined) ?? [])].sort()
    if (expected.length === current.length && expected.every((key, i) => key === current[i])) continue
    batch.update(entry.ref, { teamKeys: expected })
    pending += 1
  }
  if (pending > 0) await batch.commit()
}

function toMembers(data: DocumentData): Record<string, TeamRole> {
  if (data.members && typeof data.members === 'object') {
    return data.members as Record<string, TeamRole>
  }
  const legacy: string[] = data.memberIds ?? []
  return Object.fromEntries(legacy.map((id) => [id, 'member' as TeamRole]))
}

function toTeam(workspaceId: string, id: string, data: DocumentData): Team {
  return {
    id,
    workspaceId,
    name: data.name ?? '',
    description: data.description ?? '',
    ...readAppearance(data, TEAM_APPEARANCE),
    members: toMembers(data),
    createdAt: data.createdAt ?? 0,
    updatedAt: data.updatedAt ?? 0,
  }
}

export const firestoreTeamGateway: TeamGateway = {
  async list(workspaceId) {
    try {
      const snapshot = await getDocs(collection(db, WORKSPACES, workspaceId, TEAMS))
      const teams = snapshot.docs
        .map((entry) => toTeam(workspaceId, entry.id, entry.data()))
        .sort((a, b) => a.createdAt - b.createdAt)
      void backfillTeamKeys(workspaceId, teams).catch(() => undefined)
      return teams
    } catch (error) {
      throw toDataFailure(error)
    }
  },

  async create({ workspaceId, name, description, icon, color }: CreateTeamInput) {
    try {
      const id = newId()
      const now = Date.now()
      const team: Team = {
        id,
        workspaceId,
        name,
        description,
        icon,
        color,
        members: {},
        createdAt: now,
        updatedAt: now,
      }

      await setDoc(doc(db, WORKSPACES, workspaceId, TEAMS, id), {
        name: team.name,
        description: team.description,
        icon,
        color,
        members: team.members,
        createdAt: now,
        updatedAt: now,
      })

      return team
    } catch (error) {
      throw toDataFailure(error)
    }
  },

  async update(workspaceId, teamId, patch) {
    try {
      await updateDoc(doc(db, WORKSPACES, workspaceId, TEAMS, teamId), {
        ...patch,
        updatedAt: Date.now(),
      })
    } catch (error) {
      throw toDataFailure(error)
    }
  },

  async remove(workspaceId, teamId) {
    try {
      const ref = doc(db, WORKSPACES, workspaceId, TEAMS, teamId)
      const snapshot = await getDoc(ref)
      const batch = writeBatch(db)
      if (snapshot.exists()) {
        for (const userId of Object.keys(toMembers(snapshot.data()))) {
          batch.update(doc(db, WORKSPACES, workspaceId, MEMBERS, userId), {
            teamKeys: arrayRemove(teamKey(teamId)),
          })
        }
      }
      batch.delete(ref)
      await batch.commit()
    } catch (error) {
      throw toDataFailure(error)
    }
  },

  async setMembers(workspaceId, teamId, members) {
    try {
      const ref = doc(db, WORKSPACES, workspaceId, TEAMS, teamId)
      const snapshot = await getDoc(ref)
      const before = snapshot.exists() ? Object.keys(toMembers(snapshot.data())) : []
      const after = Object.keys(members)
      const batch = writeBatch(db)
      batch.update(ref, { members, updatedAt: Date.now() })
      for (const userId of after.filter((id) => !before.includes(id))) {
        batch.update(doc(db, WORKSPACES, workspaceId, MEMBERS, userId), {
          teamKeys: arrayUnion(teamKey(teamId)),
        })
      }
      for (const userId of before.filter((id) => !after.includes(id))) {
        batch.update(doc(db, WORKSPACES, workspaceId, MEMBERS, userId), {
          teamKeys: arrayRemove(teamKey(teamId)),
        })
      }
      await batch.commit()
    } catch (error) {
      throw toDataFailure(error)
    }
  },
}
