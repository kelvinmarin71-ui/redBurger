const paths = {
  pin: '<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.7"/>',
  phone: '<path d="M5 3h4l1.5 5L8 10.5a16 16 0 0 0 5.5 5.5l2.5-2.5 5 1.5v4a2 2 0 0 1-2.2 2A18 18 0 0 1 3 5.2 2 2 0 0 1 5 3Z"/>',
  instagram: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4.2"/><circle cx="17.5" cy="6.5" r="1.2" stroke="none" fill="currentColor"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 5v2"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  bag: '<path d="M4 7h16l1 14H3zM8 10V6a4 4 0 0 1 8 0v4"/>',
  note: '<path d="M12 4H4v17h16v-8M9 15l1-4L19 2l3 3-9 9z"/>',
  trash: '<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15m-9 4v7m4-7v7"/>',
  cart: '<path d="M2 3h3l3 13h12l2-10H6M10 21a1 1 0 1 1-2 0 1 1 0 0 1 2 0Zm10 0a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z"/>',
  arrow: '<path d="M3 12h18m-8-8 8 8-8 8"/>',
  replay: '<path d="M3 11a9 9 0 1 1 2 7M3 4v7h7"/>',
  skip: '<path d="M5 5l10 7-10 7zm14 0v14"/>',
  close: '<path d="M5 5l14 14M5 19 19 5"/>',
  check: '<path d="M4 12l5 5L20 6"/>',
  bars: '<path d="M3 5h18M3 12h18M3 19h18"/>',
  left: '<path d="M15 5l-7 7 7 7"/>',
  right: '<path d="M9 5l7 7-7 7"/>',
}
export const icon = (name: keyof typeof paths) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">${paths[name]}</svg>`
