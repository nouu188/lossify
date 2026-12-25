import type { ReactNode } from "react"

import { Switch } from "@/components/ui/switch"

/** One switch in a list of settings: what it does, what that means, on or off. */
export function Setting({
  id,
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  id: string
  label: ReactNode
  hint: string
  checked: boolean
  disabled: boolean
  onChange: (next: boolean) => void
}) {
  return (
    <div className="@container">
      {/* Very large text needs the whole width, so the switch moves under it. */}
      <div className="flex items-center gap-4 py-3.5 @max-[16rem]:flex-col @max-[16rem]:items-start @max-[16rem]:gap-2">
        <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer">
          <span id={`${id}-label`} className="block font-semibold">
            {label}
          </span>
          <span
            id={`${id}-hint`}
            className="block text-sm text-pretty text-muted-foreground"
          >
            {hint}
          </span>
        </label>
        <Switch
          id={id}
          // The label holds the hint as well, for a larger place to tap. Without this it would be read twice.
          aria-labelledby={`${id}-label`}
          aria-describedby={`${id}-hint`}
          checked={checked}
          disabled={disabled}
          onCheckedChange={onChange}
        />
      </div>
    </div>
  )
}
