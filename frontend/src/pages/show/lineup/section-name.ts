type Checked =
  { name: string; error?: undefined } | { name?: undefined; error: string }

/** Checks a section name with the shared rule. Loaded on save: Lineup itself needs no validation code. */
export async function checkSectionName(input: string): Promise<Checked> {
  const { sectionNameSchema } = await import("@/contracts/api")
  const parsed = sectionNameSchema.safeParse({ name: input })
  return parsed.success
    ? parsed.data
    : { error: parsed.error.issues[0].message }
}
