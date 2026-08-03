export function createUniqueId(
  prefix: string,
  value: string,
  existingIds: string[]
) {
  const slug = value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
  const base = `${prefix}-${slug || "new"}`
  let candidate = base
  let suffix = 2

  while (existingIds.includes(candidate)) {
    candidate = `${base}-${suffix}`
    suffix += 1
  }

  return candidate
}
