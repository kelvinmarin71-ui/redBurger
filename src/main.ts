import '@fontsource/barlow/latin-600.css'
import '@fontsource/barlow/latin-700.css'
import '@fontsource/barlow-condensed/latin-700.css'
import '@fontsource/bangers/latin-400.css'
import '@fontsource/kalam/latin-700.css'
import './style.css'
import './board.css'
import './category.css'
import './order.css'
import { orderPage, stepper, bindOrder } from './order'
import { board, bindCategories, categoryForHash } from './board'
import { truckTurn, bindScroll, type Page } from './turn'
import { scene, greeting, logo, introController, motion } from './scene'
import { getDish, type Dish } from './menu'
import { icon } from './icons'
import {
  copy,
  initialLanguage,
  language,
  localize,
  setLanguage,
  tr,
  translatedAttr,
  type Language,
} from './language'

const $ = <T extends HTMLElement = HTMLElement>(selector: string) =>
  document.querySelector<T>(selector)!
const $$ = (selector: string) =>
  document.querySelectorAll<HTMLElement>(selector)
const app = $('#app')
app.addEventListener(
  'error',
  (e) => {
    if (e.target instanceof HTMLImageElement) {
      e.target.hidden = true
      if (e.target.classList.contains('body')) intro?.finish()
    }
  },
  true,
)
app.innerHTML = `
  <header>
    <a class="brand" href="#home">${logo}</a>
    <nav ${translatedAttr('aria-label', 'Main', 'Navegación principal')}>
      <a href="#home">${copy('Home', 'Inicio')}</a>
      <a href="#menu">${copy('Menu', 'Menú')}</a>
      <a href="#truck">${copy('Our Truck', 'El camión')}</a>
    </nav>
    <div class="tools">
      <button class="replay" ${translatedAttr('title', 'Replay intro', 'Repetir introducción')} ${translatedAttr('aria-label', 'Replay intro', 'Repetir introducción')}>${icon('replay')}</button>
      <button id="language-switch" ${translatedAttr('aria-label', 'Switch to Spanish', 'Cambiar a inglés')} ${translatedAttr('title', 'Switch to Spanish', 'Cambiar a inglés')}>${copy('ES', 'EN')}</button>
      <button id="cart" class="button red" ${translatedAttr('aria-label', 'My Order', 'Mi pedido')}>${icon('cart')} ${copy('My Order', 'Mi pedido')}<b hidden>0</b></button>
    </div>
  </header>
  <div class="turntable" hidden>
    <div class="turn-street"></div>
    <div class="turn-shadow"></div>
    <div class="tread"></div><div class="tread"></div>
    <div class="turn-side" aria-hidden="true"></div>
    <section id="menu" ${translatedAttr('aria-label', 'Full menu', 'Menú completo')} hidden></section>
  </div>
  <section id="home" ${translatedAttr('aria-label', 'Red Zone Burger featured dishes', 'Platos destacados de Red Zone Burger')}>${scene}</section>
  <section id="truck" aria-labelledby="truck-title" hidden>
    <div>
      <h1 id="truck-title">${copy('Our Truck', 'Nuestro camión')}</h1>
      <p>${copy('Venezuelan street food, hot off the grill.', 'Comida callejera venezolana, recién salida de la parrilla.')}</p>
    </div>
    <img src="/assets/truck.webp" ${translatedAttr('alt', 'Black Red Zone Burger truck with red and gold flames', 'Camión negro de Red Zone Burger con llamas rojas y doradas')}>
    <address class="truck-contact">
      <a href="https://www.google.com/maps/dir/?api=1&amp;destination=19090%20Marsh%20Ln%2C%20Dallas%2C%20TX%2075287" target="_blank" rel="noopener noreferrer">
        ${icon('pin')}<span><strong>${copy('Get directions', 'Cómo llegar')}</strong>19090 Marsh Ln, Dallas, TX 75287</span>
      </a>
      <a href="tel:+19453405040">
        ${icon('phone')}<span><strong>${copy('Call us', 'Llámanos')}</strong>(945) 340-5040</span>
      </a>
      <a href="https://www.instagram.com/redzoneburger/" target="_blank" rel="noopener noreferrer">
        ${icon('instagram')}<span><strong>Instagram</strong>@redzoneburger</span>
      </a>
    </address>
    <div class="actions"><a class="button red" href="#menu">${copy('See Full Menu', 'Ver menú completo')} ${icon('arrow')}</a><button class="button replay">${copy('Replay Intro', 'Repetir introducción')} ${icon('replay')}</button></div>
  </section>
  ${orderPage}
  <dialog id="language-picker" aria-labelledby="language-title">
    ${logo}
    <h1 id="language-title"><span lang="en">Choose your language</span><span lang="es">Elige tu idioma</span></h1>
    <div class="language-options">
      <button type="button" class="button" lang="en" data-language="en">English</button>
      <button type="button" class="button" lang="es" data-language="es">Español</button>
    </div>
  </dialog>
  <div id="notice" role="status"></div>`

const intro = introController()
const message = $('.message')
const picks = $('.picks')
let selection: Dish | undefined
let noticeTimer: number
function toast(text: string) {
  const notice = $('#notice')
  notice.textContent = text
  notice.classList.add('visible')
  clearTimeout(noticeTimer)
  noticeTimer = window.setTimeout(
    () => notice.classList.remove('visible'),
    2400,
  )
}

function pop(el: HTMLElement) {
  el.getAnimations().forEach((a) => a.cancel())
  if (!motion.matches)
    el.animate(
      [
        { scale: '.82', opacity: 0 },
        { scale: '1.03', offset: 0.76 },
        { scale: '1', opacity: 1 },
      ],
      { duration: 290, easing: 'ease-out' },
    )
}
function select(dish?: Dish) {
  selection = dish
  $$('.pick').forEach((btn) =>
    btn.setAttribute('aria-pressed', String(btn.dataset.dish === dish?.id)),
  )
  $('.chef').classList.toggle('serving', !!dish)
  if (dish) {
    const plate = $<HTMLImageElement>('.plate')
    // The chef already holds an empty plate, so use the unplated cutouts here.
    plate.src =
      dish.id === 'skewers' || dish.id === 'grill'
        ? '/assets/' + dish.id + '.webp'
        : dish.photo
    plate.hidden = false
    pop(plate)
  }
  showGreeting()
  pop(message)
}

function showGreeting() {
  message.innerHTML = selection
    ? `<em>${tr(selection.name, selection.spanish)}</em> ${tr('Great choice!', '¡Buena elección!')} &nbsp; $${selection.price.toFixed(2)}`
    : greeting
  localize(message)
}
picks.onclick = (e) => {
  const card = (e.target as Element).closest<HTMLElement>('.pick')
  if (!card) return
  const item = getDish(card.dataset.dish!)
  select(item === selection ? undefined : item)
}
function updatePager() {
  if (!picks.clientWidth) return
  const total = Math.round(picks.scrollWidth / picks.clientWidth)
  const current = Math.round(picks.scrollLeft / picks.clientWidth)
  $('.pages').innerHTML = Array.from(
    { length: total },
    (_, i) => `<i class="${i === current ? 'active' : ''}"></i>`,
  ).join('')
  $<HTMLButtonElement>('.pager button:first-child').disabled = current === 0
  $<HTMLButtonElement>('.pager button:last-child').disabled =
    current === total - 1
}
new ResizeObserver(updatePager).observe(picks)
picks.onscroll = updatePager
$$('.pager button').forEach(
  (btn, i) =>
    (btn.onclick = () =>
      picks.scrollBy({
        left: picks.clientWidth * (i ? 1 : -1),
        behavior: motion.matches ? 'instant' : 'smooth',
      })),
)

const { change, drawCart } = bindOrder()
$('#cart').onclick = () => go('#order')
$('#order-this').onclick = () => {
  if (!selection) {
    message.innerHTML = `<em>${tr('Pick a dish first!', '¡Elige un plato primero!')}</em> ${tr('What looks good?', '¿Qué se te antoja?')}`
    pop(message)
    $('.pick').focus()
    return
  }
  change(selection.id, 1)
  go('#order')
}

$('#menu').innerHTML = board(stepper)
const setMenuCategory = bindCategories($('#menu'))
$('.items').onclick = (e) => {
  const button = (e.target as Element).closest('button')
  const article = button?.closest('article')
  if (!button || !article) return
  const item = getDish(article.dataset.id!)
  const output = article.querySelector('output')!
  const qty = Number(output.value)
  if (button.dataset.step)
    output.value = String(qty + Number(button.dataset.step))
  else {
    change(item.id, qty)
    toast(
      tr(
        `${qty} × ${item.name} added to your order`,
        `Agregaste ${qty} × ${item.spanish} a tu pedido`,
      ),
    )
    output.value = '1'
  }
  article.querySelector('button')!.disabled = output.value === '1'
}

const view = truckTurn()
function route(animate = true) {
  intro.finish()
  $('#notice').classList.remove('visible')
  const category = categoryForHash(location.hash)
  const page: Page =
    category !== undefined || location.hash === '#menu'
      ? '#menu'
      : location.hash === '#order'
        ? '#order'
        : location.hash === '#truck'
          ? '#truck'
          : '#home'
  if (page === '#menu') setMenuCategory(category)
  const fromOrder = view.page === '#order'
  const review = $<HTMLDialogElement>('#review')
  if (review.open) review.close()
  view.show(page, animate)
  if (page === '#order') {
    $('#cart').setAttribute('aria-current', 'page')
    $('#order').scrollTop = 0
    $('#order-title').focus({ preventScroll: true })
  } else {
    $('#cart').removeAttribute('aria-current')
    if (fromOrder) $('#cart').focus({ preventScroll: true })
  }
  $$('nav a').forEach((a) => {
    if (a.getAttribute('href') === page) a.setAttribute('aria-current', 'page')
    else a.removeAttribute('aria-current')
  })
}
function go(page: Page, animate = true) {
  if (location.hash !== page)
    history.pushState(page === '#order' ? { fromSite: true } : null, '', page)
  route(animate)
}
app.addEventListener('click', (event) => {
  const link = (event.target as Element).closest<HTMLAnchorElement>(
    'a[href^="#"]',
  )
  if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
    return
  event.preventDefault()
  go(link.hash as Page)
})
function leaveOrder() {
  if (history.state?.fromSite) history.back()
  else go('#menu')
}
$('#close').onclick = leaveOrder
window.addEventListener('keydown', (event) => {
  if (
    event.key === 'Escape' &&
    view.page === '#order' &&
    !document.querySelector('dialog[open]') &&
    !(event.target instanceof HTMLTextAreaElement)
  )
    leaveOrder()
})
window.onhashchange = () => route()
bindScroll(view, go)
route(false)
$$('.replay').forEach(
  (btn) =>
    (btn.onclick = () => {
      select()
      go('#home', false)
      picks.scrollLeft = 0
      intro.play()
    }),
)
function applyLanguage(next: Language, remember = false) {
  setLanguage(next, remember)
  showGreeting()
  drawCart()
  $('#notice').classList.remove('visible')
}

$('#language-switch').onclick = () => {
  applyLanguage(language === 'en' ? 'es' : 'en', true)
}

const languagePicker = $<HTMLDialogElement>('#language-picker')
if (initialLanguage) {
  applyLanguage(initialLanguage)
  if (!location.hash) intro.play()
} else {
  languagePicker.addEventListener('cancel', (event) => event.preventDefault())
  for (const choice of languagePicker.querySelectorAll('button')) {
    choice.onclick = () => {
      applyLanguage(choice.dataset.language === 'es' ? 'es' : 'en', true)
      languagePicker.close()
      if (view.page === '#home') {
        intro.play()
        const skip = $('#skip')
        ;(skip.hidden ? $('.pick') : skip).focus({ preventScroll: true })
      } else {
        const destination =
          view.page === '#order' ? '#order-title' : `nav a[href="${view.page}"]`
        $(destination).focus({ preventScroll: true })
      }
    }
  }
  languagePicker.showModal()
}
