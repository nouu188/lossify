import "@testing-library/jest-dom/vitest"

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
Element.prototype.scrollIntoView ??= () => {}
