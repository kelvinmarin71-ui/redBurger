import type { Receipt } from '../server/kitchen'
import { copy, language, localize, tr } from './language'
import { getDish } from './menu'
import { icon } from './icons'

export const policy = copy(
  'No refunds after payment.',
  'No se hacen reembolsos después del pago.',
)

export const paymentDialog = `
  <dialog id="review" aria-labelledby="review-title">
    <form id="payment-form" method="dialog">
      <div class="payment-heading">
        <h2 id="review-title" tabindex="-1" autofocus>${copy('Payment', 'Pago')}</h2>
        <button type="button" id="edit-order">${icon('left')} ${copy('Back to order', 'Volver al pedido')}</button>
      </div>
      <div id="ticket"></div>
      <p id="review-note"></p>
      <div class="payment-contact">
        <label>${copy('First name', 'Nombre')}
          <input required name="firstName" autocomplete="given-name" maxlength="60" pattern=".*\\S.*">
        </label>
        <label>${copy('Last name', 'Apellido')}
          <input required name="lastName" autocomplete="family-name" maxlength="60" pattern=".*\\S.*">
        </label>
        <label>${copy('Email for receipt', 'Correo para el recibo')}
          <input required name="email" type="email" autocomplete="email" maxlength="254" pattern=".+@.+\\..+">
        </label>
      </div>
      <p class="payment-hint">${copy('Review taxes and the final total on Clover before paying.', 'Revisa los impuestos y el total en Clover antes de pagar.')}</p>
      <p class="payment-hint" id="kitchen-email" hidden>${copy('After payment, we’ll email you a receipt and send your order to the kitchen. Estimated pickup in 20 minutes.', 'Después del pago, te enviaremos un recibo y mandaremos tu pedido a la cocina. Retiro estimado en 20 minutos.')}</p>
      <p class="payment-hint" id="receipt-pickup" hidden><strong>${copy('Show your Clover receipt and this order at the truck.', 'Muestra tu recibo de Clover y este pedido en el camión.')}</strong> ${copy('Save the receipt after paying. Staff will check the payment and start cooking when you arrive.', 'Guarda el recibo después de pagar. El personal verificará el pago y empezará a preparar tu pedido cuando llegues.')}</p>
      <label class="payment-policy">
        <input type="checkbox" id="accept-policy" required>
        <span><strong>${policy}</strong> ${copy('I understand and agree.', 'Entiendo y acepto.')}</span>
      </label>
      <p role="status" id="payment-info"></p>
      <button class="button red" id="pay" disabled>${icon('lock')} ${copy('Pay with Clover', 'Pagar con Clover')}</button>
    </form>
  </dialog>`

const key = 'rz-checkout'
const result = new URLSearchParams(location.search).get('checkout')
const receiptLink = /^#receipt=([a-f0-9]{64})$/.exec(location.hash)?.[1]
if (result || receiptLink) history.replaceState(null, '', '/#order')

interface Attempt {
  ref: string
  receiptOnly?: boolean
  items: string
  notes: string
  verifying: boolean
  sandbox: boolean
}

async function request(body?: object) {
  const response = await fetch('/api/clover', {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
    signal: AbortSignal.timeout(15000),
  })
  if (!response.ok) throw new Error(String(response.status))
  return response.json()
}

export function bindPayment(
  cart: Map<string, number>,
  notes: HTMLTextAreaElement,
  drawCart: () => void,
) {
  const dialog = document.querySelector<HTMLDialogElement>('#review')!
  const form = document.querySelector<HTMLFormElement>('#payment-form')!
  const pay = document.querySelector<HTMLButtonElement>('#pay')!
  const accept = document.querySelector<HTMLInputElement>('#accept-policy')!
  const info = document.querySelector<HTMLElement>('#payment-info')!
  const kitchenEmail = document.querySelector<HTMLElement>('#kitchen-email')!
  const receiptPickup = document.querySelector<HTMLElement>('#receipt-pickup')!
  const notice = document.querySelector<HTMLElement>('#payment-result')!
  const checkout = document.querySelector<HTMLButtonElement>('#checkout')!
  const checkoutLabel = checkout.innerHTML
  const refresh = document.querySelector<HTMLButtonElement>('#refresh-payment')!
  const unavailable = () =>
    tr(
      'Online payment is currently unavailable. Your cart is saved.',
      'El pago en línea no está disponible en este momento. Conservamos tu pedido.',
    )
  let attempt: Attempt | undefined
  let version = 0
  let ready = false,
    busy = false,
    sandbox = false

  function showStatus(en: string, es: string) {
    receiptPanel.hidden = true
    notice.hidden = false
    notice.querySelector('p')!.innerHTML = copy(en, es)
  }

  const receiptPanel = document.createElement('div')
  receiptPanel.id = 'paid-receipt'
  receiptPanel.hidden = true
  notice.append(receiptPanel)
  function showReceipt(ref: string, receipt: Receipt) {
    const number = '#' + ref.slice(0, 8).toUpperCase()
    const dollars = (cents: number) => '$' + (cents / 100).toFixed(2)
    const when = (time: number) => {
      const format = (locale: string) =>
        new Intl.DateTimeFormat(locale, {
          timeZone: 'America/Chicago',
          month: 'short',
          day: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
          timeZoneName: 'short',
        }).format(time)
      return copy(format('en-US'), format('es-US'))
    }
    const subtotal = receipt.items.reduce(
      (total, item) => total + item.price * item.unitQty,
      0,
    )
    showStatus(
      receipt.sandbox
        ? 'Test payment confirmed. No money was charged.'
        : 'Order confirmed',
      receipt.sandbox
        ? 'Pago de prueba confirmado. No se realizó ningún cobro.'
        : 'Pedido confirmado',
    )
    refresh.hidden = true
    receiptPanel.innerHTML = `
      <div class="receipt-head"><b>RED ZONE BURGER</b><span>${receipt.sandbox ? 'TEST' : copy('✓ Paid', '✓ Pagado')}</span></div>
      <h2>${copy('Pickup', 'Retiro')} ${number}</h2>
      <div class="receipt-time">
        ${copy('Estimated pickup · 20 min after payment', 'Retiro estimado · 20 min después del pago')}
        <strong>${when(receipt.pickupAt)}</strong>
      </div>
      <div class="receipt-row"><b>${copy('Order receipt', 'Recibo del pedido')}</b><small>${when(receipt.paidAt)}</small></div>
      <div class="receipt-lines">${receipt.items
        .map(
          (item) =>
            `<div class="receipt-row"><span>${item.unitQty} × ${copy(item.name, item.spanish)}</span><b>${dollars(item.price * item.unitQty)}</b></div>`,
        )
        .join('')}</div>
      <div class="receipt-row">Subtotal<b>${dollars(subtotal)}</b></div>
      <div class="receipt-row">${receipt.estimated ? copy('Estimated tax', 'Impuesto estimado') : copy('Tax', 'Impuesto')}<b>${dollars(receipt.tax)}</b></div>
      <div class="receipt-row receipt-total">${receipt.estimated ? copy('Estimated total', 'Total estimado') : copy('Total paid', 'Total pagado')}<b>${dollars(receipt.total)}</b></div>
      ${receipt.estimated ? `<p>${copy('See Clover for the exact charge.', 'Consulta Clover para ver el cobro exacto.')}</p>` : ''}
      <p>${copy('Show this receipt at the truck.', 'Muestra este recibo en el camión.')} <a href="tel:+19453405040">(945) 340-5040</a></p>
      <button class="button red" type="button">${copy('Print or save receipt', 'Imprimir o guardar recibo')}</button>`
    receiptPanel.querySelector('button')!.onclick = () => window.print()
    receiptPanel.hidden = false
    try {
      sessionStorage.setItem('rz-receipt', ref)
    } catch {
      /* Optional history */
    }
  }

  async function openReceipt(ref: string) {
    showStatus('Loading receipt…', 'Cargando recibo…')
    try {
      const data = await request({ action: 'status', ref })
      if (data.paid === true && data.receipt) {
        showReceipt(ref, data.receipt)
        return
      }
      showStatus(
        'Receipt unavailable. Links expire after 7 days. Check your email or call (945) 340-5040.',
        'Recibo no disponible. Los enlaces vencen a los 7 días. Revisa tu correo o llama al (945) 340-5040.',
      )
    } catch {
      showStatus(
        'Could not load the receipt. Reload to try again.',
        'No se pudo cargar el recibo. Vuelve a cargar la página.',
      )
    }
  }

  function save(next?: Attempt) {
    if (next) sessionStorage.setItem(key, JSON.stringify(next))
    else sessionStorage.removeItem(key)
    attempt = next
  }

  // Ignore the query string as proof of payment. Only the server can confirm
  // that the webhook for this browser's checkout session was approved.
  async function verify(returned = true) {
    const current = attempt
    if (!current) return
    checkout.disabled = refresh.disabled = true
    refresh.hidden = true
    showStatus(
      'Checking payment with Clover…',
      'Verificando el pago con Clover…',
    )
    for (const delay of returned ? [0, 1200, 2500, 4500, 7000] : [0]) {
      if (delay) await new Promise((resolve) => setTimeout(resolve, delay))
      let status
      try {
        status = await request({ action: 'status', ref: current.ref })
      } catch {
        break
      }
      if (status.paid !== true) continue
      if (JSON.stringify([...cart]) === current.items) {
        cart.clear()
        try {
          if (localStorage.getItem('rz-pickup') === current.items)
            localStorage.removeItem('rz-pickup')
        } catch {
          /* Browser storage may be disabled. */
        }
        drawCart()
      }
      save()
      checkout.innerHTML = checkoutLabel
      localize(checkout)
      checkout.disabled = false
      if (status.receipt) showReceipt(current.ref, status.receipt)
      else if (current.sandbox)
        showStatus(
          'Test payment confirmed. No money was charged.',
          'Pago de prueba confirmado. No se realizó ningún cobro.',
        )
      else
        showStatus(
          `Payment confirmed. Pickup #${current.ref.slice(0, 8).toUpperCase()}. Show your Clover receipt at the truck.`,
          `Pago confirmado. Retiro #${current.ref.slice(0, 8).toUpperCase()}. Muestra tu recibo de Clover en el camión.`,
        )
      return
    }
    if (current.verifying) {
      // A success redirect warrants blocking a second charge, but is never
      // enough to mark an order paid or tell the kitchen to start cooking.
      checkout.innerHTML = copy(
        'Awaiting confirmation',
        'Esperando confirmación',
      )
      showStatus(
        'Do not pay again. We’re waiting for Clover to confirm your payment. Show your order at the truck or call (945) 340-5040 to verify it.',
        'No vuelvas a pagar. Esperamos la confirmación de Clover. Muestra tu pedido en el camión o llama al (945) 340-5040 para verificarlo.',
      )
    } else {
      showStatus(
        'Payment is still unconfirmed. Check your receipt or ask the truck before paying again.',
        'El pago sigue sin confirmarse. Revisa tu recibo o consulta con el camión antes de volver a pagar.',
      )
      checkout.disabled = false
    }
    refresh.hidden = refresh.disabled = false
  }
  refresh.onclick = () => verify()
  window.addEventListener('pageshow', (event) => {
    // Back from a hosted checkout can restore a frozen page, bypassing startup.
    if (event.persisted && attempt) location.reload()
  })
  try {
    attempt = JSON.parse(sessionStorage.getItem(key) || 'null') ?? undefined
    if (attempt && JSON.stringify([...cart]) === attempt.items)
      notes.value = attempt.notes
    const last = sessionStorage.getItem('rz-receipt')
    if (!attempt && !result && receiptLink) {
      void openReceipt(receiptLink)
    } else if (
      !attempt &&
      !result &&
      !cart.size &&
      location.hash === '#order' &&
      last &&
      /^[a-f0-9]{64}$/.test(last)
    ) {
      void openReceipt(last)
    } else if (attempt?.receiptOnly) {
      // A return or a browser Back action is never proof of payment.
      showStatus(
        'Already paid? Show your Clover receipt and order at the truck. Staff will verify payment before cooking. Check your receipt before paying again.',
        '¿Ya pagaste? Muestra tu recibo de Clover y tu pedido en el camión. Verificaremos el pago antes de cocinar. Revisa tu recibo antes de volver a pagar.',
      )
    } else if (attempt && (result === 'return' || attempt.verifying)) {
      save({ ...attempt, verifying: true })
      void verify()
    } else if (result === 'return') {
      showStatus(
        'Check your Clover receipt to confirm payment before ordering again.',
        'Revisa tu recibo de Clover para confirmar el pago antes de volver a pedir.',
      )
    } else if (result === 'failed' || result === 'cancelled') {
      save()
      showStatus(
        'Checkout was not completed. You can review your order and try again.',
        'El pago no se completó. Puedes revisar tu pedido e intentarlo de nuevo.',
      )
    } else if (attempt) {
      void verify(false)
    }
  } catch {
    /* The checkout step checks session storage before redirecting. */
  }

  function updateButton() {
    pay.disabled = !ready || busy || !accept.checked
  }
  accept.onchange = updateButton
  document.querySelector<HTMLButtonElement>('#edit-order')!.onclick = () =>
    dialog.close()
  dialog.onclick = (event) => {
    if (event.target === dialog) dialog.close()
  }

  form.onsubmit = async (event) => {
    event.preventDefault()
    if (pay.disabled || !accept.checked || !cart.size) return
    busy = true
    updateButton()
    info.textContent = tr(
      'Opening secure checkout…',
      'Abriendo el pago seguro…',
    )
    const currentVersion = version
    const items = [...cart]
    const receiptOnly = !receiptPickup.hidden
    try {
      const data = await request({
        ...Object.fromEntries(new FormData(form)),
        items,
        notes: notes.value.trim(),
        language,
        receiptOnly,
        accepted: accept.checked,
        subtotal: items.reduce(
          (total, [id, qty]) =>
            total + Math.round(getDish(id).price * 100) * qty,
          0,
        ),
      })
      if (
        currentVersion !== version ||
        !accept.checked ||
        !dialog.open ||
        JSON.stringify([...cart]) !== JSON.stringify(items)
      )
        return
      const url = new URL(data.url)
      if (
        url.protocol !== 'https:' ||
        !url.hostname.endsWith('.clover.com') ||
        receiptOnly !== (data.receiptOnly === true) ||
        (!receiptOnly && !/^[a-f0-9]{64}$/.test(data.ref))
      )
        throw new Error()
      sessionStorage.removeItem('rz-receipt')
      save({
        ref: receiptOnly ? '' : data.ref,
        receiptOnly,
        items: JSON.stringify(items),
        notes: notes.value,
        sandbox,
        verifying: false,
      })
      checkout.disabled = true
      dialog.close()
      location.assign(url.href)
    } catch (error) {
      info.textContent =
        error instanceof Error && error.message === '400'
          ? tr(
              'Check your contact details and quantities. If prices changed, reload to review your order.',
              'Verifica tus datos y las cantidades. Si cambiaron los precios, recarga la página para revisar tu pedido.',
            )
          : unavailable()
    } finally {
      busy = false
      updateButton()
    }
  }

  return async function showPayment() {
    if (attempt?.verifying) return
    if (attempt && (attempt.receiptOnly || !refresh.hidden)) {
      const proceed = window.confirm(
        tr(
          'Your last payment is unconfirmed. Have you checked that you were not charged?',
          'Tu último pago sigue sin confirmarse. ¿Verificaste que no se realizó el cobro?',
        ),
      )
      if (!proceed) return
    }
    const currentVersion = ++version
    kitchenEmail.hidden = true
    receiptPickup.hidden = true
    accept.checked = ready = false
    updateButton()
    info.textContent = tr(
      'Checking availability…',
      'Verificando disponibilidad…',
    )
    dialog.showModal()
    dialog.scrollTop = 0
    try {
      const config = await request()
      if (version !== currentVersion) return
      if (config.available !== true) throw new Error()
      sandbox = config.sandbox === true
      receiptPickup.hidden = config.receiptOnly !== true
      kitchenEmail.hidden = config.kitchenEmail !== true
      info.textContent = sandbox
        ? tr(
            'Test mode · No real charges',
            'Modo de prueba · Sin cobros reales',
          )
        : ''
      ready = true
      updateButton()
    } catch {
      info.textContent = unavailable()
    }
  }
}
