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
const LEITURA = '.hover-card, .ms-medida, .ms-medida-faixa, .ms-dica'
export const soLeitura = m => !!m.target.closest?.(`svg, ${LEITURA}`)
  || (m.type === 'childList' && [...m.addedNodes, ...m.removedNodes].every(n => n.nodeType === 1 && n.matches(LEITURA)))

export function useCursor() {
  const ref = React.useRef(null)
  ref.current ||= criar()
  return ref.current
}

export function Cursor({ de, children }) {
  React.useSyncExternalStore(de.ouvir, de.versao)
  return children(de.valor, de.y)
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
