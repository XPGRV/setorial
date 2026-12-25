import { calmo } from './grafico.jsx'

// A tela de carregamento vira a página: cada peça parte de onde estava na espera.
// O nome do setor encolhe até a trilha, o nome da aba é digitado, os cartões
// crescem e o topo das barras de espera se molda até ser a linha do gráfico.
// Só anima cópias e propriedades passageiras; no fim, sobra a página comum.

const CURVA = 'cubic-bezier(.3, .05, .12, 1)'
const VOO = 560 // cartões, título e barras
const TRACO = 360 // quanto as outras linhas do gráfico esperam
const MOLDE = 760 // das barras à linha principal
const LETRA = 42

const caixa = el => { const { left, top, width, height } = el.getBoundingClientRect(); return { left, top, width, height } }

// Chamar logo antes da troca, com a tela de espera ainda no lugar
export function fotografarEspera() {
  const espera = document.querySelector('#conteudo .ms-espera')
  if (!espera || calmo() || document.hidden) return null
  const h1 = espera.querySelector('h1'), p = espera.querySelector('.ms-cabeca p'), selo = document.querySelector('.ms-topo .ds-badge')
  return {
    titulo: { el: h1.cloneNode(true), ...texto(h1), cor: getComputedStyle(h1).color },
    aviso: { el: p.cloneNode(true), ...texto(p) },
    selo: selo && caixa(selo),
    cartoes: [...espera.querySelectorAll('.ms-osso')].map(c => ({ ...caixa(c), barras: [...c.children].map(b => ({ ...caixa(b), op: +getComputedStyle(b).opacity })) })),
  }
}
// a caixa do texto em si, e não a do bloco, que ocupa a linha toda
function texto(el) {
  const r = document.createRange()
  r.selectNodeContents(el)
  const s = getComputedStyle(el)
  return { ...caixa(r), estilo: { font: s.font, letterSpacing: s.letterSpacing, color: s.color, lineHeight: s.lineHeight } }
}

export function chegar(foto) {
  const conteudo = document.getElementById('conteudo'), app = document.querySelector('.ms-app')
  if (!foto || !conteudo?.querySelector('.ms-cabeca')) return
  const camada = document.createElement('div')
  camada.className = 'ms-chegada'
  camada.setAttribute('aria-hidden', 'true')
  // do tamanho da página: uma peça que sai por baixo não cria barra de rolagem
  camada.style.height = `${Math.max(app.offsetHeight, window.innerHeight)}px`
  app.append(camada)
  const zero = caixa(camada)
  const animas = []
  const anima = (el, quadros, op) => { const a = el.animate(quadros, { fill: 'backwards', easing: CURVA, ...op }); animas.push(a); return a }
  // peça solta, posicionada na página
  const peca = (el, { left, top, width, height }) => {
    el.classList.add('ms-peca')
    Object.assign(el.style, { left: `${left - zero.left}px`, top: `${top - zero.top}px`, ...(width != null && { width: `${width}px`, height: `${height}px` }) })
    camada.append(el)
    return el
  }

  try {
    // o topo já estava na tela: nada nele entra de novo
    document.querySelector('.ms-topo')?.getAnimations({ subtree: true }).forEach(a => { if (a instanceof CSSAnimation && a.effect.getTiming().iterations === 1) a.finish() })
    titulo(foto, conteudo.querySelector('.ms-cabeca'), peca, anima)
    selo(foto, document.querySelector('.ms-topo .ds-badge'), anima)
    const letreiro = conteudo.querySelector('.rx-ticker')
    if (letreiro) anima(letreiro, [{ clipPath: 'inset(0 50% 0 50% round 16px)', opacity: 0 }, { clipPath: 'inset(0 0 0 0 round 16px)', opacity: 1 }], { duration: 520, delay: 160 })
    const novos = [...conteudo.querySelectorAll('.main > .card')]
    foto.cartoes.forEach((velho, i) => novos[i] ? cartao(velho, novos[i], i, peca, anima) : sumir(velho, peca, anima))
  } catch (erro) { console.error(erro); animas.forEach(a => a.cancel()) }

  const fim = () => { clearTimeout(prazo); window.removeEventListener('pointerdown', apressar, true); camada.remove() }
  // quem já quer mexer não espera a animação
  const apressar = () => animas.forEach(a => { try { a.finish() } catch {} })
  const prazo = setTimeout(fim, 2600)
  window.addEventListener('pointerdown', apressar, true)
  Promise.allSettled(animas.map(a => a.finished)).then(fim)
}

function titulo(foto, cabeca, peca, anima) {
  const trilha = cabeca.querySelector('.ms-trilha'), h1 = cabeca.querySelector('h1')
  if (trilha) {
    const T = foto.titulo, para = texto(trilha), k = para.width / T.width
    const g = peca(T.el, T)
    Object.assign(g.style, T.estilo)
    const alvo = `translate(${para.left - T.left}px, ${para.top + para.height / 2 - T.top - T.height * k / 2}px) scale(${k})`
    anima(g, { transform: ['none', alvo] }, { duration: VOO, fill: 'both' })
    anima(g, { color: [T.cor, para.estilo.color] }, { duration: VOO * .8, fill: 'both', easing: 'ease-in-out' })
    // chegando, a cópia passa o lugar à trilha de verdade, do mesmo tamanho
    anima(g, { opacity: [1, 0] }, { duration: 120, delay: VOO - 100, fill: 'both', easing: 'linear' })
    anima(trilha, { opacity: [0, 1] }, { duration: 120, delay: VOO - 120, easing: 'linear' })
  }
  const a = peca(foto.aviso.el, foto.aviso)
  Object.assign(a.style, foto.aviso.estilo)
  anima(a, { opacity: [1, 0], transform: ['none', 'translateY(6px)'] }, { duration: 180, fill: 'both', easing: 'ease-out' })
  digitar(h1, peca, anima, trilha ? 300 : 0)
}

// O nome da aba entra letra a letra, com o cursor andando na frente. É o próprio
// título, recortado até a letra da vez; em duas linhas, a de cima fica inteira.
function digitar(h1, peca, anima, atraso) {
  const c = caixa(h1), pontos = [], r = document.createRange()
  const nos = document.createTreeWalker(h1, NodeFilter.SHOW_TEXT)
  while (nos.nextNode()) for (let i = 0; i < nos.currentNode.length; i++) {
    r.setStart(nos.currentNode, i); r.setEnd(nos.currentNode, i + 1)
    const q = r.getClientRects(), l = q[q.length - 1]
    if (l?.width) pontos.push({ x: l.right - c.left, y: l.top - c.top, h: l.height, de: l.left - c.left })
  }
  if (!pontos.length) return
  const n = pontos.length, passo = Math.min(LETRA, 760 / n), total = passo * (n + 1)
  const ini = { ...pontos[0], x: pontos[0].de }
  // até a letra p: as linhas de cima inteiras e a dela só até ali
  const recorte = p => { const cima = p.y > pontos[0].y + 4 ? p.y + p.h * .08 : -20, w = c.width + 20, baixo = p.y + p.h * 1.1; return `polygon(-20px -20px, ${w}px -20px, ${w}px ${cima}px, ${p.x}px ${cima}px, ${p.x}px ${baixo}px, -20px ${baixo}px)` }
  const ate = [ini, ...pontos]
  const op = { duration: total, delay: atraso, easing: 'linear' }
  const degraus = fn => [...ate.map((p, i) => ({ ...fn(p), offset: i / (n + 1), easing: 'step-end' })), { ...fn(ate[n]), offset: 1 }]
  anima(h1, degraus(p => ({ clipPath: recorte(p) })), op)
  const cursor = peca(document.createElement('i'), { left: c.left + ini.x + 3, top: c.top + ini.y + ini.h * .16, width: 3, height: ini.h * .68 })
  cursor.className += ' ms-cursor-texto'
  anima(cursor, degraus(p => ({ transform: `translate(${p.x - ini.x}px, ${p.y - ini.y}px)` })), { ...op, fill: 'both' })
  anima(cursor, [{ opacity: 0 }, { opacity: 1, offset: .04 }, { opacity: 1, offset: .82 }, { opacity: 0 }], { duration: total + 420, delay: atraso - 80, fill: 'both', easing: 'linear' })
}

// "Dados em dia" se alarga e a idade dos dados aparece no espaço que abriu
function selo({ selo: velho }, novo, anima) {
  if (!velho || !novo) return
  const w = novo.getBoundingClientRect().width, idade = novo.querySelector('.ds-badge-label small')
  if (Math.abs(w - velho.width) < 2 || !idade) return
  const fixo = { minWidth: 0, justifyContent: 'flex-start', overflow: 'hidden', whiteSpace: 'nowrap' }
  anima(novo, [{ ...fixo, width: `${velho.width}px` }, { ...fixo, width: `${w}px` }], { duration: 480, delay: 260 })
  anima(idade, { opacity: [0, 1] }, { duration: 300, delay: 480, easing: 'ease-out' })
}

const barraDe = (b, peca) => {
  const g = peca(document.createElement('i'), b)
  g.className += ' ms-barra-voo'
  return g
}

function cartao(velho, novo, i, peca, anima) {
  // a entrada comum do cartão deslocaria a medida
  if (!novo.hasAttribute('data-surgindo')) novo.style.animation = 'none'
  const n = caixa(novo)
  if (novo.hasAttribute('data-surgindo') || n.top > window.innerHeight - 60) return sumir(velho, peca, anima, n.top - velho.top)
  // medidas com o cartão já no lugar dele, antes de qualquer movimento
  const svg = novo.querySelector('svg[data-graf], svg[data-area]')
  const area = svg && areaNaTela(svg), linha = area && linhaPrincipal(svg)
  const raio = getComputedStyle(novo).borderTopLeftRadius, sobra = Math.max(0, n.height - velho.height), dura = VOO + i * 60
  // o cartão sai do lugar e do tamanho da espera
  const corpo = anima(novo, [
    { transform: `translate(${velho.left - n.left}px, ${velho.top - n.top}px)`, clipPath: `inset(0 0 ${sobra}px 0 round ${raio})` },
    { transform: 'none', clipPath: `inset(0 0 0 0 round ${raio})` },
  ], { duration: dura })
  corpo.finished.then(() => anima(novo, { boxShadow: ['0 0 0 transparent', getComputedStyle(novo).boxShadow] }, { duration: 260, easing: 'ease-out' }), () => {})

  // a faixa colorida desce sobre o cartão e o conteúdo dela vem em seguida
  const faixa = novo.querySelector(':scope > .card-head')
  let desce = null
  if (faixa) {
    if (novo.hasAttribute('data-destaque')) desce = anima(faixa, { clipPath: ['inset(0 0 100% 0 round 0 0 22px 22px)', 'inset(0 0 0 0 round 0 0 22px 22px)'] }, { duration: 460, delay: 80 })
    const partes = [...(faixa.firstElementChild?.children || []), ...[...faixa.children].slice(1)]
    partes.forEach((e, k) => anima(e, { opacity: [0, 1], translate: ['0 8px', '0 0'] }, { duration: 380, delay: 260 + k * 60 }))
  }
  for (const e of novo.children) if (e !== faixa && !e.contains(svg) && !e.matches('.ms-tinta')) anima(e, { opacity: [0, 1] }, { duration: 320, delay: TRACO + 120, easing: 'ease-out' })
  if (!area) return sumir(velho, peca, anima, n.top - velho.top)
  for (const e of svg.parentElement.children) if (e !== svg && e.matches('.ciclo-legend, .ms-jan')) anima(e, { opacity: [0, 1] }, { duration: 320, delay: TRACO + 120, easing: 'ease-out' })
  // eixos e grade só aparecem quando o cartão já chegou
  anima(svg, { opacity: [0, 1] }, { duration: 160, delay: TRACO - 60, easing: 'linear' })
  svg.getAnimations({ subtree: true }).forEach(a => { if (a instanceof CSSAnimation && a.effect.target !== linha?.no && a.effect.getTiming().iterations === 1) a.currentTime = (a.currentTime || 0) - TRACO })

  // o cabeçalho que desce empurra o topo das barras
  const alturaFaixa = faixa?.offsetHeight || 0
  const teto = () => {
    const c = andou(corpo), f = desce ? andou(desce) : c
    return f ? n.top + (velho.top - n.top) * (1 - c) + alturaFaixa * f : -1e4
  }
  moldar(velho.barras, area, linha, teto, peca, anima)
}

const andou = a => a.effect.getComputedTiming().progress ?? (a.playState === 'finished' ? 1 : 0)
const entre = (a, b, t) => a + (b - a) * t
const trecho = (t, a, b) => Math.max(0, Math.min(1, (t - a) / (b - a)))
const suave = t => t * t * t * (t * (6 * t - 15) + 10)

// As barras se encostam, o topo delas toma a forma da linha principal e o corpo se
// desfaz no caminho. No fim, o traço está ponto a ponto sobre o do gráfico, que
// assume o lugar. Sem linha (gráfico de barras), elas descem até o eixo.
function moldar(barras, area, linha, teto, peca, anima) {
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg')
  svg.setAttribute('class', 'ms-molde')
  peca(svg, { left: 0, top: 0 })
  svg.style.left = svg.style.top = '0'
  const zero = caixa(svg.parentElement), X = x => (x - zero.left).toFixed(1), Y = y => (y - zero.top).toFixed(2)
  const novo = () => svg.appendChild(document.createElementNS(NS, 'path'))
  const larg = (area.right - area.left) / barras.length
  // de cada barra: cantos bem amostrados, meio espaçado
  const formas = barras.map((b, k) => {
    const r = Math.min(9, b.width / 2), borda = [0, .06, .22, .5, 1].map(f => f * r)
    const xs = [...borda, ...Array.from({ length: 11 }, (_, i) => r + (b.width - 2 * r) * (i + 1) / 12), ...borda.map(v => b.width - v).reverse()]
    return { b, no: novo(), pontos: xs.map(x => {
      const d = Math.min(x, b.width - x), canto = d < r ? r - Math.sqrt(r * r - (r - d) ** 2) : 0, fim = area.left + larg * (k + x / b.width)
      return { x: b.left + x, fim, canto, y: linha?.y(fim, larg * .7) ?? area.bottom }
    }) }
  })
  const risco = linha && novo()
  if (risco) risco.style.cssText = `fill:none;stroke:${linha.cor};stroke-width:${linha.peso};stroke-linejoin:round;stroke-linecap:${linha.ponta}`
  // cada pedaço sai um pouco depois do vizinho à esquerda
  const passo = (t, x) => suave(trecho(t, .2 * trecho(x, area.left, area.right), .8 + .2 * trecho(x, area.left, area.right)))
  const topoDe = x => barras[Math.max(0, Math.min(barras.length - 1, Math.floor((x - area.left) / larg)))].top

  const a = anima(svg, { opacity: [1, 1] }, { duration: MOLDE, fill: 'both', easing: 'linear' })
  if (linha) anima(linha.no, { strokeOpacity: [0, 0] }, { duration: MOLDE, easing: 'linear' })
  // milhares de pontos não fazem diferença em movimento; no fim entram todos
  const salto = linha ? Math.ceil(linha.pontos.length / 420) : 1
  const leve = salto > 1 ? linha.pontos.filter(([m], i, l) => m === 'M' || i % salto === 0 || i === l.length - 1) : linha?.pontos
  const pintar = () => {
    const t = andou(a), alto = teto(), cor = linha?.cor || 'var(--accent)'
    for (const { b, no, pontos } of formas) {
      const cima = [], baixo = []
      for (const p of pontos) {
        const e = passo(t, p.fim), x = X(entre(p.x, p.fim, e)), c = p.canto * (1 - e), chao = entre(b.top + b.height, area.bottom, e)
        cima.push(`${x},${Y(Math.min(chao, Math.max(alto, entre(b.top, p.y, e)) + c))}`)
        baixo.unshift(`${x},${Y(chao - c)}`)
      }
      no.setAttribute('d', `M${cima.join('L')}L${baixo.join('L')}Z`)
      no.style.fill = `color-mix(in oklab, ${cor} ${Math.round(trecho(t, 0, .6) * 100)}%, var(--tinta))`
      no.style.fillOpacity = entre(b.op, .2, trecho(t, 0, .4)) * (1 - trecho(t, .5, .95))
    }
    if (risco) {
      risco.setAttribute('d', (t > .9 ? linha.pontos : leve).map(([m, x, y]) => `${m}${X(x)},${Y(Math.max(alto, entre(topoDe(x), y, passo(t, x))))}`).join(''))
      risco.style.strokeOpacity = trecho(t, .3, .7) * linha.forca
    }
  }
  pintar()
  const quadro = () => {
    if (!svg.isConnected) return
    pintar()
    if (a.playState === 'finished' || a.playState === 'idle') svg.remove()
    else requestAnimationFrame(quadro)
  }
  requestAnimationFrame(quadro)
}

// cartão de espera que não tem par à vista: segue para o lugar dele e some
function sumir(velho, peca, anima, desce = 40) {
  const c = document.createElement('div')
  c.className = 'ms-cartao-voo'
  peca(c, velho)
  anima(c, { transform: ['none', `translateY(${desce}px)`], opacity: [1, 0] }, { duration: VOO, fill: 'both' })
  for (const b of velho.barras) anima(barraDe(b, peca), { transform: ['none', `translateY(${desce}px)`], opacity: [b.op, 0] }, { duration: VOO, fill: 'both' })
}

function areaNaTela(svg) {
  const a = svg.dataset.area?.split(' ').map(Number), m = svg.getScreenCTM()
  if (!a || !m) return null
  const p = (x, y) => new DOMPoint(x, y).matrixTransform(m), i = p(a[0], a[1]), f = p(a[2], a[3])
  return { left: i.x, top: i.y, right: f.x, bottom: f.y }
}

// a linha principal do gráfico (a mais grossa), em pontos da tela
function linhaPrincipal(svg) {
  const linhas = [...svg.querySelectorAll('path[fill=none][stroke]')].filter(p => p.getAttribute('stroke') !== 'transparent' && !p.closest('.ms-cursor, .ms-fantasma, defs') && p.getAttribute('d'))
  const peso = p => parseFloat(getComputedStyle(p).strokeWidth) || 0
  const no = linhas.reduce((m, l) => (!m || peso(l) > peso(m) ? l : m), null)
  if (!no) return null
  const m = no.getScreenCTM(), d = no.getAttribute('d'), tela = (x, y) => { const q = new DOMPoint(x, y).matrixTransform(m); return [q.x, q.y] }
  let pontos
  if (/^[ML\d\s.,-]+$/.test(d)) pontos = [...d.matchAll(/([ML]?)\s*(-?[\d.]+)[\s,]+(-?[\d.]+)/g)].map(([, c, x, y], i) => [i ? c || 'L' : 'M', ...tela(+x, +y)])
  else {
    const total = no.getTotalLength(), N = 240
    pontos = Array.from({ length: N + 1 }, (_, i) => { const q = no.getPointAtLength(total * i / N); return [i ? 'L' : 'M', ...tela(q.x, q.y)] })
  }
  if (pontos.length < 2) return null
  const s = getComputedStyle(no), n = pontos.length - 1
  // o traço de verdade, escondido até lá, termina de entrar junto com a troca
  for (const a of no.getAnimations()) if (a instanceof CSSAnimation) { const { duration, delay } = a.effect.getTiming(); a.currentTime = Math.max(0, delay + duration - MOLDE) }
  return {
    no, pontos, cor: s.stroke, ponta: s.strokeLinecap, peso: peso(no) * (no.getAttribute('vector-effect') || s.vectorEffect !== 'none' ? 1 : m.a), forca: +s.strokeOpacity * +s.opacity,
    // `folga`: até quanto além das pontas ainda vale o último valor
    y: (x, folga) => {
      if (x < pontos[0][1] - folga || x > pontos[n][1] + folga) return null
      const i = pontos.findIndex(q => q[1] >= x)
      if (i < 1) return pontos[i < 0 ? n : 0][2]
      const [, ax, ay] = pontos[i - 1], [, bx, by] = pontos[i]
      return bx > ax ? ay + (by - ay) * (x - ax) / (bx - ax) : by
    },
  }
}
