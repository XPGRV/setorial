import React from 'react'
import { tamanhoGrafico } from './tamanho-grafico.js'

// Leitura do cursor nos gráficos, separada do desenho.
//
// O ponto sob o mouse fica fora do estado do gráfico: quando ele muda, só a
// camada <Cursor> é refeita (linha, bolinhas e cartão de valores), e no máximo
// uma vez por quadro. As linhas, o eixo e a legenda não são recalculados.
//
// Cada gráfico também informa o seu eixo de datas (`cursor.eixo`). É o que
// permite marcar a mesma data nos outros gráficos da aba (ver interacao.js).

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
    // propriedades do <svg>; sem eixo de datas, o gráfico só não sincroniza
    eixo: e => ({ 'data-graf': c.id, 'data-eixo': e ? JSON.stringify(e) : undefined }),
  }
  return c
}

// Mudança na página causada só pela leitura do cursor (acontece a cada movimento
// do mouse): quem vigia a página pode ignorar
const LEITURA = '.hover-card, .ms-medida, .ms-medida-faixa'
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

// Eixos. `W` é a largura do desenho; x0 e x1, onde ficam o primeiro e o último ponto.
// ano: n posições de janeiro a dezembro (12 meses, 365 dias, 4 trimestres...)
// tempo: datas corridas, em anos com fração; p = pontos por ano nas séries
// regulares (12 = mensal) ou 0 quando cada ponto tem a sua data
export const eixoAno = (n, x0, x1, W) => ({ tipo: 'ano', n, x0, x1, W })
export const eixoTempo = (t0, t1, x0, x1, W, p = 0) => ({ tipo: 'tempo', t0, t1, x0, x1, W, p })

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
