import "@testing-library/jest-dom/vitest"

import { sheetCode } from "@/components/shared/sheet-code"

// jsdom draws nothing: no media query matches, and scrolling is only something a test can listen for.
window.matchMedia ??= (media) =>
  ({
    media,
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }) as unknown as MediaQueryList
window.scrollBy = () => {}
window.IntersectionObserver ??= class {
  observe() {}
  disconnect() {}
} as unknown as typeof IntersectionObserver
window.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}
Element.prototype.scrollIntoView ??= () => {}

// Pages load it once they stand. By then nobody has pressed anything.
await sheetCode.get()
