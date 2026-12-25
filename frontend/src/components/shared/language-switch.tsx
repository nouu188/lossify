import { Radio } from "@base-ui/react/radio"
import { RadioGroup } from "@base-ui/react/radio-group"

import { LANGUAGE_NAMES, LANGUAGES, type Language } from "@/contracts/language"
import { useChooseLanguage } from "@/features/language/use-choose-language"
import { cn } from "@/lib/utils"
import { useLanguage, useTexts } from "@/texts"

/**
 * Both languages in their own words, side by side: whoever cannot read the page still finds the way out. Quiet in the
 * header of the pages before sign-in, larger on Me.
 */
export function LanguageSwitch({ quiet = false }: { quiet?: boolean }) {
  const t = useTexts()
  const language = useLanguage()
  const choose = useChooseLanguage()
  return (
    <RadioGroup
      aria-label={t.language.label}
      value={language}
      onValueChange={(value) => void choose(value as Language)}
      className={cn(
        "flex flex-wrap",
        quiet ? "min-[22rem]:gap-1" : "max-w-sm gap-1 rounded-xl bg-muted p-1"
      )}
    >
      {LANGUAGES.map((value) => (
        <Radio.Root
          key={value}
          value={value}
          lang={value}
          className={cn(
            "flex min-h-10 cursor-pointer items-center justify-center rounded-lg text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors duration-(--duration-fast) hover:text-foreground pointer-coarse:min-h-11 data-checked:text-foreground",
            quiet
              ? "px-1 underline-offset-4 min-[22rem]:px-2 data-checked:underline"
              : "flex-auto px-3 data-checked:bg-card data-checked:shadow-sm dark:data-checked:bg-foreground/15"
          )}
        >
          {LANGUAGE_NAMES[value]}
        </Radio.Root>
      ))}
    </RadioGroup>
  )
}
