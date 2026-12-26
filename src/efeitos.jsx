import React from 'react'
import { calmo } from './grafico.jsx'
import { rolar, textoDe } from './numeros.js'
import { AVISO, rolagemDe } from './destaque.js'
import { emAbertura } from './abertura.js'

// Efeitos de cursor e de rolagem. Nenhum deles altera dados, ordem ou estrutura
// dos gráficos, e cada um pode ser retirado sozinho.

// ── 1. Luz que acompanha o cursor e leve inclinação do bloco (página inicial) ──
const GRAUS = 3 // inclinação máxima; blocos largos inclinam menos

// `plana`: só a luz, sem inclinar. `giro`: graus na horizontal e na vertical, para
// peças largas e baixas, em que a inclinação comum não se percebe
export function Luz({ plana = false, giro }) {
  const ref = React.useRef(null)
  React.useEffect(() => {
    const luz = ref.current, bloco = luz.parentElement
    const quieto = plana || calmo()
    let quadro = 0, antes = 0, alvo = [0, 0], atual = [0, 0], graus = GRAUS

    // posição do bloco sem a inclinação, senão ele perseguiria a si mesmo
    const caixa = () => {
      // sem inclinação, vale a posição na tela (na esteira o cartão anda e muda de tamanho)
      if (plana) { const r = bloco.getBoundingClientRect(); return { left: r.left, top: r.top, w: r.width, h: r.height, z: r.width / bloco.offsetWidth } }
      const pai = bloco.parentElement, p = pai.getBoundingClientRect()
      return { left: p.left + bloco.offsetLeft - pai.offsetLeft, top: p.top + bloco.offsetTop - pai.offsetTop, w: bloco.offsetWidth, h: bloco.offsetHeight, z: 1 }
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
        bloco.style.transform = `perspective(1100px) rotateX(${(-y * (giro ? giro[1] : graus)).toFixed(3)}deg) rotateY(${(x * (giro ? giro[0] : graus)).toFixed(3)}deg)`
        bloco.style.setProperty('--ix', x.toFixed(3)); bloco.style.setProperty('--iy', y.toFixed(3))
      }
      quadro = perto ? 0 : requestAnimationFrame(passo)
    }
    const andar = () => { if (!quadro) { antes = 0; quadro = requestAnimationFrame(passo) } }
    const mover = e => {
      if (e.pointerType !== 'mouse') return
      const b = caixa(), x = e.clientX - b.left, y = e.clientY - b.top
      luz.firstChild.style.transform = `translate(${x / b.z}px, ${y / b.z}px)`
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
      const abaixo = el.getBoundingClientRect().top > limite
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
      el.removeAttribute('data-surgindo')
      // gráfico em ritmo mais rápido, para não atrasar a leitura
      requestAnimationFrame(() => el.getAnimations({ subtree: true }).forEach(a => { if (a.effect.target !== el && a.effect.getTiming().iterations === 1) a.playbackRate = 1.6 }))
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


// Marca líquida: vai do ponto de partida até o alvo e estica de leve no caminho,
// porque a borda de trás sai um pouco depois da borda da frente. As listas abrem
// e fecham ao mesmo tempo e movem o alvo; por isso ele é lido a cada quadro, senão
// a marca seria arrastada no sentido contrário antes de seguir.
const VIAGEM = 460, ESTICA = 22 // duração e px a mais no ponto mais rápido
const suave = t => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * t * (t * (6 * t - 15) + 10))
function viajar(el, de, alvo, fim) {
  let quadro = 0, antes = 0, tempo = 0
  const passo = agora => {
    // depois de um engasgo do navegador, continua de onde estava em vez de pular
    tempo += Math.min(34, antes ? agora - antes : 0)
    antes = agora
    const l = alvo(), t = tempo / VIAGEM
    if (!l || t >= 1) { quadro = 0; fim(); return }
    const d = l.top - de, atraso = Math.min(.16, ESTICA / (Math.abs(d) * 1.9 || 1))
    const frente = de + d * suave(t / (1 - atraso)), tras = de + d * suave((t - atraso) / (1 - atraso))
    el.style.top = `${Math.min(frente, tras).toFixed(2)}px`
    el.style.height = `${(l.height + Math.abs(frente - tras)).toFixed(2)}px`
    quadro = requestAnimationFrame(passo)
  }
  el.style.top = `${de}px`
  quadro = requestAnimationFrame(passo)
  return () => cancelAnimationFrame(quadro)
}

// Uma faixa de luz atravessa a marca uma vez, quando ela chega ao novo lugar
const Reflexo = () => <b className="ms-reflexo"><i/></b>
function refletir(el, atraso = 0) {
  const luz = el.querySelector('.ms-reflexo > i')
  if (calmo() || !luz) return
  luz.getAnimations().forEach(a => a.cancel())
  luz.animate({ transform: ['translateX(-110%) skewX(-18deg)', 'translateX(260%) skewX(-18deg)'], opacity: [1, 1] }, { duration: 760, delay: atraso, easing: 'cubic-bezier(.4, 0, .3, 1)' })
}
let refletido = null // setor já iluminado: a troca de aba só acende a marca da aba

export function useTrilho(setor, aba) {
  const menu = React.useRef(null), marca = React.useRef(null), sub = React.useRef(null), rastro = React.useRef(null)

  React.useLayoutEffect(() => {
    const nav = menu.current, m = marca.current, ms = sub.current
    const lugar = el => {
      const b = el.getBoundingClientRect(), n = nav.getBoundingClientRect()
      return { top: b.top - n.top + nav.scrollTop, left: b.left - n.left, width: b.width, height: b.height }
    }
    const por = (el, l) => { for (const k in l) el.style[k] = `${l[k]}px` }

    // durante a viagem, quem cuida de topo e altura é ela
    let parar = null, pararSub = null
    const assentar = (el, l, viajando) => por(el, viajando ? { left: l.left, width: l.width } : l)
    const posicionar = () => {
      const alvo = nav.querySelector('.ms-item[aria-current]')
      if (!alvo?.offsetWidth) return null
      const l = lugar(alvo)
      assentar(m, l, parar)
      return l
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
      if (!alvo) { alvoSub = null; pararSub?.(); pararSub = null; delete ms.dataset.on; return }
      const l = lugar(alvo)
      assentar(ms, l, pararSub)
      ms.dataset.on = ''
      if (alvo !== alvoSub && !calmo()) {
        const de = ultimoSub?.setor === setor ? ultimoSub.topo : null
        if (de == null) ms.animate({ opacity: [0, 1] }, { duration: 260, delay: 90, fill: 'backwards' }), refletir(ms, 620)
        else if (Math.abs(de - l.top) > 1) {
          pararSub?.()
          const este = alvo
          pararSub = viajar(ms, de, () => (este.isConnected ? lugar(este) : null), () => { pararSub = null; posicionarSub(); refletir(ms) })
        }
      }
      alvoSub = alvo
      ultimoSub = { setor, topo: l.top }
    }

    const cor = getComputedStyle(m).backgroundColor
    const chegada = posicionar()
    if (chegada && ultimo && !calmo() && Math.abs(ultimo.topo - chegada.top) > 1) {
      if (ultimo.cor !== cor) m.animate({ backgroundColor: [ultimo.cor, cor] }, { duration: VIAGEM, easing: 'ease-in-out' })
      parar = viajar(m, ultimo.topo, () => {
        const alvo = nav.querySelector('.ms-item[aria-current]')
        return alvo?.offsetWidth ? lugar(alvo) : null
      }, () => { parar = null; posicionar(); refletir(m) })
    }
    else if (chegada && refletido !== setor) refletir(m, 200)
    refletido = setor
    posicionarSub()
    // as listas que abrem e fecham empurram os itens: os fundos vão junto
    const ro = new ResizeObserver(() => { posicionar(); posicionarSub() })
    ro.observe(nav)
    nav.querySelectorAll('.ms-dobra').forEach(d => ro.observe(d))
    return () => {
      ro.disconnect()
      parar?.(); pararSub?.()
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

  return { menu, fundos: <><i ref={rastro} className="ms-rastro" aria-hidden="true"/><i ref={marca} className="ms-marcador" data-setor={setor} aria-hidden="true"><i className="ms-halo"/><i className="ms-borda"/><Reflexo/></i><i ref={sub} className="ms-submarca" data-setor={setor} aria-hidden="true"><Reflexo/></i></> }
}

// ── 4. Topo compacto: nome do gráfico que está na tela ───────────────────────
// O número principal do cabeçalho de um gráfico, lido da própria tela
const limpo = el => (el ? [...el.childNodes].filter(n => !n.classList?.contains('ms-rola')).map(n => n.textContent).join('') : '').replace(/\s+/g, ' ').trim()
function resumoDoCartao(card) {
  const cab = card.querySelector(':scope > .card-head')
  const nome = limpo(cab.querySelector('.card-title'))
  const base = cab.querySelector('.card-price, .rental-latest')
  const num = base?.querySelector('.card-value, .rental-latest-item b')
  if (!num) return { nome }
  const varios = base.querySelectorAll('.card-value, .rental-latest-item').length > 1
  const variacoes = base.querySelectorAll('.card-delta')
  const v = variacoes[variacoes.length - 1] // a última é a anual
  return {
    nome, valor: textoDe(num)?.data || limpo(num),
    unidade: limpo(base.querySelector('.card-unit')),
    // com mais de uma série no cabeçalho, diz de qual delas é o número
    serie: varios ? limpo(num.parentElement.lastElementChild) : '',
    variacao: varios ? '' : limpo(v), sinal: v?.classList.contains('is-down') ? 'down' : 'up',
  }
}

// Topo preso: mostra o gráfico que ocupa o alto da tela, com valor e variação
export function Contexto({ icone, aba, chave }) {
  const ref = React.useRef(null)
  const numero = React.useRef(null)
  const antes = React.useRef('')
  const [r, setR] = React.useState({ nome: '', i: 0, desce: true })
  React.useEffect(() => {
    const topo = ref.current.closest('.ms-topo')
    const conteudo = document.getElementById('conteudo')
    let quadro = 0, medidas = null
    // As posições são medidas uma vez e guardadas: rolar só faz conta
    const medir = () => {
      const y = window.scrollY, fim = el => el.getBoundingClientRect().bottom + y
      const cabeca = conteudo.querySelector('.ms-cabeca')
      const cards = [...conteudo.querySelectorAll('.main .card')].filter(c => c.querySelector(':scope > .card-head'))
      medidas = { cabeca: cabeca ? fim(cabeca) : Infinity, cards, fins: cards.map(fim), alt: window.innerHeight, total: document.documentElement.scrollHeight }
    }
    const ler = () => {
      quadro = 0
      if (document.documentElement.hasAttribute('data-cheio')) return
      if (!medidas || medidas.cards.some(c => !c.isConnected)) medir()
      const { cards, fins, alt, total } = medidas, y = window.scrollY
      const compacto = medidas.cabeca - y < 60
      if (compacto !== topo.hasAttribute('data-compacto')) topo.toggleAttribute('data-compacto', compacto)
      if (!compacto || !cards.length) return
      // perto do fim da página a linha desce, para o último gráfico também ter vez
      const linha = y + 64 + alt * (.2 + .5 * Math.max(0, 1 - (total - alt - y) / (alt * .35)))
      const achado = fins.findIndex(f => f > linha)
      const i = achado < 0 ? cards.length - 1 : achado
      const novo = resumoDoCartao(cards[i])
      setR(a => (a.i === i && ['nome', 'valor', 'unidade', 'serie', 'variacao', 'sinal'].every(k => a[k] === novo[k]) ? a : { ...novo, i, desce: a.i === i ? a.desce : i > a.i }))
    }
    const pedir = () => { quadro ||= requestAnimationFrame(ler) }
    pedir()
    // troca de moeda ou de período muda o número sem rolar a página
    const noCabecalho = ({ target: n }) => (n.nodeType === 1 ? n : n.parentElement)?.closest('.card-head')
    const olho = new MutationObserver(ms => { if (topo.hasAttribute('data-compacto') && ms.some(noCabecalho)) pedir() })
    const remedir = () => { medidas = null; pedir() }
    const tamanho = new ResizeObserver(remedir)
    tamanho.observe(conteudo)
    olho.observe(conteudo, { subtree: true, childList: true, characterData: true })
    window.addEventListener('scroll', pedir, { passive: true })
    window.addEventListener('resize', remedir)
    return () => {
      cancelAnimationFrame(quadro)
      olho.disconnect()
      tamanho.disconnect()
      window.removeEventListener('scroll', pedir)
      window.removeEventListener('resize', remedir)
      topo.removeAttribute('data-compacto')
    }
  }, [chave])
  React.useLayoutEffect(() => {
    const velho = antes.current
    antes.current = r.valor || ''
    if (velho && r.valor && numero.current && !calmo()) rolar(numero.current, velho)
  }, [r.valor])
  return (
    <div ref={ref} className="ms-contexto" aria-hidden="true" style={{ '--de': r.desce ? '9px' : '-9px' }}>
      <span className="ms-selo">{icone}</span>
      <span className="ms-contexto-texto"><small>{aba}</small><b key={r.nome}>{r.nome}</b></span>
      {r.valor && (
        <span className="ms-contexto-valor">
          <b ref={numero}>{r.valor}</b>
          {r.unidade && <small>{r.unidade}</small>}
          {r.serie && <small className="ms-contexto-serie">{r.serie}</small>}
          {r.variacao && <em data-sinal={r.sinal}>{r.variacao}</em>}
        </span>
      )}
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
        if (el.closest('defs, .ms-notas')) continue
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
  // sempre presente, mesmo com um gráfico só: todas as abas têm a mesma moldura
  if (!itens.length) return null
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

// ── Dock: os ícones do menu crescem conforme o cursor chega perto ────────────
const CRESCE = .2, ALCANCE = 46 // tamanho a mais e distância, em px, em que o efeito cai

export function useDock(menu) {
  React.useEffect(() => {
    if (calmo()) return
    const nav = menu.current
    let quadro = 0, antes = 0, y = null
    const agora = new Map()
    const passo = t => {
      const k = 1 - Math.exp(-Math.min(48, t - (antes || t - 16)) / 75)
      antes = t
      const itens = [...nav.querySelectorAll('.ms-item')]
      const alvos = itens.map(el => {
        if (y == null) return 0
        const b = el.getBoundingClientRect(), d = b.top + b.height / 2 - y
        return CRESCE * Math.exp(-(d * d) / (2 * ALCANCE * ALCANCE))
      })
      let mexe = false
      itens.forEach((el, i) => {
        let v = agora.get(el) || 0
        v += (alvos[i] - v) * k
        if (Math.abs(alvos[i] - v) < .001) v = alvos[i]; else mexe = true
        if (v === (agora.get(el) || 0)) return
        agora.set(el, v)
        if (v) el.style.setProperty('--dock', v.toFixed(4)); else el.style.removeProperty('--dock')
      })
      quadro = mexe ? requestAnimationFrame(passo) : 0
      if (!mexe && y == null) nav.removeAttribute('data-dock')
    }
    const andar = () => { if (!quadro) { antes = 0; quadro = requestAnimationFrame(passo) } }
    const mover = e => { if (e.pointerType === 'mouse') { y = e.clientY; nav.setAttribute('data-dock', ''); andar() } }
    const sair = () => { y = null; andar() }
    nav.addEventListener('pointermove', mover)
    nav.addEventListener('pointerleave', sair)
    return () => { cancelAnimationFrame(quadro); nav.removeEventListener('pointermove', mover); nav.removeEventListener('pointerleave', sair) }
  }, [menu])
}

// ── Ambiente: a cor do setor se espalha pelo fundo a partir do item clicado ──
// Fica atrás de tudo: os gráficos são cartões opacos e não mudam de cor.
export function Ambiente({ setor, menu }) {
  const onda = React.useRef(null), antes = React.useRef(setor)
  React.useLayoutEffect(() => {
    if (antes.current === setor) return
    antes.current = setor
    if (setor === 'inicio' || calmo() || emAbertura()) return
    const item = menu.current.querySelector('.ms-item[aria-current]'), b = item?.getBoundingClientRect()
    const w = window.innerWidth, h = window.innerHeight
    const [x, y] = b?.width ? [b.left + 24, b.top + b.height / 2] : [w / 2, h - 40]
    const raio = Math.hypot(Math.max(x, w - x), Math.max(y, h - y)) * 1.25
    const el = onda.current
    el.style.left = `${x}px`; el.style.top = `${y}px`
    el.getAnimations().forEach(a => a.cancel())
    // surge aos poucos, já com a página nova no lugar: sem isso, parecia uma piscada
    el.animate([
      { transform: 'scale(.1)', opacity: 0 },
      { opacity: 1, offset: .32 },
      { opacity: .85, offset: .55 },
      { transform: `scale(${(raio / 400).toFixed(2)})`, opacity: 0 },
    ], { duration: 1700, delay: 160, easing: 'cubic-bezier(.35, .3, .4, 1)' })
  }, [setor, menu])
  return <>
    <div className="ms-ambiente" data-setor={setor} aria-hidden="true"><i ref={onda}/></div>
    <div className="ms-fundo" data-setor={setor} aria-hidden="true"><i/></div>
  </>
}
