import React from 'react'
import { calmo } from './grafico.jsx'

// Faixa colorida do gráfico em destaque. Conforme a página rola, ela esvazia no
// cartão de cima e enche no de baixo, no mesmo ritmo. Só a cor e o tamanho do
// número mudam: a altura dos cartões é fixa, então a página nunca pula.
//
// Durante a passagem, uma cópia já colorida do cabeçalho aparece por cima dele,
// recortada na borda da faixa. É o que faz o texto trocar de cor exatamente ali.
// Em repouso não há cópia à mostra: o cabeçalho real é que fica colorido.
//
// Para correr liso: as posições são medidas uma vez e guardadas, as cópias são
// preparadas nos momentos ociosos, e cada quadro só toca nos dois cartões da vez.

export const AVISO = 'ms-destaque'

const PEQUENO = .72 // tamanho do número fora do destaque
const SUAVE = .17 // segundos que a faixa leva, em média, para alcançar a rolagem
const PAUSA = 90 // ms sem rolar para completar a passagem

// Posição do cartão na página, sem o deslocamento da animação de entrada
export function topoDoCartao(el) {
  const { transform } = getComputedStyle(el)
  const desvio = transform === 'none' ? 0 : new DOMMatrix(transform).m42
  return el.getBoundingClientRect().top + window.scrollY - desvio
}

const entre = (v, a, b) => Math.max(a, Math.min(b, v))
const macio = x => x * x * (3 - 2 * x)
const ocioso = window.requestIdleCallback ? f => window.requestIdleCallback(f, { timeout: 800 }) : f => setTimeout(f, 60)
const semOcioso = window.cancelIdleCallback || clearTimeout

const partes = raiz => {
  const valor = raiz.querySelector('.card-price > .card-value')
  return { valor, irmaos: valor ? [...valor.parentElement.children].filter(e => e !== valor) : [] }
}

// Onde parar a rolagem para o gráfico i ficar no alto da tela e em destaque
let pararEm = () => 0
export const rolagemDe = i => pararEm(i)

export function useDestaque(aba) {
  React.useLayoutEffect(() => {
    const conteudo = document.getElementById('conteudo')
    let itens = [], inicios = [], dura = 1, vez = null
    let mostrado = null, veloc = 0, ancora = null, sentido = 1
    let quadro = 0, antes = 0, rolou = 0, ultimoY = window.scrollY, espera = 0, medirDeNovo = false

    // ── medidas ──
    const achar = () => {
      itens.forEach(soltar)
      itens = []
      document.querySelectorAll('#conteudo .main .card').forEach(card => {
        const real = card.querySelector(':scope > .card-head')
        if (real) itens.push({ card, real, ...partes(real), modo: '', g: -1 })
      })
      for (const it of itens) { olhoCab.observe(it.real, { childList: true, characterData: true, attributes: true, attributeFilter: ['class', 'disabled', 'style'], subtree: true }); olhoTam.observe(it.card) }
    }
    const medir = () => {
      medirDeNovo = false
      for (const it of itens) {
        it.topo = topoDoCartao(it.card)
        if (!it.valor) continue
        it.larg = it.valor.offsetWidth
        const base = it.valor.offsetTop + it.valor.offsetHeight - 4
        it.aoLado = it.irmaos.map(e => e.offsetTop < base && e.offsetLeft > it.valor.offsetLeft)
        it.g = -1
      }
      // Em que ponto da rolagem começa cada passagem, e quanto ela dura
      const alt = window.innerHeight, n = itens.length - 1
      const fim = document.documentElement.scrollHeight - alt
      inicios = []
      if (n < 1 || fim < 40) return
      dura = Math.min(alt * .32, fim / n)
      // começa quando o cabeçalho de cima chega ao topo e o de baixo já está à vista
      for (let i = 0; i < n; i++) inicios[i] = Math.max(itens[i].topo - 78, itens[i + 1].topo - alt * .66)
      // os últimos cartões não chegam ao alto da tela: as passagens cabem antes do fim
      let teto = fim
      for (let i = n - 1; i >= 0; i--) { inicios[i] = Math.min(inicios[i], teto - dura); teto = inicios[i] }
      let piso = 0
      for (let i = 0; i < n; i++) { inicios[i] = Math.max(inicios[i], piso); piso = inicios[i] + dura }
    }

    pararEm = i => {
      if (!itens[i]) return 0
      medir()
      const fim = document.documentElement.scrollHeight - window.innerHeight
      const de = i ? (inicios[i - 1] ?? 0) + dura : 0, ate = inicios[i] ?? fim
      return Math.round(entre(itens[i].topo - 80, Math.min(de, ate), ate))
    }

    // ── cópias coloridas ──
    const copiar = it => {
      if (it.tinta) return
      const copia = it.real.cloneNode(true)
      copia.querySelectorAll('.ms-rola, .ms-desliza').forEach(e => e.remove())
      copia.querySelectorAll('[data-desliza]').forEach(e => e.removeAttribute('data-desliza'))
      copia.querySelectorAll('[data-rola]').forEach(e => e.removeAttribute('data-rola'))
      copia.querySelectorAll('[id]').forEach(e => e.removeAttribute('id'))
      copia.querySelectorAll('button, a, input, select, [tabindex]').forEach(e => { e.tabIndex = -1 })
      it.tinta = document.createElement('div')
      it.tinta.className = 'ms-tinta'
      it.tinta.setAttribute('aria-hidden', 'true')
      it.tinta.append(copia)
      it.copia = partes(copia)
      it.card.append(it.tinta)
    }
    const descartar = it => { it.tinta?.remove(); it.tinta = it.copia = null; it.modo = it.modo === 'real' ? 'real' : ''; it.g = -1 }
    const preparar = () => {
      espera = 0
      const falta = itens.find(it => !it.tinta && it.card.isConnected)
      if (!falta) return
      if (!quadro) copiar(falta)
      espera = ocioso(preparar)
    }
    const agendar = () => { if (!espera && !calmo()) espera = ocioso(preparar) }

    const soltar = it => {
      descartar(it)
      it.card.removeAttribute('data-destaque')
      it.card.removeAttribute('data-troca')
      it.card.removeAttribute('data-vez')
      for (const e of [it.valor, ...it.irmaos]) if (e) e.style.transform = ''
    }

    // ── desenho ──
    // modo: '' apagado · 'real' cabeçalho colorido · 'copia' faixa em movimento
    const vestir = (it, modo) => {
      if (it.modo === modo) return
      if (modo === 'copia') { copiar(it); it.card.setAttribute('data-troca', ''); it.tinta.setAttribute('data-on', ''); it.g = -1 }
      it.card.toggleAttribute('data-destaque', modo === 'real')
      if (modo !== 'copia' && it.modo === 'copia') {
        void it.real.offsetWidth // fixa as cores novas antes de religar as transições
        it.tinta?.removeAttribute('data-on')
        it.card.removeAttribute('data-troca')
      }
      it.modo = modo
    }
    const tamanho = (it, g) => {
      if (!it.valor || it.g === g) return
      it.g = g
      const s = PEQUENO + (1 - PEQUENO) * g, dx = `translateX(${(it.larg * (s - 1)).toFixed(2)}px)`
      for (const p of [it, it.modo === 'copia' && it.copia]) {
        if (!p) continue
        p.valor.style.transform = `scale(${s.toFixed(4)})`
        p.irmaos.forEach((e, i) => { if (it.aoLado[i]) e.style.transform = dx })
      }
    }
    const CANTO = 'var(--r-bloco) var(--r-bloco) 22px 22px'

    // posição p: 2,3 = 30% da passagem do 3º para o 4º cartão
    const pintar = (p, repouso) => {
      const k = Math.floor(p), r = p - k
      itens.forEach((it, i) => {
        const g = i === k ? 1 - macio(r) : i === k + 1 ? macio(r) : 0
        const modo = g <= 0 ? '' : g >= 1 && (repouso || it.modo === 'real') ? 'real' : 'copia'
        vestir(it, modo)
        if (modo === 'copia') {
          const falta = `${((1 - g) * 100).toFixed(2)}%`
          it.tinta.style.clipPath = i === k ? `inset(${falta} 0 0 0 round ${CANTO})` : `inset(0 0 ${falta} 0 round ${CANTO})`
        }
        tamanho(it, g)
      })
      const nova = itens[Math.round(p)]?.card
      if (nova !== vez) {
        vez?.removeAttribute('data-vez')
        nova?.setAttribute('data-vez', '')
        vez = nova
        window.dispatchEvent(new Event(AVISO))
      }
    }

    // ── movimento ──
    const posicao = () => inicios.reduce((s, a) => s + entre((window.scrollY - a) / dura, 0, 1), 0)

    // Parou no meio: completa no sentido em que a página ia e guarda onde foi,
    // para a próxima rolagem continuar dali sem voltar atrás.
    const alvo = (f, parado) => {
      const k = Math.floor(f), x = f - k
      if (!x) { ancora = null; return f }
      if (ancora?.k !== k) ancora = null
      if (parado && !ancora?.fixa) ancora = { k, x, v: (sentido > 0 ? x > .15 : x > .85) ? 1 : 0, fixa: true }
      if (!ancora) return f
      if (parado) return k + ancora.v
      return k + (ancora.v ? (x >= ancora.x ? 1 : x / ancora.x) : (x <= ancora.x ? 0 : (x - ancora.x) / (1 - ancora.x)))
    }

    const passo = agora => {
      quadro = 0
      // com um cartão em tela cheia, a página atrás fica como estava
      if (!itens.length || document.documentElement.hasAttribute('data-cheio')) return
      if (medirDeNovo) medir()
      if (window.scrollY !== ultimoY) {
        sentido = Math.sign(window.scrollY - ultimoY)
        ultimoY = window.scrollY
        rolou = agora
        if (ancora) ancora.fixa = false
      }
      const f = posicao()
      if (calmo()) { mostrado = Math.round(f); pintar(mostrado, true); return }
      const parado = agora - rolou > PAUSA
      const para = alvo(f, parado)
      const dt = Math.min(.05, (agora - antes || 16) / 1000)
      antes = agora
      if (mostrado == null || Math.abs(para - mostrado) > 1.6) { mostrado = para; veloc = 0 } else {
        // mola sem rebote: mantém o embalo entre um degrau da rodinha e outro
        const w = 2 / SUAVE, x = w * dt, e = 1 / (1 + x + .48 * x * x + .235 * x * x * x)
        const d = mostrado - para, t = (veloc + w * d) * dt
        veloc = (veloc - w * t) * e
        const novo = para + (d + t) * e
        if ((novo - para) * d < 0) { mostrado = para; veloc = 0 } else mostrado = novo
      }
      if (Math.abs(para - mostrado) < .002) { mostrado = para; veloc = 0 }
      const fim = mostrado === para && parado
      pintar(mostrado, fim)
      if (!fim) quadro = requestAnimationFrame(passo)
      else agendar()
    }
    const pedir = () => { if (!quadro) { antes = 0; quadro = requestAnimationFrame(passo) } }

    // ── quando algo muda na página ──
    const olhoTam = new ResizeObserver(() => { medirDeNovo = true; pedir() })
    // um cabeçalho mudou (botão, moeda, número): refaz só a cópia dele
    const olhoCab = new MutationObserver(ms => {
      const mudados = new Set()
      for (const m of ms) {
        const it = itens.find(i => i.real.contains(m.target))
        const mexidos = [...m.addedNodes, ...m.removedNodes]
        if (mexidos.length && mexidos.every(n => /^ms-(rola|desliza)$/.test(n.className))) continue // números rolando, opção deslizando
        if (!it) continue
        if (m.attributeName === 'style' && (m.target === it.valor || it.irmaos.includes(m.target))) continue // foi daqui
        mudados.add(it)
      }
      if (!mudados.size) return
      for (const it of mudados) {
        const meio = it.modo === 'copia'
        descartar(it)
        if (meio) it.card.removeAttribute('data-troca')
        Object.assign(it, partes(it.real))
      }
      medir()
      if (mostrado != null) pintar(mostrado, !quadro)
      agendar()
      pedir()
    })
    // um cartão entrou ou saiu
    const olhoPag = new MutationObserver(ms => {
      const eh = n => n.nodeType === 1 && n.matches('.card, .main, .card-head, section, div') && (n.matches('.card, .main, .card-head') || n.querySelector('.card'))
      if (ms.some(m => [...m.addedNodes, ...m.removedNodes].some(eh))) comecar()
    })

    const comecar = () => {
      olhoCab.disconnect()
      olhoTam.disconnect()
      achar()
      medir()
      if (!itens.length) return
      mostrado = mostrado == null ? Math.round(posicao()) : Math.min(Math.round(mostrado), itens.length - 1)
      veloc = 0
      pintar(mostrado, true)
      window.dispatchEvent(new Event(AVISO))
      agendar()
      pedir()
    }

    comecar()
    olhoPag.observe(conteudo, { childList: true, subtree: true })
    const redimensionar = () => { medirDeNovo = true; pedir() }
    let vivo = true
    document.fonts?.ready.then(() => { if (vivo) redimensionar() })
    window.addEventListener('scroll', pedir, { passive: true })
    window.addEventListener('resize', redimensionar)
    return () => {
      vivo = false
      olhoPag.disconnect()
      olhoCab.disconnect()
      olhoTam.disconnect()
      cancelAnimationFrame(quadro)
      semOcioso(espera)
      window.removeEventListener('scroll', pedir)
      window.removeEventListener('resize', redimensionar)
      itens.forEach(soltar)
    }
  }, [aba])
}
