import React from 'react'
import { calmo } from './grafico.jsx'

// Quando um número já na tela muda (moeda, medida, janela), os dígitos rolam até
// o novo valor. O texto verdadeiro é trocado na hora e continua no lugar; por
// cima dele passa, por meio segundo, uma cópia com os dígitos em movimento.

const ALVO = '.card-value, .ms-valor, .ms-vari, .ms-mini b'
const CARTAO = '.card, .ms-bloco'
export const textoDe = el => { const t = [...el.childNodes].filter(n => n.nodeType === 3 && n.data); return t.length === 1 ? t[0] : null }
const algarismo = c => c >= '0' && c <= '9'
const valor = s => parseFloat(s.replace(/[^\d,.−-]/g, '').replace('−', '-').replace(',', '.')) || 0

const parar = el => { el.querySelector(':scope > .ms-rola')?.remove(); el.removeAttribute('data-rola') }

export function rolar(el, antes) {
  const no = textoDe(el)
  if (!no) return
  const texto = no.data
  parar(el)
  if (texto === antes || !/\d/.test(texto) || !/\d/.test(antes) || texto.length > 14 || !el.offsetParent) return

  const capa = document.createElement('span')
  capa.className = 'ms-rola'
  capa.setAttribute('aria-hidden', 'true')
  const sobe = valor(texto) >= valor(antes)
  const folga = antes.length - texto.length // alinha pela direita, casa com casa
  const mover = []
  ;[...texto].forEach((c, i) => {
    const casa = document.createElement('span')
    casa.append(c)
    capa.append(casa)
    const velho = antes[i + folga]
    if (c === velho) return
    if (!algarismo(c) || !algarismo(velho || '')) { mover.push([casa, null, i]); return }
    // os algarismos por onde passa ficam empilhados antes do novo
    const passos = sobe ? (c - velho + 10) % 10 : (velho - c + 10) % 10
    const fita = document.createElement('i')
    fita.textContent = Array.from({ length: passos }, (_, k) => (sobe ? +velho + k : +velho - k + 10) % 10).join('\n')
    fita.style[sobe ? 'bottom' : 'top'] = '100%'
    if (!sobe) fita.textContent = fita.textContent.split('\n').reverse().join('\n')
    const rolo = document.createElement('b')
    rolo.append(c, fita)
    casa.replaceChildren(rolo)
    casa.className = 'is-casa'
    mover.push([rolo, sobe ? passos : -passos, i])
  })
  if (!mover.length) return
  el.append(capa)
  el.setAttribute('data-rola', '')

  // encosta a cópia exatamente sobre o texto verdadeiro
  const faixa = document.createRange()
  faixa.selectNodeContents(no)
  const real = faixa.getBoundingClientRect()
  const primeiro = capa.firstChild.firstChild
  faixa.selectNode(primeiro.nodeType === 3 ? primeiro : primeiro.firstChild)
  const copia = faixa.getBoundingClientRect()
  const escala = (capa.getBoundingClientRect().width / capa.offsetWidth) || 1
  capa.style.left = `${(real.left - copia.left) / escala}px`
  capa.style.top = `${(real.top - copia.top) / escala}px`

  const alt = capa.firstChild.offsetHeight
  const fim = mover.map(([alvo, passos, i]) => {
    const op = { duration: 520, delay: Math.min(texto.length - 1 - i, 5) * 28, easing: 'cubic-bezier(.22, .9, .28, 1)', fill: 'backwards' }
    return alvo.animate(passos == null
      ? { opacity: [0, 1] }
      : { transform: [`translateY(${passos * alt}px)`, 'none'] }, op).finished
  })
  Promise.all(fim).then(() => { if (capa.isConnected) parar(el) }).catch(() => {})
}

export function useNumeros() {
  React.useEffect(() => {
    if (calmo()) return
    const area = document.getElementById('conteudo')
    const valores = nos => [...nos].flatMap(n => n.nodeType !== 1 ? [] : n.matches(ALVO) ? [n] : [...n.querySelectorAll(ALVO)])
    const olho = new MutationObserver(ms => {
      const trocas = new Map(), trocados = new Map()
      for (const m of ms) {
        if (m.type === 'characterData') {
          const el = m.target.parentElement
          if (el?.matches(ALVO) && !el.closest('.ms-tinta') && el.closest(CARTAO) && !trocas.has(el)) trocas.set(el, m.oldValue)
        } else if (m.target.closest?.(CARTAO) && !m.target.closest('.ms-tinta')) {
          // o React trocou o pedaço inteiro: casa o número que saiu com o que entrou
          const t = trocados.get(m.target) || { saiu: [], entrou: [] }
          t.saiu.push(...valores(m.removedNodes).map(e => textoDe(e)?.data))
          t.entrou.push(...valores(m.addedNodes))
          trocados.set(m.target, t)
        }
      }
      for (const { saiu, entrou } of trocados.values()) {
        const novos = entrou.filter(e => e.isConnected && !e.closest('.ms-tinta'))
        if (saiu.length === novos.length) novos.forEach((el, i) => { if (saiu[i]) trocas.set(el, saiu[i]) })
      }
      // com a barra do tempo na mão, o número troca seco: rolando, ele nunca chegaria
      const seco = document.documentElement.hasAttribute('data-arrasta')
      trocas.forEach((antes, el) => { if (el.isConnected) seco ? parar(el) : rolar(el, antes) })
    })
    olho.observe(area, { subtree: true, childList: true, characterData: true, characterDataOldValue: true })
    return () => { olho.disconnect(); area.querySelectorAll('[data-rola]').forEach(parar) }
  }, [])
}
