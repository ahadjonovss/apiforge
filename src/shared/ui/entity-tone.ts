import { isEntityColor, type EntityColor } from '@/core/domain/entity-appearance'

export interface EntityTone {
  soft: string
  solid: string
  header: string
  text: string
  ring: string
}

export const ENTITY_TONES: Record<EntityColor, EntityTone> = {
  orange: {
    soft: 'bg-entity-orange/12 text-entity-orange',
    solid: 'bg-entity-orange',
    header: 'bg-entity-orange/10',
    text: 'text-entity-orange',
    ring: 'ring-entity-orange',
  },
  blue: {
    soft: 'bg-entity-blue/12 text-entity-blue',
    solid: 'bg-entity-blue',
    header: 'bg-entity-blue/10',
    text: 'text-entity-blue',
    ring: 'ring-entity-blue',
  },
  violet: {
    soft: 'bg-entity-violet/12 text-entity-violet',
    solid: 'bg-entity-violet',
    header: 'bg-entity-violet/10',
    text: 'text-entity-violet',
    ring: 'ring-entity-violet',
  },
  emerald: {
    soft: 'bg-entity-emerald/12 text-entity-emerald',
    solid: 'bg-entity-emerald',
    header: 'bg-entity-emerald/10',
    text: 'text-entity-emerald',
    ring: 'ring-entity-emerald',
  },
  rose: {
    soft: 'bg-entity-rose/12 text-entity-rose',
    solid: 'bg-entity-rose',
    header: 'bg-entity-rose/10',
    text: 'text-entity-rose',
    ring: 'ring-entity-rose',
  },
  amber: {
    soft: 'bg-entity-amber/12 text-entity-amber',
    solid: 'bg-entity-amber',
    header: 'bg-entity-amber/10',
    text: 'text-entity-amber',
    ring: 'ring-entity-amber',
  },
  cyan: {
    soft: 'bg-entity-cyan/12 text-entity-cyan',
    solid: 'bg-entity-cyan',
    header: 'bg-entity-cyan/10',
    text: 'text-entity-cyan',
    ring: 'ring-entity-cyan',
  },
  slate: {
    soft: 'bg-entity-slate/12 text-entity-slate',
    solid: 'bg-entity-slate',
    header: 'bg-entity-slate/10',
    text: 'text-entity-slate',
    ring: 'ring-entity-slate',
  },
}

export function entityTone(color: string): EntityTone {
  return ENTITY_TONES[isEntityColor(color) ? color : 'slate']
}
