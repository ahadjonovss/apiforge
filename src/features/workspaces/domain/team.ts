import type { EntityColor } from '@/core/domain/entity-appearance'
export interface Team {
  id: string
  workspaceId: string
  name: string
  description: string
  icon: string
  color: EntityColor
  memberIds: string[]
  createdAt: number
  updatedAt: number
}
