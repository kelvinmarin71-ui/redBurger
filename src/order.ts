import { bindPayment, paymentDialog, policy } from './payment'
import { icon } from './icons'
import { getDish, type Dish } from './menu'
import { copy, tr, translatedAttr } from './language'

export const stepper = (item: Dish, qty: number, min: number) => `
  <div class="stepper">
    <button ${translatedAttr('aria-label', `Decrease ${item.name}`, `Reducir cantidad de ${item.spanish}`)} data-step="-1" ${qty === min ? 'disabled' : ''}>−</button>
    <output>${qty}</output>
    <button ${translatedAttr('aria-label', `Increase ${item.name}`, `Aumentar cantidad de ${item.spanish}`)} data-step="1">+</button>
  </div>`

const price = (value: number) => '$' + value.toFixed(2)

// Clip one pose at a time from the supplied JPEG. Key out the white backdrop
// in the window, keeping the original highlights in the eyes and smile.
const orderChef = `
  <svg class="order-chef" viewBox="0 0 213 209" aria-hidden="true">
    <defs>
      <filter id="order-background" filterUnits="userSpaceOnUse"
        x="0" y="0" width="213" height="209" color-interpolation-filters="sRGB">
        <feColorMatrix values="1 0 0 0 0
                               0 1 0 0 0
                               0 0 1 0 0
                               0 0 -3.6 0 3"/>
        <feColorMatrix values="1 0 0 .6 -.6
                               0 1 0 .6 -.6
                               0 0 1 .6 -.6
                               0 0 0 1 0"/>
      </filter>
      <clipPath id="order-face"><ellipse cx="111" cy="56" rx="18" ry="21"/></clipPath>
      <image id="order-poses" href="/assets/order-flip.jpg" width="1280" height="213"/>
    </defs>
    <g filter="url(#order-background)"><use class="order-poses" href="#order-poses"/></g>
    <g clip-path="url(#order-face)"><use class="order-poses" href="#order-poses"/></g>
  </svg>`

const suggestions = ['burger', 'hotdog', 'fries'].map(getDish)

export const orderPage = `
  <section id="order" aria-labelledby="order-title" hidden>
    <div class="order-layout">
      <div class="order-top">
        <button id="close">${icon('left')} ${copy('Back', 'Volver')}</button>
        <h1 id="order-title" tabindex="-1">${copy('My Order', 'Mi pedido')}</h1>
        <a href="#menu" class="more">${icon('plus')} ${copy('Add items', 'Añadir platos')}</a>
      </div>
      <div id="payment-result" role="status" hidden>
        <p></p>
        <button id="refresh-payment" hidden>${copy('Check again', 'Verificar de nuevo')}</button>
      </div>
      <div class="basket">
        <div id="empty-order">
          <h2>${copy('Your order is empty', 'Tu pedido está vacío')}</h2>
          <p>${copy('Pick a favorite or explore the full menu.', 'Elige un favorito o explora el menú completo.')}</p>
          <div class="favorites">
            ${suggestions
              .map(
                (item) => `
              <button data-add="${item.id}" ${translatedAttr('aria-label', `Add ${item.name} for ${price(item.price)}`, `Agregar ${item.spanish} por ${price(item.price)}`)}>
                <img src="${item.photo}" alt="">
                <span lang="es">${item.spanish}</span>
                <b>${price(item.price)} ${icon('plus')}</b>
              </button>`,
              )
              .join('')}
          </div>
        </div>
        <div id="lines"></div>
        <label class="order-note" hidden>${icon('note')} ${copy('Order notes', 'Notas del pedido')} <small>${copy('Optional', 'Opcional')}</small>
          <textarea id="notes" maxlength="300" rows="2" ${translatedAttr('placeholder', 'Any special requests?', '¿Alguna indicación especial?')}></textarea>
        </label>
      </div>
      <div class="pickup">
        <div class="order-window" aria-hidden="true">
          <div class="order-kitchen">${orderChef}</div>
          <span class="order-bubble">${copy('Ready to', '¡Listo para')}<br><em>${copy('cook!', 'cocinar!')}</em></span>
        </div>
        <div class="summary">
          <h2>${icon('bag')} ${copy('Pickup at the truck', 'Retiro en el camión')}</h2>
          <div class="row" aria-live="polite">
            <span>Subtotal <small id="item-count"></small></span><strong></strong>
          </div>
          <p>${copy('Before tax', 'Antes de impuestos')}</p>
          <button class="button red" id="checkout">${copy('Continue to payment', 'Continuar al pago')} ${icon('arrow')}</button>
          <p class="refund-warning" hidden>${policy}</p>
          <a href="#menu" class="button red" id="browse">${copy('See Full Menu', 'Ver menú completo')} ${icon('arrow')}</a>
        </div>
      </div>
    </div>
  </section>
  ${paymentDialog}`
export function bindOrder() {
  const $ = <T extends HTMLElement = HTMLElement>(selector: string) =>
    document.querySelector<T>(selector)!
  const cart = new Map<string, number>()
  try {
    for (const [id, qty] of JSON.parse(
      localStorage.getItem('rz-pickup') || '[]',
    )) {
      if (getDish(id) && Number.isSafeInteger(qty) && qty > 0) cart.set(id, qty)
    }
  } catch {
    /* Local storage is optional. */
  }
  function change(id: string, delta: number) {
    if (
      $('#refresh-payment').hidden &&
      !$<HTMLButtonElement>('#checkout').disabled
    )
      $('#payment-result').hidden = true
    const qty = (cart.get(id) || 0) + delta
    if (qty > 0) cart.set(id, qty)
    else cart.delete(id)
    try {
      localStorage.setItem('rz-pickup', JSON.stringify([...cart]))
    } catch {
      /* Keep the in-memory order. */
    }
    drawCart()
  }

  const lines = $('#lines')
  const notes = $<HTMLTextAreaElement>('#notes')
  const subtotal = $('.summary strong')
  function drawCart() {
    let count = 0,
      total = 0
    lines.innerHTML = [...cart]
      .map(([id, qty]) => {
        const item = getDish(id)
        count += qty
        total += qty * item.price
        return `<div class="line" data-item="${id}">
      <img alt="" src="${item.photo}">
      <div class="line-name"><h3 lang="es">${item.spanish}</h3><span class="english-dish-name">${item.name}</span></div>
      ${stepper(item, qty, 0)}
      <strong>${price(qty * item.price)}</strong>
      <button class="remove" ${translatedAttr('aria-label', `Remove ${item.name}`, `Quitar ${item.spanish}`)}>${icon('trash')}</button>
    </div>`
      })
      .join('')
    $('#cart b').hidden = !count
    $('#cart b').textContent = String(count)
    $('#item-count').textContent =
      `(${count} ${count === 1 ? tr('item', 'plato') : tr('items', 'platos')})`
    subtotal.textContent = price(total)
    $('#empty-order').hidden = $('#browse').hidden = !!count
    $('.order-note').hidden =
      $('#checkout').hidden =
      $('.refund-warning').hidden =
        !count
    if (!count) notes.value = ''
  }
  $('#empty-order').onclick = (event) => {
    const btn = (event.target as Element).closest<HTMLElement>('[data-add]')
    if (!btn) return
    change(btn.dataset.add!, 1)
    lines
      .querySelector<HTMLButtonElement>('[data-step="1"]')
      ?.focus({ preventScroll: true })
  }
  lines.onclick = (event) => {
    const btn = (event.target as Element).closest('button')
    if (!btn) return
    const line = btn.closest<HTMLElement>('[data-item]')!
    const id = line.dataset.item!
    const index = [...lines.children].indexOf(line)
    const step = btn.dataset.step
    change(id, step ? Number(step) : -cart.get(id)!)
    const next = lines.children[Math.min(index, cart.size - 1)]
    const control = step ? `[data-step="${step}"]` : '.remove'
    ;(next?.querySelector<HTMLElement>(control) ?? $('#browse')).focus({
      preventScroll: true,
    })
  }
  const showPayment = bindPayment(cart, notes, drawCart)
  $('#checkout').onclick = () => {
    $('#ticket').innerHTML =
      [...cart]
        .map(([id, qty]) => {
          const item = getDish(id)
          return `<div class="row"><span>${qty} × ${tr(item.name, item.spanish)}</span><b>${price(qty * item.price)}</b></div>`
        })
        .join('') +
      `<div class="row"><span>${tr('Subtotal before tax', 'Subtotal antes de impuestos')}</span><strong>${subtotal.textContent}</strong></div>`
    $('#review-note').textContent = notes.value.trim()
    void showPayment()
  }
  drawCart()
  return { change, drawCart }
}
