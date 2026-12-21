export type Language = 'en' | 'es'
const storageKey = 'rz-language'

function savedLanguage(): Language | undefined {
  try {
    const saved = localStorage.getItem(storageKey)
    if (saved === 'en' || saved === 'es') return saved
  } catch {
    // The picker still works when storage is unavailable.
  }
}

export const initialLanguage = savedLanguage()
export let language: Language = initialLanguage ?? 'en'
export const tr = (en: string, es: string) => (language === 'es' ? es : en)

const escape = (value: string) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')

export function translatedText(en: string, es: string) {
  return `data-en="${escape(en)}" data-es="${escape(es)}"`
}

export function copy(en: string, es: string) {
  return `<span ${translatedText(en, es)}>${escape(tr(en, es))}</span>`
}

const attributes = ['aria-label', 'title', 'alt', 'placeholder'] as const
export function translatedAttr(
  name: (typeof attributes)[number],
  en: string,
  es: string,
) {
  return `${name}="${escape(tr(en, es))}" data-${name}-en="${escape(en)}" data-${name}-es="${escape(es)}"`
}

export function localize(root: ParentNode) {
  for (const node of root.querySelectorAll('[data-en][data-es]'))
    node.textContent = node.getAttribute(`data-${language}`)
  for (const attr of attributes)
    for (const node of root.querySelectorAll(`[data-${attr}-${language}]`))
      node.setAttribute(attr, node.getAttribute(`data-${attr}-${language}`)!)
}

export function setLanguage(next: Language, remember = false) {
  language = next
  document.documentElement.lang = next
  document.title = tr(
    'Red Zone Burger • Food Truck',
    'Red Zone Burger • Comida venezolana',
  )
  document
    .querySelector('meta[name="description"]')
    ?.setAttribute(
      'content',
      tr(
        'Meet the Red Zone Burger food truck and pick your favorites from our Venezuelan street food menu.',
        'Conoce el food truck de Red Zone Burger y elige tus platos favoritos de nuestra cocina callejera venezolana.',
      ),
    )
  localize(document)
  if (remember) {
    try {
      localStorage.setItem(storageKey, next)
    } catch {
      // Keep the selection for the current visit.
    }
  }
}
