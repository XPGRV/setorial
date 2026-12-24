import React from 'react'
import { calmo } from './grafico.jsx'

// Efeitos de cursor e de rolagem. Nenhum deles altera dados, ordem ou estrutura
// dos gráficos, e cada um pode ser retirado sozinho.

// ── 1. Luz que acompanha o cursor dentro de um bloco da página inicial ───────
export function Luz() {
  const ref = React.useRef(null)
  React.useEffect(() => {
    const luz = ref.current, bloco = luz.parentElement
    const mover = e => {
      if (e.pointerType !== 'mouse') return
      const b = bloco.getBoundingClientRect()
      luz.firstChild.style.transform = `translate(${e.clientX - b.left}px, ${e.clientY - b.top}px)`
    }
    bloco.addEventListener('pointerenter', mover)
    bloco.addEventListener('pointermove', mover)
    return () => {
      bloco.removeEventListener('pointerenter', mover)
      bloco.removeEventListener('pointermove', mover)
    }
  }, [])
  return <span ref={ref} className="ms-luz" aria-hidden="true"><i/></span>
}

// ── 2. Bloco que surge ao entrar na tela, uma vez por visita ao site ─────────
const jaSurgiu = new Set()

export function useSurgir(chave) {
  const ref = React.useRef(null)
  const [espera, setEspera] = React.useState(() => !jaSurgiu.has(chave) && !calmo())
  React.useLayoutEffect(() => {
    if (!espera) return
    const mostrar = () => { jaSurgiu.add(chave); setEspera(false) }
    // o que já aparece ao abrir a página não espera
    const topo = ref.current.getBoundingClientRect().top + window.scrollY
    if (topo < window.innerHeight * .92) { mostrar(); return }
    const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) mostrar() }, { rootMargin: '99999px 0px -8% 0px' })
    io.observe(ref.current)
    return () => io.disconnect()
  }, [espera, chave])
  return [ref, espera]
}

// O mesmo nas abas. Os cartões já têm animação de entrada; os que estão abaixo
// da tela a seguram até aparecer, uma vez por aba em cada visita ao site.
export function useSurgirCartoes(aba) {
  React.useLayoutEffect(() => {
    if (calmo()) return
    const limite = window.innerHeight
    const espera = new Map()
    document.querySelectorAll('#conteudo .card').forEach((el, i) => {
      const chave = `${aba}/${el.dataset.cardId || i}`
      const abaixo = el.getBoundingClientRect().top + window.scrollY > limite
      if (jaSurgiu.has(chave)) return
      if (!abaixo) { jaSurgiu.add(chave); return }
      espera.set(el, chave)
      el.setAttribute('data-surgindo', '')
    })
    if (!espera.size) return
    const io = new IntersectionObserver(es => es.forEach(({ isIntersecting, target: el }) => {
      if (!isIntersecting) return
      io.unobserve(el)
      jaSurgiu.add(espera.get(el))
      // gráfico em ritmo mais rápido, para não atrasar a leitura
      el.getAnimations({ subtree: true }).forEach(a => { if (a.effect.target !== el) a.playbackRate = 1.6 })
      el.removeAttribute('data-surgindo')
    }), { rootMargin: '99999px 0px 0px 0px' })
    const observar = () => {
      clearTimeout(prazo)
      window.removeEventListener('scrollend', observar)
      espera.forEach((_, el) => io.observe(el))
    }
    // ao trocar de aba no meio da página, espera ela voltar ao topo
    let prazo
    if (window.scrollY > 50) {
      prazo = setTimeout(observar, 900)
      window.addEventListener('scrollend', observar)
    } else observar()
    return () => {
      clearTimeout(prazo)
      window.removeEventListener('scrollend', observar)
      io.disconnect()
      espera.forEach((_, el) => el.removeAttribute('data-surgindo'))
    }
  }, [aba])
}

// ── 3. Menu: o fundo desliza até o setor aberto e outro acompanha o cursor ───
let ultimo = null // onde o fundo estava, para a próxima página continuar dali

export function useTrilho(setor) {
  const menu = React.useRef(null), marca = React.useRef(null), rastro = React.useRef(null)

  React.useLayoutEffect(() => {
    const nav = menu.current, m = marca.current
    const posicionar = () => {
      const alvo = nav.querySelector('.ms-item[aria-current]')
      if (!alvo?.offsetWidth) return false
      Object.assign(m.style, { top: `${alvo.offsetTop}px`, left: `${alvo.offsetLeft}px`, width: `${alvo.offsetWidth}px`, height: `${alvo.offsetHeight}px` })
      return true
    }
    if (posicionar() && ultimo && !calmo()) {
      const salto = ultimo.topo - m.offsetTop
      const cor = getComputedStyle(m).backgroundColor
      if (Math.abs(salto) > 1) {
        m.animate([{ transform: `translateY(${salto}px)`, backgroundColor: ultimo.cor }, { transform: 'none', backgroundColor: cor }],
          { duration: 420, easing: 'cubic-bezier(.22, 1, .36, 1)' })
      }
    }
    const ro = new ResizeObserver(posicionar)
    ro.observe(nav)
    return () => {
      ro.disconnect()
      if (m.offsetWidth) {
        ultimo = {
          topo: m.getBoundingClientRect().top - nav.getBoundingClientRect().top + nav.scrollTop,
          cor: getComputedStyle(m).backgroundColor,
        }
      }
    }
  }, [setor])

  React.useEffect(() => {
    const nav = menu.current, r = rastro.current
    const sair = () => { delete r.dataset.on }
    const passar = e => {
      if (e.pointerType !== 'mouse') return
      const alvo = e.target.closest('.ms-item, .ms-grupo-topo, .ms-folha:not(.is-breve)')
      if (!alvo) return // entre dois itens, o fundo espera no lugar
      if (alvo.matches('[aria-current]')) return sair()
      const b = alvo.getBoundingClientRect(), n = nav.getBoundingClientRect()
      const parado = r.dataset.on == null // aparece já no lugar, sem viajar pelo menu
      if (parado) r.style.transition = 'opacity .16s'
      r.dataset.setor = alvo.closest('[data-setor]')?.dataset.setor || 'inicio'
      r.toggleAttribute('data-sub', !alvo.matches('.ms-item'))
      Object.assign(r.style, { transform: `translate(${b.left - n.left}px, ${b.top - n.top + nav.scrollTop}px)`, width: `${b.width}px`, height: `${b.height}px` })
      if (parado) { void r.offsetWidth; r.style.transition = '' }
      r.dataset.on = ''
    }
    nav.addEventListener('pointerover', passar)
    nav.addEventListener('pointerleave', sair)
    nav.addEventListener('click', sair)
    return () => {
      nav.removeEventListener('pointerover', passar)
      nav.removeEventListener('pointerleave', sair)
      nav.removeEventListener('click', sair)
    }
  }, [])

  return { menu, fundos: <><i ref={rastro} className="ms-rastro" aria-hidden="true"/><i ref={marca} className="ms-marcador" data-setor={setor} aria-hidden="true"/></> }
}

// ── 4. Topo compacto: nome do gráfico que está na tela ───────────────────────
export function Contexto({ icone, aba, chave }) {
  const ref = React.useRef(null)
  const [nome, setNome] = React.useState('')
  React.useEffect(() => {
    const topo = ref.current.closest('.ms-topo')
    let quadro = 0
    const ler = () => {
      quadro = 0
      const cabeca = document.querySelector('#conteudo .ms-cabeca')
      const compacto = !!cabeca && cabeca.getBoundingClientRect().bottom < 60
      topo.toggleAttribute('data-compacto', compacto)
      if (!compacto) return
      // o gráfico "da vez" é o último que já entrou na parte de cima da tela
      let atual = null
      for (const t of document.querySelectorAll('#conteudo .card .card-title')) {
        if (!atual || t.closest('.card').getBoundingClientRect().top < window.innerHeight * .4) atual = t
      }
      setNome(atual?.textContent.trim() || '')
    }
    const pedir = () => { quadro ||= requestAnimationFrame(ler) }
    pedir()
    window.addEventListener('scroll', pedir, { passive: true })
    window.addEventListener('resize', pedir)
    return () => {
      cancelAnimationFrame(quadro)
      window.removeEventListener('scroll', pedir)
      window.removeEventListener('resize', pedir)
      topo.removeAttribute('data-compacto')
    }
  }, [chave])
  return (
    <div ref={ref} className="ms-contexto" aria-hidden="true">
      <span className="ms-selo">{icone}</span>
      <span className="ms-contexto-texto"><small>{aba}</small><b key={nome}>{nome}</b></span>
    </div>
  )
}

// ── 5. Legenda: passar o mouse em uma série apaga as outras ──────────────────
const ITEM = '.ciclo-legend .legend-year, .weg-backtest-legend span, [data-legenda]'
const TRACO = 'path, line, polyline, polygon, rect, circle, ellipse, text'
const vazia = c => !c || c === 'none' || c === 'transparent' || /^rgba\(0, 0, 0, 0\)$/.test(c)

function corDoItem(item) {
  for (const el of item.querySelectorAll('*')) {
    const s = getComputedStyle(el)
    if (el.matches('line, path, rect')) { if (!vazia(s.stroke)) return s.stroke; continue }
    if (!vazia(s.backgroundColor)) return s.backgroundColor
    if (parseFloat(s.borderTopWidth)) return s.borderTopColor
  }
  return null
}

// Cores de um elemento do gráfico; degradês e hachuras contam pela cor deles
function coresDoTraco(el) {
  const s = getComputedStyle(el)
  return [s.stroke, s.fill].map(c => {
    const id = /^url\("?#([^")]+)/.exec(c)?.[1]
    if (!id) return c
    const dentro = document.getElementById(id)?.querySelector('stop, path, line, rect')
    if (!dentro) return null
    const d = getComputedStyle(dentro)
    return dentro.matches('stop') ? d.stopColor : vazia(d.stroke) ? d.fill : d.stroke
  }).filter(c => !vazia(c))
}

export function useLegendaViva() {
  React.useEffect(() => {
    let item = null, apagados = [], svgs = [], fim = 0
    const limpar = () => {
      apagados.forEach(el => el.removeAttribute('data-apagado'))
      apagados = []
      const antes = svgs
      svgs = []
      fim = setTimeout(() => antes.forEach(s => s.removeAttribute('data-foco')), 220)
    }
    const passar = e => {
      const novo = e.pointerType === 'mouse' ? e.target.closest?.(ITEM) : null
      if (novo === item) return
      if (apagados.length) limpar()
      item = novo
      // uma série já desligada ou apagada por um clique continua como está
      if (!item || +getComputedStyle(item).opacity < .5) return
      const cartao = item.closest('.card')
      const cor = corDoItem(item)
      if (!cartao || !cor) return
      const id = item.dataset.legenda // cores que se repetem: a série é achada pelo nome
      const neutra = getComputedStyle(cartao).color
      const outras = new Set([...cartao.querySelectorAll(ITEM)].map(corDoItem).filter(c => c && c !== cor && c !== neutra))
      if (cor === neutra || !outras.size) return
      const lista = [...cartao.querySelectorAll('svg')].filter(s => !s.closest(`${ITEM}, .card-head, button`))
      let achou = false
      const apagar = []
      for (const s of lista) for (const el of s.querySelectorAll(TRACO)) {
        if (el.closest('defs')) continue
        const serie = id && el.closest('[data-serie]')?.dataset.serie
        if (serie) { if (serie === id) achou = true; else apagar.push(el); continue }
        const cores = coresDoTraco(el)
        if (cores.includes(cor)) achou = true
        else if (cores.some(c => outras.has(c))) apagar.push(el)
      }
      if (!achou) return
      clearTimeout(fim)
      svgs.forEach(s => s.removeAttribute('data-foco'))
      svgs = lista
      lista.forEach(s => s.setAttribute('data-foco', ''))
      apagar.forEach(el => el.setAttribute('data-apagado', ''))
      apagados = apagar
    }
    document.addEventListener('pointerover', passar)
    document.addEventListener('click', limpar)
    return () => {
      document.removeEventListener('pointerover', passar)
      document.removeEventListener('click', limpar)
      limpar()
    }
  }, [])
}
