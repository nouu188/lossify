/** Later, when the page has nothing else to do. Safari has no requestIdleCallback. */
export const whenIdle: (run: () => void) => void = (run) =>
  window.requestIdleCallback
    ? window.requestIdleCallback(run)
    : window.setTimeout(run, 2000)
