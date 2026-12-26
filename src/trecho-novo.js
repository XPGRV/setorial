import React from 'react'
import { datasDoCartao } from './recentes.js'
import { TESTE, anotarVisto, vistoEm } from './visita.js'

// Entrou dado desde a última vez que este gráfico foi visto: as linhas entram
// normalmente e, quando o traço chega ao pedaço novo, ele acende por um instante.
const calmo = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const NS = 'http://www.w3.org/2000/svg'

const vertices = d => (/^[ML\d\s.,-]+$/i.test(d) ? [...d.matchAll(/(-?[\d.]+)[ ,](-?[\d.]+)/g)].map(m => [+m[1], +m[2]]) : [])
const medida = P => { let t = 0; for (let i = 1; i < P.length; i++) t += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); return t }

function linhasDe(svg) {
  const anos = svg.hasAttribute('data-anos')
  const todas = [...svg.querySelectorAll('path[fill=none][stroke]')].filter(p => p.getAttribute('stroke') !== 'transparent' && !p.hasAttribute('stroke-dasharray') && !p.closest('.ms-cursor, .ms-fantasma, defs') && p.getAttribute('d'))
  if (!anos) return todas
  const ano = Math.max(...todas.map(p => +p.closest('[data-ano]')?.dataset.ano || 0))
  return todas.filter(p => +p.closest('[data-ano]')?.dataset.ano === ano)
}

// o número grande acende junto com a ponta da linha
function acender(card, atraso) {
  card.querySelectorAll(':scope > .card-head :is(.card-value, .rental-latest-item b)').forEach(el => {
    const luz = card.hasAttribute('data-destaque') ? 'color-mix(in oklab, var(--c) 62%, #fff)' : 'var(--c)'
    const fixo = { backgroundImage: `linear-gradient(105deg, currentColor 40%, ${luz} 50%, currentColor 60%)`, backgroundSize: '300% 100%', backgroundClip: 'text' }
    const a = el.animate([{ ...fixo, backgroundPosition: '100% 0' }, { ...fixo, backgroundPosition: '0% 0' }], { duration: 1300, delay: atraso, easing: 'ease-in-out', fill: 'both' })
    // direto no elemento: há cabeçalhos em que a cor do número é travada no CSS
    el.style.webkitTextFillColor = 'transparent'
    // mexeu no gráfico: o número volta ao normal na hora
    const sair = () => a.finish()
    card.addEventListener('click', sair, { capture: true, once: true })
    a.finished.catch(() => {}).then(() => { el.style.webkitTextFillColor = ''; a.cancel(); card.removeEventListener('click', sair, true) })
  })
}

function desenhar(card, novos) {
  const svg = card.querySelector('svg[data-graf]')
  if (!svg) return acender(card, 300)
  const planos = []
  for (const p of linhasDe(svg)) {
    const P = vertices(p.getAttribute('d')), n = Math.min(novos, P.length - 1)
    if (n < 1) continue
    const total = medida(P), fim = P.slice(-n - 1)
    if (total) planos.push({ p, f: medida(fim) / total, fim })
  }
  let chega = planos.length ? 0 : 700
  for (const { p, f, fim } of planos) {
    const b = document.createElementNS(NS, 'path')
    b.setAttribute('class', 'ms-fantasma')
    b.setAttribute('d', fim.map((q, i) => `${i ? 'L' : 'M'}${q[0]},${q[1]}`).join(''))
    b.setAttribute('pathLength', 1)
    b.style.cssText = `fill:none;stroke:${getComputedStyle(p).stroke};stroke-width:11;stroke-linecap:round;stroke-linejoin:round;pointer-events:none;animation:none`
    p.after(b)
    const a = brilhar(b, p, f, fim)
    chega = Math.max(chega, a.falta || 0)
    // mexeu no gráfico: o brilho não fica para trás
    const sair = () => a.finish()
    card.addEventListener('click', sair, { capture: true, once: true })
    a.finished.catch(() => {}).then(() => { b.remove(); card.removeEventListener('click', sair, true) })
  }
  acender(card, chega)
}

// andamento da entrada das linhas: cubic-bezier(.4, 0, .2, 1), a de rx-draw em reactive.css
const bez = (t, a, b) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3
const achar = (alvo, fn) => { let i = 0, f = 1; for (let k = 0; k < 30; k++) { const m = (i + f) / 2; fn(m) < alvo ? i = m : f = m } return (i + f) / 2 }
const traco = x => bez(achar(x, t => bez(t, .4, .2)), 0, 1)

const FICA = 500, APAGA = 1300
function brilhar(b, p, f, fim) {
  const on = o => ({ strokeDasharray: '1', strokeOpacity: .42, strokeDashoffset: o }), off = o => ({ ...on(o), strokeOpacity: 0 })
  const entra = p.getAnimations().find(a => a instanceof CSSAnimation && /^(rx|bm-line)-draw$/.test(a.animationName) && a.playState !== 'finished')
  if (entra) {
    // a entrada em recorte (bm-line-draw) anda na largura, a outra no comprimento
    if (entra.animationName === 'bm-line-draw') { const c = p.getBBox(); f = c.width ? (fim.at(-1)[0] - fim[0][0]) / c.width : f }
    const { duration: D, delay } = entra.effect.getTiming(), ritmo = entra.playbackRate, chega = achar(1 - f, traco) * D
    if ((entra.currentTime || 0) < delay + chega) {
      const total = D + (FICA + APAGA) * ritmo, N = 12
      const passos = Array.from({ length: N + 1 }, (_, i) => {
        const t = chega + (D - chega) * i / N
        return { ...on(i === N ? 0 : Math.min(1, Math.max(0, (1 - traco(t / D)) / f))), offset: t / total }
      })
      const a = b.animate([{ ...off(1), offset: 0 }, { ...off(1), offset: chega / total }, ...passos, { ...on(0), offset: (D + FICA * ritmo) / total }, { ...off(0), offset: 1 }], { duration: total, delay, fill: 'both' })
      a.playbackRate = ritmo
      a.currentTime = entra.currentTime
      a.falta = (delay + chega - (entra.currentTime || 0)) / ritmo
      return a
    }
  }
  // a linha já estava desenhada: só o brilho passa por ela
  return b.animate([off(1), { ...on(1), offset: .01 }, { ...on(0), offset: .28 }, { ...on(0), offset: .5 }, off(0)], { duration: 2400, fill: 'both' })
}

const jaFoi = new Set() // uma vez por abertura do site
export function useTrechoNovo(aba, dados) {
  React.useEffect(() => {
    const espera = new Map()
    document.querySelectorAll('#conteudo .card[data-card-id]').forEach(card => {
      const id = card.dataset.cardId, datas = datasDoCartao(id, dados)
      if (!datas?.length || (jaFoi.has(id) && !TESTE)) return
      const visto = TESTE ? datas.at(-3) : vistoEm(id), novos = visto ? datas.filter(d => d > visto).length : 0
      if (novos && !calmo()) espera.set(card, [novos, datas.at(-1)])
      else { jaFoi.add(id); anotarVisto(id, datas.at(-1)) }
    })
    if (!espera.size) return
    const io = new IntersectionObserver(es => es.forEach(({ isIntersecting, target }) => {
      if (!isIntersecting) return
      io.unobserve(target)
      const [novos, data] = espera.get(target)
      jaFoi.add(target.dataset.cardId); anotarVisto(target.dataset.cardId, data)
      // depois de o cartão surgir, quando as linhas começam a entrar
      const quando = () => target.isConnected && (target.hasAttribute('data-surgindo') ? requestAnimationFrame(quando) : desenhar(target, novos))
      requestAnimationFrame(() => requestAnimationFrame(quando))
    }), { threshold: .25 })
    espera.forEach((_, card) => io.observe(card))
    return () => io.disconnect()
  }, [aba, dados])
}
