import React from 'react'
import { tamanhoGrafico } from './tamanho-grafico.js'

// Leitura do cursor nos gráficos, separada do desenho.
//
// O ponto sob o mouse fica fora do estado do gráfico: quando ele muda, só a
// camada <Cursor> é refeita (linha, bolinhas e cartão de valores), e no máximo
// uma vez por quadro. As linhas, o eixo e a legenda não são recalculados.

let seq = 0

function criar() {
  const ouvintes = new Set()
  let quadro = 0, versao = 0
  const avisar = () => {
    quadro ||= requestAnimationFrame(() => { quadro = 0; versao++; ouvintes.forEach(f => f()) })
  }
  const c = {
    id: `g${++seq}`,
    valor: null, y: 0,
    definir: v => {
      const novo = typeof v === 'function' ? v(c.valor) : v
      if (novo !== c.valor) { c.valor = novo; avisar() }
    },
    definirY: v => {
      const novo = typeof v === 'function' ? v(c.y) : v
      if (novo !== c.y) { c.y = novo; avisar() }
    },
    ouvir: f => { ouvintes.add(f); return () => ouvintes.delete(f) },
    versao: () => versao,
    // propriedades do <svg>; `mede` libera a régua, para gráficos com eixo de datas.
    // Com um ano por linha, `fixo` é o ano isolado pela legenda (ou null): a régua
    // mede um ano só, e os desenhos de cada ano levam data-ano
    svg: (mede, fixo) => ({ 'data-graf': c.id, 'data-mede': mede ? '' : undefined, 'data-anos': fixo === undefined ? undefined : fixo ?? '' }),
  }
  return c
}

// Mudança na página causada só pela leitura do cursor (acontece a cada movimento
// do mouse): quem vigia a página pode ignorar
const LEITURA = '.hover-card, .ms-medida, .ms-medida-faixa, .ms-dica, .ms-regua-dica'
export const soLeitura = m => !!m.target.closest?.(`svg, ${LEITURA}`)
  || (m.type === 'childList' && [...m.addedNodes, ...m.removedNodes].every(n => n.nodeType === 1 && n.matches(LEITURA)))

export function useCursor() {
  const ref = React.useRef(null)
  ref.current ||= criar()
  return ref.current
}

export function Cursor({ de, children }) {
  React.useSyncExternalStore(de.ouvir, de.versao)
  React.useLayoutEffect(() => amaciar(de))
  return children(de.valor, de.y)
}

// ── Leitura macia ────────────────────────────────────────────────────────────
// Linha, bolinhas e quadro já nascem no ponto novo; aqui eles só saem do ponto
// anterior e escorregam até lá, em cerca de um décimo de segundo. A régua lê as
// posições na tela: com ela ligada, nada escorrega.
const RITMO = 34 // ms
const onde = new WeakMap() // elemento → última posição
const soltos = new Map() // elemento → quanto falta para chegar
const semMaciez = window.matchMedia('(prefers-reduced-motion: reduce), (hover: none), (max-width: 719px)')
let relogio = 0, antes = 0
const por = (el, [x, y]) => {
  if (el.tagName === 'DIV') el.style.translate = x || y ? `${x.toFixed(1)}px ${y.toFixed(1)}px` : ''
  else { el.style.setProperty('--ms-x', `${x.toFixed(2)}px`); el.style.setProperty('--ms-y', `${y.toFixed(2)}px`) }
}
function andar(agora) {
  const k = Math.exp(-Math.min(50, agora - antes) / RITMO)
  antes = agora
  for (const [el, d] of soltos) {
    d[0] *= k; d[1] *= k
    const fim = !el.isConnected || Math.abs(d[0]) + Math.abs(d[1]) < .4
    if (fim) { d[0] = d[1] = 0; soltos.delete(el) }
    por(el, d)
  }
  relogio = soltos.size ? requestAnimationFrame(andar) : 0
}
const n = (el, a) => parseFloat(el.getAttribute(a)) || 0
function lugar(el) {
  if (el.tagName === 'line') return [n(el, 'x1'), n(el, 'y1')]
  if (el.tagName === 'circle') return [n(el, 'cx'), n(el, 'cy')]
  const t = el.style.transform // o quadro fica de um lado ou do outro da linha
  return [el.offsetLeft + (t.includes('-100%') ? -el.offsetWidth - 16 : t.includes('16px') ? 16 : 0), el.offsetTop]
}
function amaciar(c) {
  const svg = document.querySelector(`#conteudo svg[data-graf="${c.id}"]`)
  if (!svg) return
  const seco = semMaciez.matches || c.valor == null || !!svg.closest('[data-regua]')
  for (const el of [...svg.querySelectorAll('.ms-cursor :is(line, circle)'), ...svg.parentElement.querySelectorAll(':scope > .hover-card')]) {
    const p = lugar(el), q = onde.get(el)
    onde.set(el, p)
    if (seco) { if (soltos.delete(el)) por(el, [0, 0]); continue }
    if (!q || (Math.abs(q[0] - p[0]) + Math.abs(q[1] - p[1]) < .5)) continue
    const d = soltos.get(el) || [0, 0]
    d[0] += q[0] - p[0]; d[1] += q[1] - p[1]
    soltos.set(el, d); por(el, d)
  }
  if (soltos.size && !relogio) { antes = performance.now(); relogio = requestAnimationFrame(andar) }
}

// ── Tela cheia ───────────────────────────────────────────────────────────────
// Com um cartão aberto em tela cheia, os gráficos dele são refeitos na altura
// disponível; os demais nem ficam sabendo.
let cheio = null // { card, largura, altura } na medida do desenho; px, na da tela
const ouvintesCheio = new Set()
export const definirCheio = c => { cheio = c; ouvintesCheio.forEach(f => f()) }
const ouvirCheio = f => { ouvintesCheio.add(f); return () => ouvintesCheio.delete(f) }
const noCheio = id => (cheio && cheio.card.querySelector(`[data-graf="${id}"]`) ? cheio : null)

export const useCheio = cursor => React.useSyncExternalStore(ouvirCheio, () => noCheio(cursor.id))
export function useTamanho(altura, cursor) {
  const c = useCheio(cursor)
  return c ? { W: c.largura, H: c.altura } : tamanhoGrafico(altura)
}
export function useAltura(altura, cursor) {
  return useCheio(cursor)?.px ?? altura
}
