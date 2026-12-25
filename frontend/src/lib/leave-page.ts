/** Opens another page afresh, so nothing of this one stays in memory. It is hidden at once: loading may take a while. */
export function leavePage(path: string): void {
  document.body.hidden = true
  window.location.replace(path)
}
