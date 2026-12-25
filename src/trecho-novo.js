import React from 'react'
import { datasDoCartao } from './recentes.js'
import { TESTE, anotarVisto, vistoEm } from './visita.js'

// Entrou dado desde a última vez que este gráfico foi visto: a linha já aparece
// pronta e só o pedaço novo se desenha, com um brilho curto.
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

function desenhar(card, novos) {
  const svg = card.querySelector('svg[data-graf]')
  if (!svg) return
  const planos = []
  for (const p of linhasDe(svg)) {
    const P = vertices(p.getAttribute('d')), n = Math.min(novos, P.length - 1)
    if (n < 1) continue
    const total = medida(P), fim = P.slice(-n - 1)
    if (total) planos.push({ p, f: medida(fim) / total, fim })
  }
  if (!planos.length) return
  svg.getAnimations({ subtree: true }).forEach(a => { if (a instanceof CSSAnimation && a.effect.target.tagName === 'path') a.finish() })
  for (const { p, f, fim } of planos) {
    p.setAttribute('pathLength', 1)
    const tempo = { duration: 1100, delay: 350, easing: 'cubic-bezier(.4, 0, .2, 1)', fill: 'backwards' }
    p.animate([{ strokeDasharray: '1', strokeDashoffset: f }, { strokeDasharray: '1', strokeDashoffset: 0 }], tempo)
    const b = document.createElementNS(NS, 'path')
    b.setAttribute('class', 'ms-fantasma')
    b.setAttribute('d', fim.map((q, i) => `${i ? 'L' : 'M'}${q[0]},${q[1]}`).join(''))
    b.setAttribute('pathLength', 1)
    b.style.cssText = `fill:none;stroke:${getComputedStyle(p).stroke};stroke-width:11;stroke-linecap:round;stroke-linejoin:round;pointer-events:none;animation:none`
    p.after(b)
    b.animate([
      { strokeDasharray: '1', strokeDashoffset: 1, strokeOpacity: 0 },
      { strokeDasharray: '1', strokeDashoffset: 0, strokeOpacity: .38, offset: .42 },
      { strokeDasharray: '1', strokeDashoffset: 0, strokeOpacity: 0 },
    ], { duration: 2600, delay: 350, fill: 'both' }).finished.catch(() => {}).then(() => b.remove())
  }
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
      // depois de o cartão surgir, no quadro em que as linhas começariam a entrar
      requestAnimationFrame(() => requestAnimationFrame(() => target.isConnected && desenhar(target, novos)))
    }), { threshold: .25 })
    espera.forEach((_, card) => io.observe(card))
    return () => io.disconnect()
  }, [aba, dados])
}
