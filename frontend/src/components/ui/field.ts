/**
 * How everything looks that holds one line: a text field, a date, a time, a choice from a list. One place, so that two
 * of them side by side have the same height, corner and surface. Its frame while it has the focus is as dark as the
 * text and not in the ink: in a red show it would look like the frame of a mistake.
 */
export const FIELD =
  "h-10 w-full min-w-0 rounded-lg border border-input bg-background px-3 py-1 text-base transition-colors outline-none focus-visible:border-foreground focus-visible:ring-2 focus-visible:ring-foreground disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-1 aria-invalid:ring-destructive pointer-coarse:h-11 md:pointer-fine:text-sm"
