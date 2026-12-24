// Interações que valem para todos os gráficos, sem mexer em cada um deles:
//   1. a data sob o cursor é marcada também nos outros gráficos da aba
//   2. arrastar de uma data a outra mostra a variação entre elas
//   3. a linha se ajusta ao trocar o período, em vez de trocar de uma vez
// Os valores mostrados são os que o próprio gráfico pôs no cartão de leitura
// (data-v); nada é recalculado a partir dos textos.

const calmo = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const GRAFICO = '#conteudo svg[data-eixo]'
const svgDe = alvo => alvo?.closest?.('svg[data-eixo]')
const eixoDe = svg => JSON.parse(svg.dataset.eixo)
const entre = (v, a, b) => Math.max(a, Math.min(b, v))

// ── 1. Cursor sincronizado ───────────────────────────────────────────────────
// Posição de um x da tela no eixo do gráfico: fração do ano ou data em anos.
function dataEm(e, r, x) {
  const f = entre(((x - r.left) * (e.W / r.width) - e.x0) / (e.x1 - e.x0), 0, 1)
  if (e.tipo === 'ano') return (Math.round(f * (e.n - 1)) + .5) / e.n
  const t = e.t0 + f * (e.t1 - e.t0)
  return e.p ? (Math.round(t * e.p) + .5) / e.p : t // meio do período escolhido
}
// O contrário. Devolve null quando a data não existe no outro gráfico.
function xDe(e, r, data) {
  let f
  if (e.tipo === 'ano') f = e.n > 1 ? Math.floor(data * e.n) / (e.n - 1) : 0
  else {
    const t = e.p ? Math.floor(data * e.p + 1e-6) / e.p : data
    const folga = e.p ? .5 / e.p : .02
    if (t < e.t0 - folga || t > e.t1 + folga) return null
    f = (t - e.t0) / ((e.t1 - e.t0) || 1)
  }
  return r.left + (e.x0 + entre(f, 0, 1) * (e.x1 - e.x0)) * (r.width / e.W)
}
const simular = (svg, tipo, x, y) => svg.dispatchEvent(new MouseEvent(tipo, { bubbles: true, clientX: x, clientY: y, relatedTarget: tipo === 'mouseout' ? document.body : null }))

function sincronizar() {
  let quadro = 0, ultimo = null
  const marcados = new Set()
  // a posição dos gráficos só muda ao rolar: guardada, evita refazer a página a cada movimento
  let posicoes = new Map(), ondeY = -1, quando = 0
  const caixa = svg => {
    const agora = performance.now()
    if (window.scrollY !== ondeY || agora - quando > 400) { posicoes = new Map(); ondeY = window.scrollY; quando = agora }
    if (!posicoes.has(svg)) posicoes.set(svg, svg.getBoundingClientRect())
    return posicoes.get(svg)
  }
  const soltar = svg => { marcados.delete(svg); if (svg.isConnected) { simular(svg, 'mouseout', 0, 0); svg.parentElement.removeAttribute('data-sinc') } }
  const passo = () => {
    quadro = 0
    const { svg, x } = ultimo
    if (!svg?.isConnected) { [...marcados].forEach(soltar); return }
    if (marcados.delete(svg)) svg.parentElement.removeAttribute('data-sinc')
    const e = eixoDe(svg), data = dataEm(e, caixa(svg), x)
    const alt = window.innerHeight, cheio = document.querySelector('[data-cheio].card')
    const alvos = [...(cheio || document).querySelectorAll(cheio ? 'svg[data-eixo]' : GRAFICO)].flatMap(outro => {
      if (outro === svg) return []
      const r = caixa(outro)
      if (r.bottom < 60 || r.top > alt || !r.width) return []
      const eo = eixoDe(outro)
      const px = eo.tipo === e.tipo ? xDe(eo, r, data) : null
      return px == null ? [] : [[outro, px, r.top + r.height * .3]]
    })
    const ficam = new Set(alvos.map(a => a[0]))
    marcados.forEach(s => { if (!ficam.has(s)) soltar(s) })
    alvos.forEach(([outro, px, y]) => {
      if (!marcados.has(outro)) { marcados.add(outro); outro.parentElement.setAttribute('data-sinc', '') }
      simular(outro, 'mousemove', px, y)
    })
  }
  // o primeiro movimento do quadro vale na hora; os demais esperam o próximo
  let livre = true
  const pedir = () => {
    if (!livre) { quadro ||= requestAnimationFrame(passo); return }
    livre = false
    requestAnimationFrame(() => { livre = true })
    passo()
  }
  const mover = e => {
    if (!e.isTrusted) return
    const svg = svgDe(e.target)
    // o cartão de leitura e as folgas em volta não contam como saída do gráfico
    if (!svg && !marcados.size) return
    ultimo = { svg, x: e.clientX }
    pedir()
  }
  const sair = () => { if (marcados.size) { ultimo = { svg: null }; pedir() } }
  document.addEventListener('mousemove', mover, true)
  document.documentElement.addEventListener('mouseleave', sair)
  return () => {
    cancelAnimationFrame(quadro)
    document.removeEventListener('mousemove', mover, true)
    document.documentElement.removeEventListener('mouseleave', sair)
    marcados.forEach(soltar)
  }
}

// ── 2. Medir entre dois pontos ───────────────────────────────────────────────
const limpo = el => (el?.textContent || '').replace(/\s+/g, ' ').trim()
function lerCartao(svg) {
  const cartao = svg.parentElement.querySelector(':scope > .hover-card')
  if (!cartao) return null
  const linhas = [...cartao.querySelectorAll('.hover-val[data-v]')].map(v => {
    const nome = [...v.parentElement.children].find(c => c !== v)
    return { nome: limpo(nome), cor: nome && getComputedStyle(nome).color, v: +v.dataset.v, unidade: limpo(v.querySelector('.hover-unit')) || (/%$/.test(limpo(v)) ? '%' : '') }
  })
  const risco = svg.querySelector('.ms-cursor line')
  return linhas.length ? { data: limpo(cartao.querySelector('.hover-month')), linhas, x: risco?.getBoundingClientRect().left } : null
}
const numero = (v, casas) => Math.abs(v).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })
// Percentuais e séries que passam pelo zero: diferença, não variação relativa
export function variacao(a, b, unidade) {
  const d = b - a, sinal = v => (Math.abs(v) < .05 ? '' : v > 0 ? '+' : '−')
  if (unidade.startsWith('%')) return { d, texto: `${sinal(d)}${numero(d, 1)} p.p.` }
  if (a <= 0 || b <= 0) return { d, texto: `${d > 0 ? '+' : d < 0 ? '−' : ''}${numero(d, Math.abs(d) < 10 ? 2 : 1)}${unidade ? ` ${unidade}` : ''}` }
  const p = (b / a - 1) * 100
  return { d: p, texto: `${sinal(p)}${numero(p, 1)}%` }
}

function medirNoArraste() {
  let m = null // { svg, x, de, faixa, painel, andando }
  let quadro = 0
  const fechar = () => {
    cancelAnimationFrame(quadro); quadro = 0
    if (!m) return
    m.faixa?.remove(); m.painel?.remove()
    m.svg.parentElement?.removeAttribute('data-medindo')
    m = null
  }
  const desenhar = () => {
    quadro = 0
    if (!m?.de || !m.svg.isConnected) { fechar(); return }
    const ate = lerCartao(m.svg)
    if (!ate) return
    const caixa = m.svg.parentElement
    if (!m.painel) {
      m.faixa = Object.assign(document.createElement('div'), { className: 'ms-medida-faixa' })
      m.painel = Object.assign(document.createElement('div'), { className: 'ms-medida' })
      m.painel.setAttribute('role', 'status')
      caixa.append(m.faixa, m.painel)
      caixa.setAttribute('data-medindo', '')
    }
    const [a, b] = ate.x < m.de.x ? [ate, m.de] : [m.de, ate]
    const c = caixa.getBoundingClientRect(), s = m.svg.getBoundingClientRect()
    Object.assign(m.faixa.style, { left: `${a.x - c.left}px`, width: `${b.x - a.x}px`, top: `${s.top - c.top}px`, height: `${s.height}px` })
    const titulo = document.createElement('b')
    titulo.textContent = a.data === b.data ? a.data : `${a.data} → ${b.data}`
    const linhas = b.linhas.flatMap(l => {
      const antes = a.linhas.find(o => o.nome === l.nome)
      if (!antes || !Number.isFinite(l.v) || !Number.isFinite(antes.v)) return []
      const { d, texto } = variacao(antes.v, l.v, l.unidade)
      const linha = document.createElement('span')
      if (l.nome) { const n = document.createElement('i'); n.textContent = l.nome; n.style.color = l.cor; linha.append(n) }
      const val = document.createElement('em')
      val.textContent = texto
      val.dataset.sinal = d > 0 ? 'up' : d < 0 ? 'down' : ''
      linha.append(val)
      return [linha]
    })
    m.painel.replaceChildren(titulo, ...linhas)
    const larg = m.painel.offsetWidth, meio = (a.x + b.x) / 2 - c.left
    m.painel.style.left = `${entre(meio - larg / 2, 4, Math.max(4, c.width - larg - 4))}px`
    m.painel.style.top = `${s.top - c.top + 6}px`
  }
  // a leitura do gráfico muda no quadro seguinte ao do mouse
  const pedir = () => { quadro ||= requestAnimationFrame(() => { quadro = requestAnimationFrame(desenhar) }) }
  const baixar = e => {
    fechar()
    const svg = svgDe(e.target)
    if (!svg || e.button !== 0 || !e.isTrusted) return
    m = { svg, x: e.clientX, de: lerCartao(svg) }
  }
  const mover = e => {
    if (!m || m.pronto || !e.isTrusted) return
    if (!(e.buttons & 1)) { if (!m.painel) m = null; return }
    if (!m.andando && Math.abs(e.clientX - m.x) < 6) return
    if (!m.andando) { m.andando = true; getSelection()?.removeAllRanges() }
    pedir()
  }
  const soltarBotao = () => {
    if (!m) return
    if (!m.andando) { m = null; return }
    // onde o arraste já aproxima o período, a medida sai junto com ele
    if (m.svg.hasAttribute('data-zoom')) { fechar(); return }
    m.pronto = true
    // o clique que vem junto com o fim do arraste não deve mudar o gráfico
    const engolir = ev => ev.stopPropagation()
    window.addEventListener('click', engolir, { capture: true, once: true })
    setTimeout(() => window.removeEventListener('click', engolir, true), 0)
  }
  const tecla = e => { if (e.key === 'Escape' && m?.painel) { fechar(); e.stopPropagation() } }
  // com a medida na tela, trocar qualquer opção do gráfico a dispensa (é um clique novo)
  window.addEventListener('mousedown', baixar, true)
  window.addEventListener('mousemove', mover, true)
  window.addEventListener('mouseup', soltarBotao, true)
  window.addEventListener('keydown', tecla, true)
  return () => {
    fechar()
    window.removeEventListener('mousedown', baixar, true)
    window.removeEventListener('mousemove', mover, true)
    window.removeEventListener('mouseup', soltarBotao, true)
    window.removeEventListener('keydown', tecla, true)
  }
}

// ── 3. Linha que se transforma ───────────────────────────────────────────────
const DURA = 620, CURVA = 'cubic-bezier(.4, 0, .15, 1)', MAX_PONTOS = 3200
const ler = d => {
  if (/[^MLZ\d\s.,eE-]/.test(d)) return null
  const c = [], x = [], y = [], re = /([MLZ])|(-?[\d.]+)[\s,]+(-?[\d.]+)/g
  let cmd = 'M', z = 0
  for (let m; (m = re.exec(d));) {
    if (m[1] === 'Z') z++
    else if (m[1]) cmd = m[1]
    else { c.push(cmd); x.push(+m[2]); y.push(+m[3]); cmd = 'L' }
  }
  return { c, x, y, z }
}
const escrever = (p, x, y) => p.c.map((c, i) => `${c}${x[i].toFixed(1)},${y[i].toFixed(1)}`).join('') + (p.z ? 'Z' : '')

// Onde a série curta se encaixa na longa: as duas têm os mesmos pontos em comum,
// só que em outra escala. Devolve a troca de escala ou null.
function encaixe(longa, curta, nL, nC) {
  if (nC < 3) return null
  const amostra = [...new Set(Array.from({ length: 14 }, (_, i) => Math.round(i * (nC - 1) / 13)))]
  const testar = k => {
    const dx = longa.x[k + nC - 1] - longa.x[k]
    if (Math.abs(dx) < .5) return null
    const ax = (curta.x[nC - 1] - curta.x[0]) / dx, bx = curta.x[0] - ax * longa.x[k]
    let sx = 0, sy = 0, sxx = 0, sxy = 0
    for (const i of amostra) {
      if (Math.abs(ax * longa.x[k + i] + bx - curta.x[i]) > 1 + ax * .4) return null
      const a = longa.y[k + i], b = curta.y[i]
      sx += a; sy += b; sxx += a * a; sxy += a * b
    }
    const n = amostra.length, den = n * sxx - sx * sx
    const ay = den > .5 ? (n * sxy - sx * sy) / den : 1, by = (sy - ay * sx) / n
    if (!(ay > 0) || amostra.some(i => Math.abs(ay * longa.y[k + i] + by - curta.y[i]) > 1 + ay * .4)) return null
    return { k, ax, bx, ay, by }
  }
  for (let k = nL - nC; k >= 0; k--) { const r = testar(k); if (r) return r }
  return null
}
// Sem pontos em comum: os dois desenhos com o mesmo número de pontos
function reamostrar(p, n, N) {
  const x = [], y = []
  for (let i = 0, j = 0; i < N; i++) {
    const alvo = p.x[0] + (p.x[n - 1] - p.x[0]) * i / (N - 1)
    while (j < n - 2 && p.x[j + 1] < alvo) j++
    const d = p.x[j + 1] - p.x[j], f = d > 0 ? entre((alvo - p.x[j]) / d, 0, 1) : 0
    x.push(alvo); y.push(p.y[j] + (p.y[j + 1] - p.y[j]) * f)
  }
  for (let i = n; i < p.x.length; i++) { x.push(p.x[i]); y.push(p.y[i]) }
  return { c: x.map((_, i) => (i ? 'L' : 'M')), x, y, z: p.z }
}

export function transicaoDe(velho, novo) {
  const a = ler(velho), b = ler(novo)
  if (!a || !b || a.z !== b.z || a.z > 1 || !a.c.length || !b.c.length) return null
  if (a.c.length === b.c.length && a.c.join() === b.c.join()) return [escrever(a, a.x, a.y), escrever(b, b.x, b.y)]
  if (Math.max(a.c.length, b.c.length) > MAX_PONTOS) return null
  const base = a.z ? 2 : 0 // os dois últimos pontos de uma área são a base
  const nA = a.c.length - base, nB = b.c.length - base
  if (nA < 2 || nB < 2) return null
  const cresce = nB >= nA, longa = cresce ? b : a, curta = cresce ? a : b, nL = Math.max(nA, nB), nC = Math.min(nA, nB)
  const r = encaixe(longa, curta, nL, nC)
  if (r) {
    const x = longa.x.map((v, i) => (i >= r.k && i < r.k + nC ? curta.x[i - r.k] : v * r.ax + r.bx))
    const y = longa.y.map((v, i) => (i >= r.k && i < r.k + nC ? curta.y[i - r.k] : v * r.ay + r.by))
    if (base) { y[nL] = y[nL + 1] = curta.y[nC]; x[nL] = x[nL - 1]; x[nL + 1] = x[0] }
    const outra = escrever(longa, x, y), propria = escrever(longa, longa.x, longa.y)
    return cresce ? [outra, propria] : [propria, outra]
  }
  if (a.c.filter(c => c === 'M').length > 1 || b.c.filter(c => c === 'M').length > 1) return null
  const pa = reamostrar(a, nA, 160), pb = reamostrar(b, nB, 160)
  return [escrever(pa, pa.x, pa.y), escrever(pb, pb.x, pb.y)]
}

function transformar() {
  if (!CSS.supports('d', 'path("M0,0L1,1")')) return () => {}
  let toque = -1e9
  const tocou = e => { if (e.isTrusted) toque = performance.now() }
  const olho = new MutationObserver(ms => {
    // só quando a mudança vem de um clique; redimensionar a janela não anima
    if (performance.now() - toque > 1500 || document.documentElement.hasAttribute('data-ampliando') || calmo()) return
    const trocas = new Map()
    for (const { target: p, oldValue } of ms) {
      if (trocas.has(p) || !oldValue || p.closest('.ms-cursor') || p.getAttribute('stroke') === 'transparent' || p.classList.contains('rx-leaving')) continue
      trocas.set(p, oldValue)
    }
    if (!trocas.size) return
    const feitos = new Set()
    // primeiro lê tudo, depois anima: assim o navegador faz a conta uma vez só
    const planos = [...trocas].flatMap(([p, velho]) => {
      const novo = p.getAttribute('d'), svg = p.closest('svg[data-graf]')
      if (!svg || !novo || novo === velho) return []
      const andando = p.getAnimations().find(x => x.id === 'ms-linha')
      const de = andando ? getComputedStyle(p).d.replace(/^path\("|"\)$/g, '') : velho
      const q = transicaoDe(de, novo)
      return q ? [[p, svg, q, andando]] : []
    })
    for (const [p, svg, q, andando] of planos) {
      andando?.cancel()
      p.animate({ d: q.map(d => `path("${d}")`) }, { id: 'ms-linha', duration: DURA, easing: CURVA })
      feitos.add(svg)
    }
    // eixos e marcas novos entram em esmaecimento, junto com a linha
    feitos.forEach(svg => svg.querySelectorAll('text, circle, polygon').forEach(el => {
      if (!el.closest('.ms-cursor')) el.animate({ opacity: [0, 0, getComputedStyle(el).opacity] }, { duration: DURA, easing: 'ease-out' })
    }))
  })
  olho.observe(document.getElementById('conteudo'), { subtree: true, attributes: true, attributeFilter: ['d'], attributeOldValue: true })
  for (const t of ['mouseup', 'click', 'dblclick']) window.addEventListener(t, tocou, true)
  return () => { olho.disconnect(); for (const t of ['mouseup', 'click', 'dblclick']) window.removeEventListener(t, tocou, true) }
}

export function ligarInteracoes() {
  const fins = [sincronizar(), medirNoArraste(), transformar()]
  return () => fins.forEach(f => f())
}
