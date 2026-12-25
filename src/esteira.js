import React from 'react'
import { calmo } from './grafico.jsx'

// Esteira 3D dos dados mais recentes: os cartões passam devagar por uma curva,
// de frente no meio e virando para trás nas pontas. Com o cursor (ou o foco) em
// um deles, a esteira freia e ele se vira de frente. Dá para arrastar e soltar.

const PASSO = 256 // largura do cartão mais o vão
const RITMO = 24 // px por segundo
const GIRO = 30, FUNDO = 130 // quanto as pontas viram (graus) e recuam (px)
const EMBALO = 560 // entra correndo e assenta com o primeiro cartão no centro
const SOBRA = 1.7 // cartões além da borda, para entrar e sair fora da vista

const volta = (v, t) => ((v % t) + t) % t

// Devolve [ref, modo, cópias]: 'gira', 'parada' (cabe tudo na largura) ou 'lista'
export function useEsteira(n, tudo) {
  const ref = React.useRef(null)
  const [larg, setLarg] = React.useState(0)
  const [quieto] = React.useState(calmo)
  React.useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const medir = () => setLarg(el.clientWidth)
    medir()
    const ro = new ResizeObserver(medir)
    ro.observe(el)
    return () => ro.disconnect()
  }, [n > 0])
  const modo = tudo ? 'tudo' : quieto ? 'lista' : n * PASSO - 12 <= larg ? 'parada' : 'gira'
  const copias = modo === 'gira' && larg ? Math.ceil((larg + 2 * SOBRA * PASSO) / (n * PASSO)) : 1
  const total = n * copias

  React.useLayoutEffect(() => {
    if (modo !== 'gira' || !larg) return
    const lista = ref.current, itens = [...lista.children], T = total * PASSO
    let pos = lista._pos ?? -(larg / 2 - PASSO / 2) - EMBALO * .52, vel = lista._pos == null ? EMBALO : 0
    let quadro = 0, antes = 0, visivel = false, sobre = null, foco = null, arrasto = null, alvo = null, solto = 0
    const frente = itens.map(() => 0)

    const pintar = () => {
      lista._pos = pos
      itens.forEach((li, k) => {
        const x = volta(k * PASSO - pos + SOBRA * PASSO, T) - SOBRA * PASSO
        const u = Math.max(-1.3, Math.min(1.3, (x + PASSO / 2 - 6 - larg / 2) / (Math.max(larg, 700) / 2)))
        const fora = x > larg + PASSO
        li.style.visibility = fora ? 'hidden' : ''
        if (fora) return
        const f = 1 - frente[k]
        li.style.transform = `translate3d(${x.toFixed(2)}px, 0, ${(-u * u * FUNDO * f).toFixed(2)}px) rotateY(${(u * GIRO * f).toFixed(2)}deg)`
        li.style.zIndex = Math.round(20 - Math.abs(u) * 10 + frente[k] * 20)
      })
    }
    const passo = agora => {
      const dt = Math.min(40, antes ? agora - antes : 16)
      antes = agora
      const k = 1 - Math.exp(-dt / 160)
      itens.forEach((li, i) => { frente[i] += ((li === (foco || sobre) && !arrasto ? 1 : 0) - frente[i]) * k })
      if (alvo != null) {
        const d = alvo - pos
        pos += d * (1 - Math.exp(-dt / 140))
        vel = 0
        if (Math.abs(d) < .3) alvo = null
      } else if (!arrasto) {
        // o embalo de um arrasto (ou da entrada) assenta no ritmo normal
        vel += ((sobre || foco ? 0 : RITMO) - vel) * (1 - Math.exp(-dt / (sobre || foco ? 220 : 520)))
        pos += vel * dt / 1000
      }
      pintar()
      quadro = requestAnimationFrame(passo)
    }
    const ligar = () => {
      const deve = visivel && !document.hidden
      if (deve && !quadro) { antes = 0; quadro = requestAnimationFrame(passo) }
      if (!deve && quadro) { cancelAnimationFrame(quadro); quadro = 0 }
    }
    const io = new IntersectionObserver(es => { visivel = es.at(-1).isIntersecting; ligar() })
    io.observe(lista)
    document.addEventListener('visibilitychange', ligar)
    pintar()

    const cartao = e => e.target.closest?.('.ms-novas-lista > li')
    const entrar = e => { if (e.pointerType === 'mouse') sobre = cartao(e) || sobre }
    const sair = () => { sobre = null }
    const focar = e => {
      const li = cartao(e)
      if (!li || !e.target.matches(':focus-visible')) return
      foco = li
      const x = volta(itens.indexOf(li) * PASSO - pos + SOBRA * PASSO, T) - SOBRA * PASSO
      alvo = pos + x - (larg / 2 - PASSO / 2)
    }
    const desfocar = () => { foco = null }
    const pegar = e => { if (e.button === 0) { arrasto = { x: e.clientX, x0: e.clientX, t: e.timeStamp, id: e.pointerId, moveu: false }; alvo = null } }
    const puxar = e => {
      if (!arrasto || e.pointerId !== arrasto.id) return
      if (!arrasto.moveu) {
        if (Math.abs(e.clientX - arrasto.x0) < 6) return
        arrasto.moveu = true; arrasto.x = e.clientX; arrasto.t = e.timeStamp
        lista.setPointerCapture(e.pointerId)
        lista.dataset.puxando = ''
        vel = 0
        return
      }
      const d = arrasto.x - e.clientX, dt = Math.max(1, e.timeStamp - arrasto.t)
      pos += d
      vel += (Math.max(-2600, Math.min(2600, d / dt * 1000)) - vel) * .4
      arrasto.x = e.clientX; arrasto.t = e.timeStamp
    }
    const largar = e => {
      if (!arrasto || e.pointerId !== arrasto.id) return
      if (arrasto.moveu) { solto = e.timeStamp; if (e.timeStamp - arrasto.t > 80) vel = 0; sobre = null }
      arrasto = null
      delete lista.dataset.puxando
    }
    // o fim de um arrasto não é um clique
    const clicar = e => { if (solto && e.timeStamp - solto < 60) { e.preventDefault(); e.stopPropagation() } }
    const rodar = e => { if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) { e.preventDefault(); alvo = null; pos += e.deltaX } }
    const ouvir = [['pointerover', entrar], ['pointerleave', sair], ['focusin', focar], ['focusout', desfocar], ['pointerdown', pegar],
      ['pointermove', puxar], ['pointerup', largar], ['pointercancel', largar], ['click', clicar, true], ['wheel', rodar, { passive: false }]]
    ouvir.forEach(([t, f, o]) => lista.addEventListener(t, f, o))
    return () => {
      cancelAnimationFrame(quadro)
      io.disconnect()
      document.removeEventListener('visibilitychange', ligar)
      ouvir.forEach(([t, f, o]) => lista.removeEventListener(t, f, o))
      itens.forEach(li => { li.style.transform = li.style.zIndex = li.style.visibility = '' })
    }
  }, [modo, larg, total])

  // entre a esteira e a grade, cada cartão vai de um lugar ao outro
  const fotos = React.useRef(null)
  const fotografar = () => { fotos.current = calmo() ? null : new Map([...ref.current.children].filter(li => !li.ariaHidden && li.style.visibility !== 'hidden').map(li => [li.dataset.id, li.getBoundingClientRect()])) }
  React.useLayoutEffect(() => {
    const f = fotos.current
    fotos.current = null
    if (!f) return
    // sem o recorte das pontas enquanto os cartões viajam
    const lista = ref.current
    lista.dataset.voando = ''
    const prazo = setTimeout(() => delete lista.dataset.voando, 560)
    for (const li of ref.current.children) {
      const a = f.get(li.dataset.id), b = li.getBoundingClientRect()
      const op = { duration: 520, easing: 'cubic-bezier(.3, .05, .12, 1)', fill: 'backwards' }
      if (a && !li.ariaHidden && a.right > 0 && a.left < window.innerWidth) li.animate({ translate: [`${a.left + a.width / 2 - b.left - b.width / 2}px ${a.top - b.top}px`, '0 0'] }, op)
      else li.animate({ opacity: [0, 1] }, { ...op, delay: 120 })
    }
    return () => { clearTimeout(prazo); delete lista.dataset.voando }
  }, [modo])
  return [ref, modo, copias, fotografar]
}
