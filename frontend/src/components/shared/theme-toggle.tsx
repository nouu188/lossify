import { Radio } from "@base-ui/react/radio"
import { RadioGroup } from "@base-ui/react/radio-group"
import { Monitor, Moon, Sun } from "lucide-react"

import { useTheme } from "@/components/theme-provider"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useTexts } from "@/texts"

const THEMES = [
  { value: "light", icon: Sun },
  { value: "dark", icon: Moon },
  { value: "system", icon: Monitor },
] as const
type Theme = (typeof THEMES)[number]["value"]

/** One icon with a menu, for the pages outside the app. */
export function ThemeToggle() {
  const { theme: words } = useTexts().shared
  const { theme, setTheme } = useTheme()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="ghost" size="icon" aria-label={words.label} />}
      >
        <Sun className="dark:hidden" aria-hidden="true" />
        <Moon className="hidden dark:block" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuRadioGroup
          value={theme}
          onValueChange={(value) => setTheme(value as Theme)}
        >
          {THEMES.map(({ value, icon: Icon }) => (
            <DropdownMenuRadioItem key={value} value={value}>
              <Icon aria-hidden="true" /> {words[value]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** The three choices side by side. */
export function ThemePicker() {
  const { theme: words } = useTexts().shared
  const { theme, setTheme } = useTheme()
  return (
    <RadioGroup
      aria-label={words.label}
      value={theme}
      onValueChange={(value) => setTheme(value as Theme)}
      className="flex max-w-md flex-wrap gap-1 rounded-xl bg-muted p-1"
    >
      {THEMES.map(({ value, icon: Icon }) => (
        <Radio.Root
          key={value}
          value={value}
          className="flex min-h-10 flex-auto cursor-pointer items-center justify-center gap-2 rounded-lg px-2 text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors duration-(--duration-fast) hover:text-foreground pointer-coarse:min-h-11 data-checked:bg-card data-checked:text-foreground data-checked:shadow-sm dark:data-checked:bg-foreground/15"
        >
          <Icon className="size-4 shrink-0" aria-hidden="true" />
          {words[value]}
        </Radio.Root>
      ))}
    </RadioGroup>
  )
}
