import React from 'react'
import { calmo } from './grafico.jsx'
import { AVISO, rolagemDe } from './destaque.js'

// Efeitos de cursor e de rolagem. Nenhum deles altera dados, ordem ou estrutura
// dos gráficos, e cada um pode ser retirado sozinho.

// ── 1. Luz que acompanha o cursor e leve inclinação do bloco (página inicial) ──
const GRAUS = 3 // inclinação máxima; blocos largos inclinam menos

export function Luz() {
  const ref = React.useRef(null)
  React.useEffect(() => {
    const luz = ref.current, bloco = luz.parentElement
    const quieto = calmo()
    let quadro = 0, antes = 0, alvo = [0, 0], atual = [0, 0], graus = GRAUS

    // posição do bloco sem a inclinação, senão ele perseguiria a si mesmo
    const caixa = () => {
      const pai = bloco.parentElement, p = pai.getBoundingClientRect()
      return { left: p.left + bloco.offsetLeft - pai.offsetLeft, top: p.top + bloco.offsetTop - pai.offsetTop, w: bloco.offsetWidth, h: bloco.offsetHeight }
    }
    const passo = agora => {
      const k = 1 - Math.exp(-Math.min(48, agora - (antes || agora - 16)) / 90)
      antes = agora
      atual = atual.map((v, i) => v + (alvo[i] - v) * k)
      const perto = Math.abs(alvo[0] - atual[0]) + Math.abs(alvo[1] - atual[1]) < .004
      if (perto) atual = [...alvo]
      const [x, y] = atual
      if (perto && !x && !y) {
        bloco.style.transform = ''
        bloco.style.removeProperty('--ix'); bloco.style.removeProperty('--iy')
        bloco.removeAttribute('data-inclina')
      } else {
        bloco.style.transform = `perspective(1100px) rotateX(${(-y * graus).toFixed(3)}deg) rotateY(${(x * graus).toFixed(3)}deg)`
        bloco.style.setProperty('--ix', x.toFixed(3)); bloco.style.setProperty('--iy', y.toFixed(3))
      }
      quadro = perto ? 0 : requestAnimationFrame(passo)
    }
    const andar = () => { if (!quadro) { antes = 0; quadro = requestAnimationFrame(passo) } }
    const mover = e => {
      if (e.pointerType !== 'mouse') return
      const b = caixa(), x = e.clientX - b.left, y = e.clientY - b.top
      luz.firstChild.style.transform = `translate(${x}px, ${y}px)`
      if (quieto || bloco.hasAttribute('data-surgindo')) return
      graus = Math.min(GRAUS, 1300 / b.w)
      alvo = [x / b.w * 2 - 1, y / b.h * 2 - 1].map(v => Math.max(-1, Math.min(1, v)))
      bloco.setAttribute('data-inclina', '')
      andar()
    }
    const sair = () => { alvo = [0, 0]; if (bloco.hasAttribute('data-inclina')) andar() }
    bloco.addEventListener('pointerenter', mover)
    bloco.addEventListener('pointermove', mover)
    bloco.addEventListener('pointerleave', sair)
    return () => {
      cancelAnimationFrame(quadro)
      bloco.removeEventListener('pointerenter', mover)
      bloco.removeEventListener('pointermove', mover)
      bloco.removeEventListener('pointerleave', sair)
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
let ultimoSub = null // o mesmo para a aba aberta dentro do setor

const DESLIZE = { duration: 380, easing: 'cubic-bezier(.45, .05, .2, 1)' }

export function useTrilho(setor, aba) {
  const menu = React.useRef(null), marca = React.useRef(null), sub = React.useRef(null), rastro = React.useRef(null)

  React.useLayoutEffect(() => {
    const nav = menu.current, m = marca.current, ms = sub.current
    const lugar = el => {
      const b = el.getBoundingClientRect(), n = nav.getBoundingClientRect()
      return { top: b.top - n.top + nav.scrollTop, left: b.left - n.left, width: b.width, height: b.height }
    }
    const por = (el, l) => { for (const k in l) el.style[k] = `${l[k]}px` }

    const posicionar = () => {
      const alvo = nav.querySelector('.ms-item[aria-current]')
      if (!alvo?.offsetWidth) return false
      por(m, lugar(alvo))
      return true
    }
    // aba aberta; com o grupo dela recolhido, a marca descansa no nome do grupo
    let alvoSub = null
    const posicionarSub = () => {
      const fechada = '.ms-dobra:not([data-aberta])'
      let alvo = nav.querySelector('.ms-folha[aria-current]')
      if (alvo?.closest('[data-flutua]')) alvo = null
      if (alvo?.closest(fechada)) {
        const grupo = alvo.closest('.ms-grupo')
        alvo = grupo && !grupo.closest(fechada) ? grupo.querySelector('.ms-grupo-topo') : null
      }
      if (!alvo) { alvoSub = null; delete ms.dataset.on; return }
      const l = lugar(alvo)
      por(ms, l)
      ms.dataset.on = ''
      if (alvo !== alvoSub && !calmo()) {
        const salto = ultimoSub?.setor === setor ? ultimoSub.topo - l.top : null
        if (salto == null) ms.animate({ opacity: [0, 1] }, { duration: 260, delay: 90, fill: 'backwards' })
        else if (Math.abs(salto) > 1) ms.animate({ transform: [`translateY(${salto}px)`, 'none'] }, DESLIZE)
      }
      alvoSub = alvo
      ultimoSub = { setor, topo: l.top }
    }

    const cor = getComputedStyle(m).backgroundColor
    if (posicionar() && ultimo && !calmo()) {
      const salto = ultimo.topo - m.offsetTop
      if (Math.abs(salto) > 1) {
        m.animate([{ transform: `translateY(${salto}px)`, backgroundColor: ultimo.cor }, { transform: 'none', backgroundColor: cor }], DESLIZE)
      }
    }
    posicionarSub()
    // as listas que abrem e fecham empurram os itens: os fundos vão junto
    const ro = new ResizeObserver(() => { posicionar(); posicionarSub() })
    ro.observe(nav)
    nav.querySelectorAll('.ms-dobra').forEach(d => ro.observe(d))
    return () => {
      ro.disconnect()
      if (m.offsetWidth) {
        ultimo = {
          topo: m.getBoundingClientRect().top - nav.getBoundingClientRect().top + nav.scrollTop,
          cor,
        }
      }
    }
  }, [setor, aba])

  React.useEffect(() => {
    const nav = menu.current, r = rastro.current
    const sair = () => { delete r.dataset.on }
    const passar = e => {
      if (e.pointerType !== 'mouse') return
      const alvo = e.target.closest('.ms-item, .ms-grupo-topo, .ms-folha:not(.is-breve)')
      if (!alvo) return // entre dois itens, o fundo espera no lugar
      if (alvo.matches('[aria-current]') || alvo.closest('[data-flutua]')) return sair()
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

  // brilho do setor aberto: a borda e o halo acendem perto do cursor
  React.useEffect(() => {
    const nav = menu.current, m = marca.current
    const apagar = () => { delete m.dataset.brilha }
    const mover = e => {
      const alvo = e.pointerType === 'mouse' && e.target.closest('.ms-item[aria-current]')
      if (!alvo) return apagar()
      const b = alvo.getBoundingClientRect()
      m.style.setProperty('--bx', `${(e.clientX - b.left).toFixed(1)}px`)
      m.style.setProperty('--by', `${(e.clientY - b.top).toFixed(1)}px`)
      m.dataset.brilha = ''
    }
    nav.addEventListener('pointermove', mover)
    nav.addEventListener('pointerleave', apagar)
    return () => { nav.removeEventListener('pointermove', mover); nav.removeEventListener('pointerleave', apagar) }
  }, [])

  return { menu, fundos: <><i ref={rastro} className="ms-rastro" aria-hidden="true"/><i ref={marca} className="ms-marcador" data-setor={setor} aria-hidden="true"><i className="ms-halo"/><i className="ms-borda"/></i><i ref={sub} className="ms-submarca" data-setor={setor} aria-hidden="true"/></> }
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
      const atual = document.querySelector('#conteudo .card[data-vez] > .card-head .card-title')
      setNome(atual?.textContent.trim() || '')
    }
    const pedir = () => { quadro ||= requestAnimationFrame(ler) }
    pedir()
    window.addEventListener('scroll', pedir, { passive: true })
    window.addEventListener('resize', pedir)
    window.addEventListener(AVISO, pedir)
    return () => {
      cancelAnimationFrame(quadro)
      window.removeEventListener('scroll', pedir)
      window.removeEventListener('resize', pedir)
      window.removeEventListener(AVISO, pedir)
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

// ── 6. Trilho: um ponto por gráfico da aba, na lateral ───────────────────────
export function Trilho({ chave }) {
  const [itens, setItens] = React.useState([])
  const [vez, setVez] = React.useState(0)
  React.useEffect(() => {
    const ler = () => {
      const cards = [...document.querySelectorAll('#conteudo .main .card')].filter(c => c.querySelector(':scope > .card-head'))
      const nomes = cards.map(c => c.querySelector(':scope > .card-head .card-title')?.textContent.trim() || 'Gráfico')
      setItens(a => (a.length === nomes.length && a.every((n, i) => n === nomes[i]) ? a : nomes))
      setVez(Math.max(0, cards.findIndex(c => c.hasAttribute('data-vez'))))
    }
    ler()
    window.addEventListener(AVISO, ler)
    return () => window.removeEventListener(AVISO, ler)
  }, [chave])
  if (itens.length < 3) return null
  return (
    <nav className="ms-trilho" aria-label="Gráficos desta aba" style={{ '--vez': vez }}>
      <i className="ms-trilho-vez" aria-hidden="true"/>
      {itens.map((nome, i) => (
        <button type="button" key={`${i}/${nome}`} aria-label={nome} aria-current={i === vez ? 'true' : undefined}
          onClick={e => {
            window.scrollTo({ top: rolagemDe(i), behavior: calmo() ? 'auto' : 'smooth' })
            if (e.detail) e.currentTarget.blur() // com o mouse, a lista fecha ao sair
          }}><span>{nome}</span></button>
      ))}
    </nav>
  )
}
