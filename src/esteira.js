import React from 'react'
import { calmo } from './grafico.jsx'

// Esteira 3D dos dados mais recentes: uma roda da qual só se vê a frente. Os
// cartões passam grandes no meio, fazem a curva na ponta, por trás do vizinho, e
// somem ali; quem está atrás não aparece. De frente eles ficam retos: só viram, e
// pouco, ao chegar na ponta. Com o cursor (ou o foco) em um deles, a esteira freia. Dá para arrastar.

const LARGO = 244, PASSO = 258 // largura do cartão, e com o vão
const RITMO = 38 // px por segundo
const GIRO = 16 // graus que o cartão vira ao chegar na ponta
const VIRA = [.5, 1.25] // ângulo (radianos) em que começa a virar e já virou
const RECUO = .24 // quanto encolhe até sumir na ponta
const SOME = [.95, 1.5] // ângulo (radianos) em que começa a sumir e já sumiu
const EMBALO = 560 // entra correndo e assenta com o primeiro cartão no centro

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
  const copias = modo === 'gira' && larg ? (n < 4 ? 2 : 1) : 1
  const total = n * copias

  React.useLayoutEffect(() => {
    if (modo !== 'gira' || !larg) return
    const lista = ref.current, itens = [...lista.children]
    // a curva termina rente às bordas; os cartões não se cobrem no meio e a roda
    // é grande o bastante para cada um sumir de um lado antes de entrar do outro
    const raio = Math.max((larg - LARGO * (1 - RECUO)) / 2, 330)
    const vao = raio * Math.max(Math.asin(PASSO / raio), 2 * SOME[1] / total), T = vao * total
    lista.toggleAttribute('data-vaza', raio > larg / 2 - 60)
    let pos = lista._pos ?? -EMBALO * .52, vel = lista._pos == null ? EMBALO : 0
    let quadro = 0, antes = 0, visivel = false, sobre = null, foco = null, arrasto = null, alvo = null, solto = 0
    const frente = itens.map(() => 0)

    const pintar = () => {
      lista._pos = pos
      itens.forEach((li, k) => {
        const a = (volta(k * vao - pos + T / 2, T) - T / 2) / raio, f = frente[k]
        const some = Math.min(1, Math.max(0, (SOME[1] - Math.abs(a)) / (SOME[1] - SOME[0])))
        li.style.opacity = some.toFixed(3)
        li.style.pointerEvents = some < .3 ? 'none' : ''
        if (!some) return
        const v = Math.min(1, Math.max(0, (Math.abs(a) - VIRA[0]) / (VIRA[1] - VIRA[0]))), giro = Math.sign(a) * GIRO * v * v * (3 - 2 * v)
        const x = larg / 2 - LARGO / 2 + raio * Math.sin(a)
        li.style.transform = `translate3d(${x.toFixed(2)}px, 0, 0) scale(${(1 - RECUO * (1 - Math.cos(a)) + .03 * f).toFixed(4)}) perspective(900px) rotateY(${(giro * (1 - f)).toFixed(2)}deg)`
        li.style.zIndex = Math.round(100 - 60 * Math.abs(a))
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

    // pelo lado mais curto, até a frente
    const trazer = li => { alvo = pos + volta(itens.indexOf(li) * vao - pos + T / 2, T) - T / 2 }
    const cartao = e => e.target.closest?.('.ms-novas-lista > li')
    const entrar = e => { if (e.pointerType === 'mouse') sobre = cartao(e) || sobre }
    const sair = () => { sobre = null }
    const focar = e => {
      const li = cartao(e)
      if (!li || !e.target.matches(':focus-visible')) return
      foco = li
      trazer(li)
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
    const clicar = e => {
      if (solto && e.timeStamp - solto < 60) { e.preventDefault(); e.stopPropagation() }
    }
    const rodar = e => { if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) { e.preventDefault(); alvo = null; pos += e.deltaX } }
    const ouvir = [['pointerover', entrar], ['pointerleave', sair], ['focusin', focar], ['focusout', desfocar], ['pointerdown', pegar],
      ['pointermove', puxar], ['pointerup', largar], ['pointercancel', largar], ['click', clicar, true], ['wheel', rodar, { passive: false }]]
    ouvir.forEach(([t, f, o]) => lista.addEventListener(t, f, o))
    return () => {
      cancelAnimationFrame(quadro)
      io.disconnect()
      document.removeEventListener('visibilitychange', ligar)
      ouvir.forEach(([t, f, o]) => lista.removeEventListener(t, f, o))
      itens.forEach(li => { li.style.transform = li.style.zIndex = li.style.opacity = li.style.pointerEvents = '' })
    }
  }, [modo, larg, total])

  // entre a esteira e a grade, cada cartão vai de um lugar ao outro
  const fotos = React.useRef(null)
  const fotografar = () => { fotos.current = calmo() ? null : new Map([...ref.current.children].filter(li => !li.ariaHidden && li.style.opacity !== '0.000').map(li => [li.dataset.id, li.getBoundingClientRect()])) }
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
