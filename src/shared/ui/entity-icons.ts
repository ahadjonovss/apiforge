import {
  BookOpen,
  Bell,
  CreditCard,
  Database,
  Folder,
  Globe,
  Layers,
  Monitor,
  Server,
  ShieldCheck,
  Smartphone,
  Users,
  Zap,
  type LucideIcon,
} from 'lucide-react'

export const ENTITY_ICONS: Record<string, LucideIcon> = {
  users: Users,
  server: Server,
  smartphone: Smartphone,
  monitor: Monitor,
  'credit-card': CreditCard,
  database: Database,
  bell: Bell,
  globe: Globe,
  layers: Layers,
  zap: Zap,
  'shield-check': ShieldCheck,
  'book-open': BookOpen,
  folder: Folder,
}

export const ENTITY_ICON_KEYS = Object.keys(ENTITY_ICONS)

export function entityIcon(key: string): LucideIcon {
  return ENTITY_ICONS[key] ?? Folder
}
