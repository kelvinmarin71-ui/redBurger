import { gsap } from 'gsap'
import { anchors } from './assets.json'
import { motion } from './scene'

export type Page = '#home' | '#menu' | '#truck' | '#order'
const get = (selector: string) => document.querySelector<HTMLElement>(selector)!
const ease = gsap.parseEase('power1.inOut')
const ramp = (x: number, from: number, to: number) =>
  ease(Math.min(1, Math.max(0, (x - from) / (to - from))))
const mix = (a: number, b: number, p: number) => a + (b - a) * p

// The two transforms share the same truck corner. The rear is perpendicular
// to the service side, so both faces are readable at the midpoint.
export function truckTurn() {
  const stage = get('.turntable'),
    rear = get('#menu'),
    side = get('.turn-side')
  const tires = stage.querySelectorAll<HTMLElement>('.tread')
  const shadow = get('.turn-shadow'),
    street = get('.turn-street')
  const home = get('#home'),
    truck = get('#truck')
  const camera = get('.camera'),
    wrap = get('.closeup'),
    shutter = get('.shutter')
  const controls = Array.from(
    home.querySelectorAll<HTMLElement>('.bubble,.picks,.pager,.actions'),
  )
  const progress = { value: 0 }
  let turn: gsap.core.Tween | undefined
  let current: Page = '#home'
  let origin: Page = '#home'
  const reset = () => {
    turn?.kill()
    turn = undefined
    stage.style.removeProperty('perspective')
    stage.style.removeProperty('perspective-origin')
    stage.classList.remove('turning')
    home.classList.remove('turning')
    for (const el of [
      stage,
      side,
      shadow,
      street,
      rear,
      truck,
      camera,
      wrap,
      shutter,
      ...controls,
    ]) {
      el.style.removeProperty('transform')
      el.style.removeProperty('opacity')
    }
    for (const id of ['#home', '#menu', '#truck', '#order']) {
      get(id).hidden = id !== current
      get(id).inert = id !== current
    }
    stage.hidden = current !== '#menu'
  }
  function show(page: Page, animate = true) {
    const previous = current
    current = page
    if (
      !animate ||
      motion.matches ||
      previous === page ||
      previous === '#order' ||
      page === '#order' ||
      (previous !== '#menu' && page !== '#menu')
    ) {
      reset()
      return
    }
    const toMenu = page === '#menu'
    const from = toMenu ? previous : page
    if (turn && origin === from && turn.progress() > 0) {
      turn.reversed(!toMenu)
      return
    }
    if (turn) reset()
    origin = from
    const isHome = origin === '#home'
    stage.hidden = rear.hidden = false
    home.hidden = !isHome
    truck.hidden = isHome
    home.inert = truck.inert = rear.inert = true
    stage.classList.add('turning')
    home.classList.add('turning')
    const w = stage.clientWidth,
      h = stage.clientHeight
    const roof = get('header').offsetHeight
    const cy = (h + roof) / 2
    const screen = get(isHome ? '.camera' : '#truck > img')
    const start = screen.getBoundingClientRect()
    const [fx, fy, fw, fh] = isHome ? anchors.frame : [0, 0, 1, 1]
    const length = Math.min(w * (h > w ? 0.94 : 0.83), (h - roof) * 1.62)
    const endW = rear.offsetWidth,
      endH = rear.offsetHeight
    const finalX = rear.offsetLeft + endW * 0.095,
      finalY = rear.offsetTop + endH * 0.53
    const offsetX = rear.offsetLeft,
      offsetY = rear.offsetTop
    const perspective = Math.max(w, h) * 2.65
    stage.style.perspective = perspective + 'px'
    stage.style.perspectiveOrigin = `50% ${cy}px`
    // Face origins match the vertical edges on the supplied artwork.
    const render = () => {
      const p = progress.value
      const pull = ramp(p, 0, 0.3)
      const angle = ramp(p, 0.27, 0.84) * 90
      const radians = (angle * Math.PI) / 180
      const zoom = ramp(p, 0.64, 1)
      const fit = 1 - 0.1 * Math.sin(2 * radians)
      const sw = mix(length * fit, Math.max(length, 1.9 * endH), zoom)
      const sh = sw / 2
      const rw = mix(sw * 0.59, endW, zoom)
      const rh = mix(sh * 0.895, endH, zoom)
      const x = mix(
        w / 2 +
          (sw * 0.968 * Math.cos(radians) - rw * 0.81 * Math.sin(radians)) / 2,
        finalX,
        zoom,
      )
      const y = mix(Math.max(cy, h * 0.81 - sh * 0.49), finalY, zoom)
      const left = x - sw * 0.968,
        top = y - sh * 0.485
      const width = mix(start.width, sw * fw, pull)
      const height = mix(
        mix(start.height, sh * fh, pull),
        (width * fh) / (fw * 2),
        ramp(p, 0.04, 0.2),
      )
      const tx = mix(start.x, left + fx * sw, pull),
        ty =
          mix(start.y + start.height / 2, top + (fy + fh / 2) * sh, pull) -
          height / 2
      const cover = ramp(p, 0.12, 0.25)
      const ui = 1 - ramp(p, 0, 0.13)
      if (isHome) {
        for (const el of controls) el.style.opacity = String(ui)
        shutter.style.transform = `translateY(${-102 * (1 - ramp(p, 0, 0.19))}%)`
        camera.style.transform = `translate(${tx - start.x}px,${ty - start.y}px) scale(${width / start.width},${height / start.height})`
        camera.style.opacity = String(1 - ramp(p, 0.246, 0.275))
        wrap.style.opacity = String(1 - cover)
      } else {
        truck.style.opacity = String(1 - cover)
      }
      // Pull back from the same shutter coordinates as the arrival sequence.
      const sx = width / fw,
        sy = height / fh
      const sideX = p < 0.3 ? tx + (0.968 - fx) * sx : x
      const sideY = p < 0.3 ? ty + (0.485 - fy) * sy : y
      side.style.transform = `translate3d(${sideX}px,${sideY}px,0) rotateY(${-angle}deg) scale(${sx / 1774},${sy / 887}) translate(-96.8%,-48.5%)`
      side.style.opacity = String(1 - ramp(p, 0.715, 0.815))
      side.style.setProperty('--shade', String(0.52 * Math.sin(radians)))
      rear.style.transform = `translate3d(${x - offsetX}px,${y - offsetY}px,0) rotateY(${90 - angle}deg) scale(${rw / endW},${rh / endH}) translate(-9.5%,-53%)`
      rear.style.opacity = String(ramp(p, 0.29, 0.37))
      rear.style.setProperty('--shade', String(0.54 * (1 - Math.sin(radians))))
      // Place the two rear tires at opposite ends of the same axle. The side
      // sprite covers the nearer hub until the back of the truck comes into view.
      const wheelX = sw * (0.968 - anchors.wheels[1][0])
      const wheelY = sh * (anchors.wheels[1][1] - 0.485)
      const radius = sw * anchors.tireRadius
      const depth = rw * 0.135
      const tireWidth =
        radius * 1.92 * Math.cos(radians) + depth * Math.sin(radians)
      tires.forEach((tire, i) => {
        const along = depth * 0.5 + i * (rw * 0.81 - depth)
        const dx = along * Math.sin(radians) - wheelX * Math.cos(radians)
        const dz = -along * Math.cos(radians) - wheelX * Math.sin(radians)
        tire.style.transform = `translate3d(${x + dx}px,${y + wheelY}px,${dz}px) scale(${tireWidth / 100},${(radius * 1.96) / 100}) translate(-50%,-50%)`
        tire.style.opacity = String(ramp(p, 0.31, 0.42))
      })
      shadow.style.transform = `translate(-50%,${y + sh * 0.43}px) scaleX(${fit})`
      shadow.style.opacity = String(1 - ramp(p, 0.8, 1))
      street.style.transform = `scale(${1.04 + (1 - pull) * 0.2 + zoom * 0.2}) translateX(${2 - angle / 22.5}%)`
    }
    progress.value = toMenu ? 0 : 1
    turn = gsap.fromTo(
      progress,
      { value: 0 },
      {
        value: 1,
        paused: true,
        duration: 1.72,
        ease: 'none',
        onUpdate: render,
        onComplete: reset,
        onReverseComplete: reset,
      },
    )
    turn.progress(toMenu ? 0 : 1, true)
    render()
    if (toMenu) turn.play()
    else turn.reverse()
  }
  window.addEventListener('resize', () => {
    if (turn) reset()
  })
  motion.addEventListener('change', () => {
    if (turn) reset()
  })
  return {
    show,
    get page() {
      return current
    },
    get busy() {
      return !!turn
    },
  }
}

// Let a scrollable board consume the gesture before allowing a return turn.
// A trackpad's trailing events must never turn the truck a second time.
export function bindScroll(
  view: ReturnType<typeof truckTurn>,
  go: (page: Page) => void,
) {
  const board = get('.items')
  const truck = get('#truck')
  const modalOpen = () => document.querySelector('dialog[open]') !== null
  // Ignore a few pixels of momentum within the board's top padding.
  const atTop = () => board.scrollTop <= 10
  let last = 0,
    amount = 0,
    locked = false
  function canTurn(delta: number) {
    if (view.page === '#order' || modalOpen() || view.busy || !delta)
      return false
    if (view.page === '#truck' && truck.scrollHeight > truck.clientHeight)
      return false
    if (view.page === '#menu') return delta < 0 && atTop()
    return delta > 0
  }
  const flip = () => go(view.page === '#menu' ? '#home' : '#menu')
  window.addEventListener(
    'wheel',
    (event) => {
      if (
        event.ctrlKey ||
        Math.abs(event.deltaX) > Math.abs(event.deltaY) ||
        modalOpen()
      )
        return
      const now = performance.now()
      if (now - last > 180) {
        locked = false
        amount = 0
      }
      last = now
      const dy =
        event.deltaY *
        (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerHeight : 1)
      if (!canTurn(dy)) {
        if (view.busy || (view.page === '#menu' && !atTop())) locked = true
        return
      }
      if (locked) return
      if (Math.sign(amount) !== Math.sign(dy)) amount = 0
      amount += dy
      if (Math.abs(amount) >= 25) {
        locked = true
        flip()
      }
    },
    { passive: true },
  )
  let touch: Touch | undefined
  window.addEventListener(
    'touchstart',
    (e) => {
      touch =
        e.touches.length === 1 &&
        !modalOpen() &&
        !view.busy &&
        (view.page !== '#menu' || atTop())
          ? e.touches[0]
          : undefined
    },
    { passive: true },
  )
  window.addEventListener('touchcancel', () => (touch = undefined))
  window.addEventListener(
    'touchend',
    (e) => {
      const start = touch
      touch = undefined
      if (!start) return
      const end = e.changedTouches[0]
      const dy = start.clientY - end.clientY,
        dx = start.clientX - end.clientX
      if (Math.abs(dy) > Math.max(48, Math.abs(dx) * 1.4) && canTurn(dy)) flip()
    },
    { passive: true },
  )
  window.addEventListener('keydown', (event) => {
    if (
      event.defaultPrevented ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.repeat
    )
      return
    const delta = event.key === 'PageDown' ? 1 : event.key === 'PageUp' ? -1 : 0
    if (canTurn(delta)) {
      event.preventDefault()
      flip()
    }
  })
}
