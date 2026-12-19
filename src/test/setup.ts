// Penyiapan lingkungan jsdom untuk test komponen dan modul yang menyentuh DOM.
// Berkas test yang memakai `// @vitest-environment node` (mis. pembacaan token CSS) tidak punya window: lewati.
if (typeof window !== 'undefined') {
  if (!window.matchMedia) {
    window.matchMedia = (query: string) =>
      ({
        matches: false,
        media: query,
        onchange: null,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
        dispatchEvent: () => false,
      }) as MediaQueryList;
  }
  if (!('ResizeObserver' in window)) {
    class RO {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
    (window as unknown as { ResizeObserver: typeof RO }).ResizeObserver = RO;
  }
  window.scrollTo = (() => {}) as typeof window.scrollTo;
}
