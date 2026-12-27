import { portrait } from './chef'
import { gsap } from 'gsap'
import { anchors, inventory } from './assets.json'
import { icon } from './icons'
import { featured } from './menu'
import { copy, translatedAttr } from './language'

const [fx, fy, fw, fh] = anchors.frame
const [ox, oy, ow, oh] = anchors.opening
const rect = (x: number, y: number, w: number, h: number) =>
  `left:${100 * x}%;top:${100 * y}%;width:${100 * w}%;height:${100 * h}%`

export const greeting = `<em class="greeting-title" lang="es">El senor de las hamburgesas</em> ${copy('is here!', '¡Ya llegó!')} ${copy('How can I help you?', '¿En qué te ayudo?')}`
export const logo =
  '<img class="logo" src="/assets/logo.webp" alt="Red Zone Burger">'
export const scene = `
  <div class="street"></div>
  <div class="splash">${logo}</div>
  <div class="closeup"></div>
  <div class="camera">
    <div class="vehicle" style="${rect(-fx / fw, -fy / fh, 1 / fw, 1 / fh)}">
      <div class="headlight"></div>
      <svg class="accent brakes" aria-hidden="true" viewBox="0 0 90 90">
        <path d="M16 59l38 6M14 23l40 25M56 7l13 29"/>
      </svg>
      <img class="body" src="/assets/truck.webp" alt="">
      ${anchors.wheels.map(([x, y], i) => `<div class="wheel" style="${rect(x, y, inventory.wheel0.width / inventory.truck.width, inventory.wheel0.height / inventory.truck.height)}"><img alt="" src="/assets/wheel${i}.webp"></div>`).join('')}
    </div>
    <div class="frame">
      <div class="opening" style="${rect((ox - fx) / fw, (oy - fy) / fh, ow / fw, oh / fh)}">
        <div class="chef" style="bottom:${100 * (1 - anchors.chefBaseline)}%">
          <svg class="accent smile" aria-hidden="true" viewBox="0 0 90 90">
            <path d="M16 72l38 -4M12 35l38 16M48 7l20 29"/>
          </svg>
          ${portrait('hero-outline', 'idle')}
          <div class="serve">
            <img src="/assets/serving.webp" alt="">
            <img alt="" class="plate" style="left:${anchors.plateCenter[0] * 100}%;bottom:${100 * (1 - anchors.plateCenter[1])}%">
          </div>
        </div>
        <div class="shutter"></div>
      </div>
      <div class="light"></div>
    </div>
    <div class="bubble">
      <svg viewBox="0 0 350 210" preserveAspectRatio="none" aria-hidden="true">
        <path d="M50 151 Q5 126 5 85 C5 -21 339 -29 345 87 Q350 179 171 179 Q123 179 94 169 Q74 192 16 201 Q41 183 50 151Z" fill="#fff7e8" stroke="#260c06" stroke-width="10" stroke-linejoin="round"/>
        <path d="M50 151 Q5 126 5 85 C5 -21 339 -29 345 87 Q350 179 171 179 Q123 179 94 169 Q74 192 16 201 Q41 183 50 151Z" fill="#fff7e8" stroke="#df150e" stroke-width="5" stroke-linejoin="round"/>
        <path d="M125 152q55 -9 109 -3l-28 3 12 3q-38 -2 -93 -3" fill="#e22310"/>
      </svg>
      <div class="message" role="status">${greeting}</div>
    </div>
  </div>
  <div class="picks">
    ${featured
      .map(
        (item) => `
    <div class="slot">
      <button class="pick" data-dish="${item.id}" aria-pressed="false">
        <img src="${item.photo}" alt="">
        <span>${copy(item.name, item.spanish)}<strong>$${item.price.toFixed(2)}</strong></span>
        <b aria-hidden="true" class="glint"></b><i>${icon('check')}</i>
      </button>
    </div>`,
      )
      .join('')}
  </div>
  <div class="pager">
    <button ${translatedAttr('aria-label', 'Previous dishes', 'Platos anteriores')}>${icon('left')}</button>
    <div class="pages"></div>
    <button ${translatedAttr('aria-label', 'Next dishes', 'Siguientes platos')}>${icon('right')}</button>
  </div>
  <div class="actions">
    <button class="button red" id="order-this">${copy('Order This', 'Pedir este plato')} ${icon('arrow')}</button>
    <a class="button" href="#menu">${copy('See Full Menu', 'Ver menú completo')} ${icon('arrow')}</a>
  </div>
  <button id="skip" hidden>${copy('Skip intro', 'Saltar introducción')} ${icon('skip')}</button>
`

export const motion = matchMedia('(prefers-reduced-motion: reduce)')
export const times = {
  drive: 0.43,
  brake: 1.77,
  push: 2.06,
  open: 2.84,
  chef: 3.48,
  greet: 3.96,
  food: 4.22,
  actions: 4.88,
}
const $ = (selector: string) => document.querySelector<HTMLElement>(selector)!

export function introController() {
  const stage = $('#home')
  const skip = $('#skip')
  const groups = [$('.picks'), $('.pager'), $('.actions'), $('header')]
  let fallback: number
  let timeline: gsap.core.Timeline | undefined
  function finish() {
    if (!timeline) return
    clearTimeout(fallback)
    timeline.kill()
    timeline = undefined
    const nodes = stage.querySelectorAll(
      '.camera,.accent,.glint,.street,.splash,.vehicle,.frame,.wheel img,.shutter,.chef,.bubble,.closeup,.slot,.actions,.pager',
    )
    gsap.set([...nodes, $('header')], {
      clearProps:
        'transform,transformOrigin,opacity,visibility,scale,translate,rotate',
    })
    groups.forEach((el) => (el.inert = false))
    if (skip === document.activeElement)
      $('.pick').focus({ preventScroll: true })
    skip.hidden = true
    stage.classList.remove('playing')
  }
  function play() {
    finish()
    if (motion.matches) return
    const { width: w, height: h } = stage.getBoundingClientRect()
    const frame = $('.camera').getBoundingClientRect()
    const portrait = h > w
    const width = Math.min(w * (portrait ? 0.95 : 0.84), h * 1.49)
    const height = (width * inventory.truck.height) / inventory.truck.width
    const distance = (w + width) / 2 + 0.04 * w
    const parked = {
      x: (w - width) / 2 + fx * width - frame.x,
      y:
        (portrait ? 0.808 : 0.855) * h -
        (anchors.ground - fy) * height -
        frame.y,
      scaleX: (width * fw) / frame.width,
      scaleY: (height * fh) / frame.height,
    }
    stage.style.setProperty(
      '--wheel-scale',
      String(parked.scaleX / parked.scaleY),
    )
    // The service opening can change aspect ratio for portrait screens. Keep the
    // surrounding chassis proportional until it disappears behind the close-up.
    const chassis = $('.vehicle')
    const scaleBody = gsap.quickSetter(chassis, 'scaleY')
    const scaleFrame = gsap.quickSetter($('.frame'), 'scaleY')
    const ratio = parked.scaleY / parked.scaleX
    const rotation =
      ((-distance / (width * anchors.tireRadius)) * 180) / Math.PI
    const t = times
    const tl = (timeline = gsap.timeline({ paused: true, onComplete: finish }))
    try {
      stage.classList.add('playing')
      groups.forEach((el) => (el.inert = true))
      skip.hidden = false
      function accent(selector: string, at: number) {
        tl.fromTo(
          selector,
          { autoAlpha: 0, scale: 0.25 },
          { autoAlpha: 1, scale: 1, duration: 0.16, ease: 'back.out(2)' },
          at,
        ).to(selector, { autoAlpha: 0, scale: 1.15, duration: 0.15 }, at + 0.32)
      }
      accent('.brakes', t.brake - 0.08)
      accent('.smile', t.chef + 0.29)
      tl.set(
        '.camera',
        { ...parked, x: parked.x + distance, transformOrigin: '0 0' },
        0,
      )
        .set('.frame', { transformOrigin: '50% 50%' }, 0)
        .set(
          '.vehicle',
          {
            autoAlpha: 1,
            transformOrigin: `${(fx + fw / 2) * 100}% ${(fy + fh / 2) * 100}%`,
          },
          0,
        )
        .set('.closeup', { opacity: 0, scale: 1.06 }, 0)
        .fromTo(
          '.splash',
          { autoAlpha: 0, scale: 0.84 },
          { autoAlpha: 1, scale: 1, duration: 0.25 },
          0,
        )
        .to('.splash', { autoAlpha: 0, scale: 1.1, duration: 0.27 }, 0.49)
        .to(
          '.camera',
          { x: parked.x, duration: t.brake - t.drive, ease: 'power1.out' },
          t.drive,
        )
        .to(
          '.wheel img',
          { rotation, duration: t.brake - t.drive, ease: 'power1.out' },
          t.drive,
        )
        .to(
          '.camera',
          {
            y: parked.y + height * 0.014,
            rotation: -0.45,
            duration: 0.12,
            yoyo: true,
            repeat: 1,
          },
          t.brake - 0.08,
        )
        .to(
          '.camera',
          {
            x: 0,
            y: 0,
            scaleX: 1,
            scaleY: 1,
            duration: 0.78,
            ease: 'power2.inOut',
            onUpdate() {
              const k = this.ratio
              const correction =
                (ratio * (parked.scaleX + (1 - parked.scaleX) * k)) /
                (parked.scaleY + (1 - parked.scaleY) * k)
              scaleBody(correction)
              const mix = gsap.utils.clamp(0, 1, (k - 0.4) / 0.6)
              scaleFrame(
                correction + (1 - correction) * mix * mix * (3 - 2 * mix),
              )
            },
          },
          t.push,
        )
        .to(
          '.street',
          { scale: 1.2, duration: 0.78, ease: 'power2.inOut' },
          t.push,
        )
        .to('.closeup', { opacity: 1, duration: 0.21 }, t.push + 0.32)
        .to(
          '.closeup',
          { scale: 1, duration: 0.38, ease: 'power1.out' },
          t.push + 0.4,
        )
        .to('.vehicle', { autoAlpha: 0, duration: 0.23 }, t.push + 0.39)
        .fromTo(
          '.shutter',
          { yPercent: 0 },
          {
            yPercent: -101 * anchors.shutterTravel,
            duration: 0.72,
            ease: 'power2.inOut',
          },
          t.open,
        )
        .from(
          '.chef',
          { yPercent: 103, duration: 0.56, ease: 'back.out(1.12)' },
          t.chef,
        )
        .from(
          '.bubble',
          {
            scale: 0,
            opacity: 0,
            transformOrigin: '15% 90%',
            duration: 0.35,
            ease: 'back.out(1.75)',
          },
          t.greet,
        )
        .from(
          '.slot',
          {
            xPercent: (i) => (i < 4 ? -115 : 115),
            opacity: 0,
            duration: 0.35,
            ease: 'power2.out',
            stagger: 0.06,
          },
          t.food,
        )
        .fromTo(
          '.glint',
          { autoAlpha: 0, scale: 0, rotation: -40 },
          {
            autoAlpha: 1,
            scale: 1,
            rotation: 0,
            duration: 0.15,
            stagger: { each: 0.06, repeat: 1, yoyo: true },
          },
          t.food + 0.19,
        )
        .from('header', { yPercent: -110, duration: 0.36 }, t.actions - 0.13)
        .from(
          '#home .actions,.pager',
          { y: 40, opacity: 0, duration: 0.32 },
          t.actions,
        )
      fallback = window.setTimeout(finish, 7200)
      tl.play(0)
    } catch (e) {
      finish()
      console.warn('Opening directly on the serving window', e)
    }
  }
  skip.onclick = finish
  motion.addEventListener('change', finish)
  window.addEventListener('resize', finish)
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && timeline) finish()
  })
  return { play, finish }
}
