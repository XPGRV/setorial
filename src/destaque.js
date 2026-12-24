import React from 'react'
import { calmo } from './grafico.jsx'

// Faixa colorida do gráfico em destaque. Conforme a página rola, ela esvazia no
// cartão de cima e enche no de baixo, no mesmo ritmo. Só a cor e o tamanho do
// número mudam: a altura dos cartões é fixa, então a página nunca pula.
//
// Durante a passagem, cada cabeçalho recebe por cima uma cópia já colorida,
// recortada na borda da faixa. É o que faz o texto trocar de cor exatamente ali.
// Fora da passagem não há cópia: o cabeçalho real é que fica colorido.

export const AVISO = 'ms-destaque'

// Posição do cartão na página, sem o deslocamento da animação de entrada
export function topoDoCartao(el) {
  const { transform } = getComputedStyle(el)
  const desvio = transform === 'none' ? 0 : new DOMMatrix(transform).m42
  return el.getBoundingClientRect().top + window.scrollY - desvio
}

const entre = (v, a, b) => Math.max(a, Math.min(b, v))
const cabeca = card => card.querySelector(':scope > .card-head')

function acharCartoes() {
  const out = []
  document.querySelectorAll('#conteudo .main .card').forEach(card => {
    if (cabeca(card)) out.push(card)
  })
  return out
}

// Em que ponto da rolagem começa cada passagem, e quanto ela dura
function passagens(cards) {
  const alt = window.innerHeight
  const topos = cards.map(topoDoCartao)
  const fim = document.documentElement.scrollHeight - alt
  const n = cards.length - 1
  if (n < 1 || fim < 40) return { inicios: [], dura: 1 }
  const dura = Math.min(alt * .22, fim / n)
  // começa quando o cabeçalho de cima chega ao topo e o de baixo já está à vista
  const inicios = topos.slice(1).map((t, i) => Math.max(topos[i] - 78, t - alt * .66))
  // os últimos cartões não chegam ao alto da tela: as passagens cabem antes do fim
  let teto = fim
  for (let i = n - 1; i >= 0; i--) { inicios[i] = Math.min(inicios[i], teto - dura); teto = inicios[i] }
  let piso = 0
  for (let i = 0; i < n; i++) { inicios[i] = Math.max(inicios[i], piso); piso = inicios[i] + dura }
  return { inicios, dura }
}

export function useDestaque(aba) {
  React.useLayoutEffect(() => {
    const conteudo = document.getElementById('conteudo')
    let cards = [], copias = new Map(), aceso = null, vez = null
    let mostrado = null, ancora = null, quadro = 0, antes = 0, rolou = 0, ultimoY = -1

    // ── cópia colorida ──
    const copiar = card => {
      const real = cabeca(card)
      const copia = real.cloneNode(true)
      copia.querySelectorAll('[id]').forEach(e => e.removeAttribute('id'))
      copia.querySelectorAll('button, a, input, select').forEach(e => { e.tabIndex = -1 })
      const tinta = document.createElement('div')
      tinta.className = 'ms-tinta'
      tinta.setAttribute('aria-hidden', 'true')
      tinta.style.height = `${real.offsetHeight}px`
      tinta.append(copia)
      card.append(tinta)
      card.setAttribute('data-troca', '')
      copias.set(card, tinta)
      return tinta
    }
    const tirar = card => {
      copias.get(card)?.remove()
      copias.delete(card)
      void card.offsetWidth // fixa as cores novas antes de religar as transições
      card.removeAttribute('data-troca')
    }
    const crescer = (card, g) => card.style.setProperty('--g', g.toFixed(3))

    // ── medidas do número grande, para o que está ao lado dele acompanhar ──
    const medir = () => {
      cards = acharCartoes()
      for (const card of cards) {
        const valor = cabeca(card).querySelector('.card-price > .card-value')
        if (!valor) continue
        card.style.setProperty('--larg', `${valor.offsetWidth}px`)
        for (const irmao of valor.parentElement.children) {
          if (irmao !== valor) irmao.toggleAttribute('data-ao-lado', irmao.offsetTop < valor.offsetTop + valor.offsetHeight - 4 && irmao.offsetLeft > valor.offsetLeft)
        }
      }
    }

    // ── desenha a posição p: 2,3 = 30% da passagem do 3º para o 4º cartão ──
    const pintar = p => {
      const k = Math.floor(p + 1e-4), r = p - k < 1e-3 ? 0 : p - k
      const cheio = r ? null : cards[k]
      const parciais = r ? [[cards[k], 1 - r, true], [cards[k + 1], r, false]] : []
      for (const card of cards) {
        const parte = parciais.find(q => q[0] === card)
        const g = card === cheio ? 1 : parte ? parte[1] : 0
        crescer(card, g)
        if (parte) {
          const tinta = copias.get(card) || copiar(card)
          const falta = `${((1 - g) * 100).toFixed(2)}%`
          const canto = 'var(--r-bloco) var(--r-bloco) 22px 22px'
          tinta.style.clipPath = parte[2] ? `inset(${falta} 0 0 0 round ${canto})` : `inset(0 0 ${falta} 0 round ${canto})`
        }
        card.toggleAttribute('data-destaque', card === cheio)
        if (!parte && copias.has(card)) tirar(card)
      }
      aceso = cheio
      const nova = cards[Math.round(p)]
      if (nova !== vez) {
        vez?.removeAttribute('data-vez')
        nova?.setAttribute('data-vez', '')
        vez = nova
        window.dispatchEvent(new Event(AVISO))
      }
    }

    const posicao = () => {
      const { inicios, dura } = passagens(cards)
      return inicios.reduce((s, a) => s + entre((window.scrollY - a) / dura, 0, 1), 0)
    }

    // Parou no meio: completa para o lado mais próximo e guarda onde foi, para a
    // próxima rolagem continuar dali sem voltar atrás.
    const alvo = (f, parado) => {
      const k = Math.floor(f), x = f - k
      if (!x) { ancora = null; return f }
      if (ancora && ancora.k !== k) ancora = null
      const seguir = v => !ancora ? v
        : ancora.v ? (v >= ancora.x ? 1 : v / ancora.x)
        : (v <= ancora.x ? 0 : (v - ancora.x) / (1 - ancora.x))
      const t = seguir(x)
      if (!parado) return k + t
      const v = Math.round(x)
      if (t !== v) ancora = { k, x, v }
      return k + v
    }

    const passo = agora => {
      quadro = 0
      if (!cards.length) return
      if (window.scrollY !== ultimoY) { ultimoY = window.scrollY; rolou = agora }
      const f = posicao()
      if (calmo()) { mostrado = Math.round(f); pintar(mostrado); return }
      const parado = agora - rolou > 130
      const para = alvo(f, parado)
      const dt = Math.min(50, agora - antes || 16)
      antes = agora
      if (mostrado == null || Math.abs(para - mostrado) > 1.5) mostrado = para
      else mostrado += (para - mostrado) * (1 - Math.exp(-dt / (parado ? 85 : 40)))
      if (Math.abs(para - mostrado) < .004) mostrado = para
      pintar(mostrado)
      if (mostrado !== para || (!parado && para % 1)) quadro = requestAnimationFrame(passo)
    }
    const pedir = () => { if (!quadro) { antes = 0; quadro = requestAnimationFrame(passo) } }

    // ── refazer quando cartões ou cabeçalhos mudam ──
    const refazer = () => {
      ;[...copias.keys()].forEach(tirar)
      medir()
      if (!cards.length) return
      if (mostrado != null) mostrado = Math.min(mostrado, cards.length - 1)
      pintar(mostrado ?? Math.round(posicao()))
      pedir()
    }
    const noCabecalho = m => {
      const el = m.target.nodeType === 1 ? m.target : m.target.parentElement
      if (el?.closest('.ms-tinta')) return false
      if (el?.closest('.card-head')) return true
      return [...m.addedNodes, ...m.removedNodes].some(n => n.nodeType === 1 && n.matches('.card, .main, .card-head'))
    }
    const mo = new MutationObserver(ms => { if (ms.some(noCabecalho)) refazer() })
    mo.observe(conteudo, { childList: true, characterData: true, subtree: true })
    let largura = window.innerWidth
    const redimensionar = () => { if (window.innerWidth !== largura) { largura = window.innerWidth; refazer() } else pedir() }

    medir()
    mostrado = cards.length ? Math.round(posicao()) : null
    if (cards.length) pintar(mostrado)
    let vivo = true
    document.fonts?.ready.then(() => { if (vivo) refazer() })
    window.addEventListener('scroll', pedir, { passive: true })
    window.addEventListener('resize', redimensionar)
    return () => {
      vivo = false
      mo.disconnect()
      cancelAnimationFrame(quadro)
      window.removeEventListener('scroll', pedir)
      window.removeEventListener('resize', redimensionar)
      ;[...copias.keys()].forEach(tirar)
      aceso?.removeAttribute('data-destaque')
      vez?.removeAttribute('data-vez')
    }
  }, [aba])
}
