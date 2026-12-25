import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { Button } from './button'

export interface DropdownOption {
  label: string
  hint: string
  icon: LucideIcon
  onSelect: () => void
}

export function DropdownButton({
  label,
  icon,
  options,
  size = 'sm',
}: {
  label: string
  icon?: ReactNode
  options: DropdownOption[]
  size?: 'sm' | 'md'
}) {
  const [open, setOpen] = useState(false)
  const container = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLDivElement>(null)
  const items = useRef<(HTMLButtonElement | null)[]>([])

  useEffect(() => {
    if (!open) return
    items.current[0]?.focus()
    const onClick = (event: MouseEvent) => {
      if (!container.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [open])

  const close = () => {
    setOpen(false)
    trigger.current?.querySelector('button')?.focus()
  }

  const move = (current: number, step: number) => {
    const next = (current + step + options.length) % options.length
    items.current[next]?.focus()
  }

  return (
    <div ref={container} className="relative">
      <div ref={trigger}>
        <Button
          size={size}
          type="button"
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown') {
              event.preventDefault()
              setOpen(true)
            }
          }}
        >
          {icon}
          {label}
          <ChevronDown className="size-3.5" />
        </Button>
      </div>

      {open && (
        <div
          role="menu"
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.stopPropagation()
              close()
            }
          }}
          className="absolute right-0 z-40 mt-1 w-72 overflow-hidden rounded-lg border border-border bg-popover p-1 shadow-lg"
        >
          {options.map((option, index) => (
            <button
              key={option.label}
              ref={(node) => {
                items.current[index] = node
              }}
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false)
                option.onSelect()
              }}
              onKeyDown={(event) => {
                if (event.key === 'ArrowDown') {
                  event.preventDefault()
                  move(index, 1)
                } else if (event.key === 'ArrowUp') {
                  event.preventDefault()
                  move(index, -1)
                }
              }}
              className="flex w-full items-center gap-3 rounded-md px-2.5 py-2 text-left transition hover:bg-accent focus:bg-accent focus:outline-none"
            >
              <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                <option.icon className="size-4" />
              </span>
              <span className="min-w-0">
                <span className="block text-xs font-medium">{option.label}</span>
                <span className="block truncate text-[11px] text-muted-foreground">
                  {option.hint}
                </span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
