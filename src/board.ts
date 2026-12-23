import {
  categories,
  hotDogCategory,
  salchipapaCategory,
  kidsCategory,
  extrasCategory,
  drinksCategory,
  dishDescriptions,
  grillDetails,
  grillCategory,
  menu,
  type Dish,
} from './menu'
import { motion } from './scene'
import { copy, localize, translatedAttr, translatedText } from './language'

// The live board stays on the rear face throughout the turn.
// Keep the overview's grid order independent of the category buttons.
const tabOrder = [0, 2, 1, 3, 4, 5, drinksCategory]
const categoryLinks = new Map([
  [grillCategory, '#menu/grills'],
  [hotDogCategory, '#menu/hot-dogs'],
  [salchipapaCategory, '#menu/salchipapas'],
  [kidsCategory, '#menu/kids'],
  [extrasCategory, '#menu/extras'],
  [drinksCategory, '#menu/drinks'],
])
export const categoryForHash = (hash: string) =>
  Array.from(categoryLinks).find(([, link]) => link === hash)?.[0]
const tabs = ['Burgers', 'Hot Dogs', 'Grills', 'Salchipapas', 'Kids', 'Extras', 'Drinks']
const spanishTabs = [
  'Hamburguesas',
  'Perros',
  'Parrillas',
  'Salchipapas',
  'Niños',
  'Extras',
  'Bebidas',
]
const labels = [
  'Burgers & Sandwiches',
  'Hot Dogs (Perros)',
  'Grilled Plates (Parrillas)',
  'Salchipapas',
  'Kids’ Menu',
  'Extras',
  'Drinks',
]
const spanishLabels = [
  'Hamburguesas y sándwiches',
  'Perros calientes',
  'Parrillas',
  'Salchipapas',
  'Menú infantil',
  'Extras',
  'Bebidas',
]
const beforeTax = copy('Prices before tax', 'Precios sin impuestos')
const drawings = [
  '<path d="M2 11C2 1 22 1 22 11ZM2 14l4-1 4 2 4-2 4 2 4-1M2 17h20q0 4-4 4H6q-4 0-4-4ZM9 7h.1M14 8h.1"/>',
  '<g transform="rotate(-34 12 12)"><rect x="1" y="6" width="22" height="12" rx="6"/><path d="M2 10h20M2 14h20M6 11l2 2 2-2 2 2 2-2 2 2 2-2"/></g>',
  '<path d="M2 9h20a10 10 0 0 1-20 0Zm7 10-2 3m8-3 2 3M6 6c3-1-2-2 1-4m5 4c3-1-2-2 1-4m4 4c3-1-2-2 1-4"/>',
  '<path d="m4 10 2 12h12l2-12c-4 3-12 3-16 0ZM6 11 4 4l3-1 2 8 1-10h3v10l2-8h3l-1 8 2-5 3 1-3 5M10 17h4"/>',
  '<path d="m12 2 3 6.5 7 1-5 5 1.3 7-6.3-3.4-6.3 3.4 1.3-7-5-5 7-1ZM9 13h.1M15 13h.1M11 15q1 1 2 0"/>',
  '<circle cx="12" cy="12" r="10"/><path d="M7 12h10m-5-5v10"/>',
  '<path d="M4 7h16M5 7l2 15h10l2-15M12 7l2-5h5M6 12q3-2 6 0t6 0"/>',
]
const shortNames: Record<string, string> = {
  burger: 'Triple-Protein Burger',
  pepito: 'Triple-Protein Pepito',
}
export function board(
  stepper: (dish: Dish, qty: number, min: number) => string,
) {
  return `<div class="rear-skin"></div>
    <img src="/assets/logo.webp" alt="Red Zone Burger" class="rear-mark">
    <div class="board">
      <div class="categories" role="group" ${translatedAttr('aria-label', 'Menu categories', 'Categorías del menú')}>
        ${tabOrder
          .map(
            (
              i,
            ) => `<button data-group="${i}" ${translatedAttr('aria-label', categories[i], spanishLabels[i])} aria-controls="group-${i}" aria-pressed="${i === 0}">
          <svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round">${drawings[i]}</svg>${copy(tabs[i], spanishTabs[i])}</button>`,
          )
          .join('')}
      </div>
      <div class="items">
        ${categories
          .map(
            (_, i) => `
          <div class="menu-group${i === extrasCategory ? ' extras' : i === drinksCategory ? ' drinks' : ''}" id="group-${i}">
            <h2>${copy(labels[i], spanishLabels[i])}</h2>
            <div class="dishes">
              ${menu
                .filter((item) => item.category === i)
                .map(
                  (item) => `
                <article data-id="${item.id}">
                  <img src="${item.photo}" alt="">
                  ${categoryLinks.has(i) && i !== drinksCategory ? '<span class="plate-name" lang="es">' + item.spanish + '</span>' : ''}
                  <h3 ${translatedAttr('title', item.name, item.spanish)}>${copy(shortNames[item.id] || item.name, item.spanish)}</h3>
                  ${dishDescriptions[item.id] ? '<p class="dish-description">' + copy(...dishDescriptions[item.id]) + '</p>' : ''}
                  <strong>$${item.price.toFixed(2)}</strong>
                  <div>${stepper(item, 1, 1)}<button class="red add" ${translatedAttr('aria-label', `Add ${item.name}`, `Agregar ${item.spanish}`)} ${translatedText('Add', 'Añadir')}>Add</button></div>
                </article>`,
                )
                .join('')}
            </div>
            ${i === grillCategory ? `<div class="grill-details">${grillDetails.map(({ label, description }) => `<p><b>${copy(...label)}</b>${copy(...description)}</p>`).join('')}</div>` : ''}
            ${categoryLinks.has(i) ? `<p class="category-tax">${beforeTax}</p>` : ''}
          </div>`,
          )
          .join('')}
      </div>
    </div>`
}

export function bindCategories(root: HTMLElement) {
  const items = root.querySelector<HTMLElement>('.items')!
  const groups = Array.from(root.querySelectorAll<HTMLElement>('.menu-group'))
  const tabs = root.querySelectorAll<HTMLButtonElement>('.categories button')
  const heading = document.createElement('div')
  heading.className = 'category-heading'
  heading.innerHTML = `${beforeTax}<button class="all-dishes">${copy('← Full menu', '← Menú completo')}</button>`
  function highlight(index: number) {
    tabs.forEach((tab) =>
      tab.setAttribute(
        'aria-pressed',
        String(Number(tab.dataset.group) === index),
      ),
    )
    groups.forEach((group, i) => group.classList.toggle('current', i === index))
  }
  highlight(0)
  // Keep the tab in sync after a manual swipe through the stacked layout.
  items.addEventListener('scrollend', () => {
    if (items.classList.contains('category-view')) return
    const limit = items.scrollHeight - items.clientHeight
    if (limit <= 1) return
    const top = items.scrollTop
    const active = groups.findIndex((g) => g.classList.contains('current'))
    const position = (g: HTMLElement) =>
      Math.min(limit, g.offsetTop - groups[0].offsetTop)
    if (Math.abs(position(groups[active]) - top) < 10) return
    if (limit - top < 5) highlight(groups.length - 1)
    else
      highlight(
        groups.reduce(
          (index, g, i) =>
            position(g) <= top + items.clientHeight * 0.18 ? i : index,
          0,
        ),
      )
  })

  function select(index: number, animate = true) {
    const dedicated = categoryLinks.has(index)
    const switched = dedicated || items.classList.contains('category-view')
    items.classList.toggle('category-view', dedicated)
    items.classList.toggle('kids-menu', index === kidsCategory)
    items.classList.toggle(
      'two-dishes',
      dedicated && groups[index].querySelectorAll('article').length === 2,
    )
    groups.forEach((group, i) => (group.hidden = dedicated && i !== index))
    if (dedicated) {
      localize(heading)
      groups[index].querySelector('h2')!.after(heading)
    } else heading.remove()
    highlight(index)
    const group = groups[index]
    items.scrollTo({
      top: dedicated ? 0 : group.offsetTop - groups[0].offsetTop,
      behavior: !animate || switched || motion.matches ? 'instant' : 'smooth',
    })
    if (animate && !motion.matches) {
      group.getAnimations().forEach((a) => a.cancel())
      group.animate(
        switched
          ? [
              { opacity: 0.35, transform: 'translateY(10px)' },
              { opacity: 1, transform: 'none' },
            ]
          : [{ filter: 'brightness(1.35)' }, { filter: 'brightness(1)' }],
        { duration: 260, easing: 'ease-out' },
      )
    }
  }
  function open(index: number) {
    history.replaceState(history.state, '', categoryLinks.get(index) ?? '#menu')
    select(index)
  }
  tabs.forEach((btn) => (btn.onclick = () => open(Number(btn.dataset.group))))
  heading.querySelector<HTMLButtonElement>('.all-dishes')!.onclick = () => {
    open(0)
    tabs[0].focus({ preventScroll: true })
  }
  return (category?: number) => {
    if (category !== undefined || items.classList.contains('category-view'))
      select(category ?? 0, false)
  }
}
