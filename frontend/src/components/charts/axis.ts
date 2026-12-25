/** Round numbers from 0 up to at least `max`, four steps at most. Things are counted, so never less than 1 apart. */
export function ticksFor(max: number): number[] {
  const rough = Math.max(max, 1) / 4
  const power = 10 ** Math.floor(Math.log10(rough))
  const step = Math.max(
    1,
    [1, 2, 5, 10].map((n) => n * power).find((n) => n >= rough) ?? rough
  )
  const steps = Math.ceil(Math.max(max, 1) / step)
  return Array.from({ length: steps + 1 }, (_, i) => i * step)
}

/** Which of `steps` equal steps up to `max` a value falls in. 0 is its own: nobody. */
export const stepOf = (value: number, max: number, steps: number) =>
  value <= 0 || max <= 0 ? 0 : Math.min(steps, Math.ceil((value / max) * steps))
