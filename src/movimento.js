// Movimento dos gráficos quando a escala ou os dados mudam.
//
// Linhas, grade, números do eixo, barras e marcadores andam juntos, na mesma
// curva e no mesmo tempo. O gráfico já nasce no lugar final (React); aqui só se
// anima o caminho entre o que estava na tela e o que passou a estar.
//
// Nos eixos, data-y e data-x dizem o valor de cada marca. Com eles se compara a
// escala antiga com a nova: a marca que continua desliza até o novo lugar; a que
// chega vem de onde estaria na escala antiga; a que sai vai para onde estaria na nova.

const calmo = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const entre = (v, a, b) => Math.max(a, Math.min(b, v))
const DURA = 620, CURVA = 'cubic-bezier(.4, 0, .15, 1)', MAX_PONTOS = 40000
// { c: comandos, x, y, z: fechado }; guarda as últimas leituras, porque o desenho
// novo de agora é o antigo da próxima troca
const lidos = new Map()
const ler = d => {
  let p = lidos.get(d)
  if (p !== undefined) { lidos.delete(d); lidos.set(d, p); return p }
  // a área é a mesma linha mais a base: aproveita a leitura de uma para a outra
  const z = d.endsWith('Z')
  for (const [outro, q] of lidos) {
    if (!q || q.c.length < 200) continue
    if (z && !q.z && d.startsWith(outro)) {
      const f = decompor(`M${d.slice(outro.length + 1)}`)
      if (f && f.c.length === 2) p = { c: [...q.c, 'L', 'L'], x: q.x.concat(f.x), y: q.y.concat(f.y), z: 1 }
    } else if (!z && q.z === 1 && outro.startsWith(d) && outro[d.length] === 'L' && (outro.slice(d.length).match(/L/g) || []).length === 2) {
      const n = q.c.length - 2
      p = { c: q.c.slice(0, n), x: q.x.slice(0, n), y: q.y.slice(0, n), z: 0 }
    }
    if (p) break
  }
  p ??= decompor(d)
  lidos.set(d, p)
  if (lidos.size > 60) lidos.delete(lidos.keys().next().value)
  return p
}
function decompor(d) {
  const c = [], x = [], y = [], n = d.length
  let cmd = 'M', z = 0, i = 0, meio = false
  while (i < n) {
    const k = d.charCodeAt(i)
    if (k === 32 || k === 44 || k === 10) { i++; continue }
    if (k === 77 || k === 76) { cmd = d[i++]; continue }
    if (k === 90) { z++; i++; continue }
    if (!(k === 45 || k === 46 || (k > 47 && k < 58))) return null // curva ou outro comando
    // número lido dígito a dígito: recortar o texto a cada ponto pesa nas séries longas
    let j = k === 45 ? i + 1 : i, v = 0, casa = 0, q
    for (; j < n; j++) {
      q = d.charCodeAt(j)
      if (q > 47 && q < 58) { v = v * 10 + q - 48; casa *= 10 } else if (q === 46 && !casa) casa = 1; else break
    }
    if (casa > 1) v /= casa
    if (k === 45) v = -v
    if (q === 101 && j < n) { // notação científica, rara
      const f = /^[-\d.e+]+/.exec(d.slice(i, i + 40))[0]
      v = +f; j = i + f.length
    }
    if (meio) y.push(v); else { c.push(cmd); x.push(v); cmd = 'L' }
    meio = !meio; i = j
  }
  return x.length === y.length ? { c, x, y, z } : null
}
const dec = v => Math.round(v * 10) / 10
const escrever = (p, x, y) => { let s = ''; for (let i = 0; i < p.c.length; i++) s += p.c[i] + dec(x[i]) + ',' + dec(y[i]); return p.z ? s + 'Z' : s }
// Séries diárias têm milhares de pontos, muito mais do que cabe na largura. Só
// durante o movimento, fica o que se vê: o topo e o fundo de cada faixa estreita,
// tanto na escala antiga quanto na nova.
const FAIXA = 3, FOLGA = 30
function passar(p, x0, y0, x1, y1) {
  const n = p.c.length
  if (n < 1200) return [escrever(p, x0, y0), escrever(p, x1, y1)]
  const fica = new Uint8Array(n), larg = 1400
  for (let i = 0; i < n; i++) if (p.c[i] === 'M' || i + 1 === n || p.c[i + 1] === 'M' || (p.z && i > n - 4)) fica[i] = 1
  for (const [x, y] of [[x0, y0], [x1, y1]]) {
    let col = NaN, mi = 0, ma = 0
    const fechar = () => { if (col === col) { fica[mi] = 1; fica[ma] = 1 } }
    for (let i = 0; i < n; i++) {
      const q = Math.floor(entre(x[i], -FOLGA, larg + FOLGA) / FAIXA)
      if (q !== col) { fechar(); col = q; mi = ma = i } else { if (y[i] < y[mi]) mi = i; if (y[i] > y[ma]) ma = i }
    }
    fechar()
  }
  const c = [], a = [[], [], [], []]
  for (let i = 0; i < n; i++) if (fica[i]) { c.push(p.c[i]); a[0].push(x0[i]); a[1].push(y0[i]); a[2].push(x1[i]); a[3].push(y1[i]) }
  const r = { c, z: p.z }
  return [escrever(r, a[0], a[1]), escrever(r, a[2], a[3])]
}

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

// fundo: onde a área termina; o degradê se mede pelo desenho inteiro, então o que
// ainda está fora da tela não pode esticá-lo
function transicaoDe(velho, novo, fundo) {
  const a = ler(velho), b = ler(novo)
  if (!a || !b || a.z !== b.z || a.z > 1 || !a.c.length || !b.c.length) return null
  if (a.c.length === b.c.length && a.c.every((c, i) => c === b.c[i])) return passar(b, a.x, a.y, b.x, b.y)
  if (Math.max(a.c.length, b.c.length) > MAX_PONTOS) return null
  const base = a.z ? 2 : 0 // os dois últimos pontos de uma área são a base
  const nA = a.c.length - base, nB = b.c.length - base
  if (nA < 2 || nB < 2) return null
  const cresce = nB >= nA, longa = cresce ? b : a, curta = cresce ? a : b, nL = Math.max(nA, nB), nC = Math.min(nA, nB)
  const r = encaixe(longa, curta, nL, nC)
  if (r) {
    const x = longa.x.map((v, i) => (i >= r.k && i < r.k + nC ? curta.x[i - r.k] : v * r.ax + r.bx))
    const y = longa.y.map((v, i) => (i >= r.k && i < r.k + nC ? curta.y[i - r.k] : v * r.ay + r.by))
    if (fundo != null) {
      let topo = Infinity
      for (let i = 0; i < nC; i++) topo = Math.min(topo, curta.y[i])
      for (let i = 0; i < nL; i++) if (i < r.k || i >= r.k + nC) y[i] = entre(y[i], topo, fundo)
    }
    if (base) { y[nL] = y[nL + 1] = curta.y[nC]; x[nL] = x[nL - 1]; x[nL + 1] = x[0] }
    return cresce ? passar(longa, x, y, longa.x, longa.y) : passar(longa, longa.x, longa.y, x, y)
  }
  if (a.c.filter(c => c === 'M').length > 1 || b.c.filter(c => c === 'M').length > 1) return null
  const pa = reamostrar(a, nA, 160), pb = reamostrar(b, nB, 160)
  return [escrever(pa, pa.x, pa.y), escrever(pb, pb.x, pb.y)]
}


const NS = 'http://www.w3.org/2000/svg'
const GEO = ['class', 'd', 'x', 'y', 'x1', 'x2', 'y1', 'y2', 'cx', 'cy', 'width', 'height', 'points']
const FORA = '.ms-cursor, .ms-fantasma, defs, clipPath'
const TEMPO = { duration: DURA, easing: CURVA }
const px = v => `${v}px`
const num = (el, a) => parseFloat(el.getAttribute(a)) || 0
const emMovimento = new WeakMap() // svg → até quando
const vivo = el => (emMovimento.get(el.closest('svg')) || 0) > performance.now() && el.getAnimations().some(a => a.id === 'ms-mov')
const desvio = el => { const t = getComputedStyle(el).transform; if (t === 'none') return [0, 0]; const m = new DOMMatrix(t); return [m.e, m.f] }
// o que nasce no meio de uma troca entra no mesmo compasso de quem já está andando
let decorrido = 0
const animar = (el, quadros, tempo = TEMPO) => { const a = el.animate(quadros, { id: 'ms-mov', ...tempo }); if (decorrido) a.currentTime = decorrido; return a }
// a entrada em CSS (esmaecer ao nascer) não pode brigar com o movimento
// Quem vai parar é anotado durante a leitura e só parado no fim: alternar leitura e
// escrita faz o navegador recalcular os estilos a cada elemento
let paradas = []
const parar = (el, entrada) => { for (const a of el.getAnimations()) if (a.id === 'ms-mov' || (entrada && a instanceof CSSAnimation)) paradas.push(a) }

// ── Eixos ────────────────────────────────────────────────────────────────────
// { 'y|': { itens: Map(chave → marca), a, b } }: posição na tela = a × valor + b
function lerEixos(svg, guardar) {
  const eixos = {}
  for (const el of svg.querySelectorAll('[data-y], [data-x]')) {
    if (el.closest('.ms-fantasma')) continue
    const vert = el.hasAttribute('data-y'), v = +el.getAttribute(vert ? 'data-y' : 'data-x')
    if (!Number.isFinite(v)) continue
    const linha = el.tagName === 'line', g = (vert ? 'y|' : 'x|') + (el.dataset.eixo || '')
    let pos = num(el, linha ? (vert ? 'y1' : 'x1') : vert ? 'y' : 'x'), op = 1
    // rótulo deslocado da marca (rental): vale a diferença, não a posição
    if (guardar && vivo(el)) { pos += desvio(el)[vert ? 1 : 0]; const c = getComputedStyle(el); op = +(linha ? c.strokeOpacity : c.opacity) }
    const e = eixos[g] ||= { vert, itens: new Map() }
    const traco = linha ? `${el.getAttribute('class')}${el.getAttribute(vert ? 'x1' : 'y1')}` : el.textContent
    e.itens.set(`${el.tagName}${traco}|${v}`, { el: guardar ? el.cloneNode(true) : el, v, pos, op, linha, area: areaDe(el) })
  }
  const reta = lista => {
    if (lista.length < 2) return null
    const p = lista.reduce((a, m) => (m.v < a.v ? m : a)), q = lista.reduce((a, m) => (m.v > a.v ? m : a))
    if (p.v === q.v) return null
    const a = (q.pos - p.pos) / (q.v - p.v)
    return [a, p.pos - a * p.v]
  }
  for (const e of Object.values(eixos)) {
    // a reta valor → posição sai das duas marcas mais afastadas do mesmo tipo
    const itens = [...e.itens.values()]
    e.rt = reta(itens.filter(m => !m.linha)); e.rl = reta(itens.filter(m => m.linha))
    const r = e.rl || e.rt
    if (r) [e.a, e.b] = r
  }
  return eixos
}
// Leva um ponto da escala nova para a antiga. Sem relação entre as duas (outra
// moeda, outra unidade), devolve null e as marcas só trocam no lugar.
function volta(antes, depois, txt) {
  if (txt !== undefined && antes && depois) { // na régua própria do rótulo ou da linha
    const p = txt ? antes.rt : antes.rl, q = txt ? depois.rt : depois.rl
    if (p && q) { antes = { a: p[0], b: p[1] }; depois = { a: q[0], b: q[1], vert: depois.vert } }
  }
  if (!antes?.a || !depois?.a) return null
  const r = antes.a / depois.a
  if (!(r > 0) || (depois.vert && (r > 5 || r < .2))) return null
  return p => antes.a * ((p - depois.b) / depois.a) + antes.b
}

// Marcas de eixo que saem ficam atrás do desenho; o resto, na frente
function camada(svg, atras) {
  let g = svg.querySelector(`:scope > .ms-fantasma${atras ? '.is-atras' : ':not(.is-atras)'}`)
  if (!g) { g = document.createElementNS(NS, 'g'); g.setAttribute('class', atras ? 'ms-fantasma is-atras' : 'ms-fantasma'); g.setAttribute('aria-hidden', 'true'); atras ? svg.prepend(g) : svg.append(g) }
  return g
}
function fantasma(svg, el, quadros, tempo, recorte, vaga) {
  const caixa = document.createElementNS(NS, 'g')
  if (recorte) caixa.setAttribute('clip-path', recorte)
  caixa.append(el)
  // quem saiu fica na mesma altura da pilha em que estava
  if (vaga?.parentNode === svg) { const g = document.createElementNS(NS, 'g'); g.setAttribute('class', 'ms-fantasma'); g.setAttribute('aria-hidden', 'true'); g.append(caixa); svg.insertBefore(g, vaga) }
  else camada(svg, el.matches('[data-x], [data-y]')).append(caixa)
  const some = () => { const g = caixa.parentNode; caixa.remove(); if (g && !g.firstChild) g.remove() }
  const a = el.animate(quadros, { ...tempo, fill: 'forwards' })
  a.onfinish = some; a.oncancel = some
  return caixa
}

// Área do gráfico: nada que se move passa destas linhas
const areaDe = el => { const a = el.closest('[data-area]')?.dataset.area.split(' ').map(Number); return a?.length === 4 && a.every(Number.isFinite) ? a : null }
const naTela = (e, txt, v) => { const r = txt ? e.rt : e.rl; return r ? r[0] * v + r[1] : null }
// limites de uma marca; o rótulo pode ficar um pouco deslocado da linha dele
function limites(m, e) {
  const a = m.area
  if (!a) return [-1e6, 1e6]
  const t = !m.linha && naTela(e, true, m.v), l = !m.linha && naTela(e, false, m.v), off = t && l ? t - l : 0
  return e.vert ? [a[1] + off - 1, a[3] + off + 1] : [a[0] + off - 1, a[2] + off + 1]
}
// Fração do caminho feita fora do gráfico, para a marca não passar por cima do resto
const fora = (longe, perto, [de, ate]) => {
  const borda = longe < de ? de : longe > ate ? ate : null
  return borda === null || Math.abs(longe - perto) < 1 ? 0 : entre((longe - borda) / (longe - perto), 0, .996)
}

function moverEixos(svg, antes, depois, planos) {
  for (const g of new Set([...Object.keys(antes), ...Object.keys(depois)])) {
    const A = antes[g], D = depois[g], ft = volta(A, D, true), fl = volta(A, D, false), vert = (D || A).vert
    const mexe = d => (vert ? `translate(0px, ${d}px)` : `translate(${d}px, 0px)`)
    const troca = !!A && !fl && !ft // escalas sem relação
    D?.itens.forEach((m, k) => {
      const f = m.linha ? fl : ft
      const era = troca ? null : A?.itens.get(k), de = era ? era.pos : f ? f(m.pos) : m.pos, d = de - m.pos
      const surge = !era || era.op < .98, prop = m.linha ? 'strokeOpacity' : 'opacity'
      if (Math.abs(d) < .3 && !surge) return
      parar(m.el, true)
      planos.push(() => {
        if (Math.abs(d) >= .3) animar(m.el, { transform: [mexe(d), 'none'] })
        const espera = Math.max(.25, fora(de, m.pos, limites(m, D)))
        if (surge) animar(m.el, era ? [{ [prop]: era.op }, {}] : [{ [prop]: 0 }, { [prop]: 0, offset: espera }, { [prop]: 1, offset: Math.min(1, espera + .5) }, { [prop]: 1 }])
      })
    })
    A?.itens.forEach((m, k) => {
      if ((!troca && D?.itens.has(k)) || m.op < .05) return
      // para onde esta marca iria na escala nova
      const f = m.linha ? fl : ft, r = f && ((m.linha ? D.rl : D.rt) || [D.a, D.b])
      const alvo = f ? r[0] * m.v + r[1] : m.pos, base = num(m.el, m.linha ? (vert ? 'y1' : 'x1') : vert ? 'y' : 'x')
      const prop = m.linha ? 'strokeOpacity' : 'opacity', ultimo = Math.min(.55, 1 - fora(alvo, m.pos, limites(m, A)))
      planos.push(() => {
        m.el.style.animation = 'none'
        fantasma(svg, m.el, [{ transform: mexe(m.pos - base), [prop]: m.op }, { [prop]: 0, offset: ultimo }, { transform: mexe(alvo - base), [prop]: 0 }], TEMPO)
      })
    })
  }
}

// ── Degradês ─────────────────────────────────────────────────────────────────
// A cor da área depende da escala. Atributo de degradê não anima sozinho, então
// ele acompanha o andamento quadro a quadro.
const correndo = new WeakMap() // elemento → { atributo: { escrito, alvo } }
const partesDoDegrade = svg => [...svg.querySelectorAll('linearGradient[gradientUnits="userSpaceOnUse"], linearGradient stop')]
const ATR = el => (el.tagName === 'stop' ? ['offset'] : ['y1', 'y2'])
const lerDegrades = svg => new Map(partesDoDegrade(svg).map(el => [el, ATR(el).map(a => el.getAttribute(a))]))
function moverDegrades(svg, antes, planos) {
  const mudam = []
  for (const el of partesDoDegrade(svg)) {
    const era = antes.get(el)
    if (era) ATR(el).forEach((a, i) => {
      const agora = el.getAttribute(a), c = correndo.get(el)?.[a]
      const alvo = c && c.escrito === agora ? c.alvo : agora
      const de = parseFloat(era[i]), ate = parseFloat(alvo)
      if (Number.isFinite(de) && Number.isFinite(ate) && Math.abs(de - ate) > .2) mudam.push({ el, a, de, ate, alvo, un: alvo.endsWith('%') ? '%' : '' })
    })
  }
  if (!mudam.length) return
  planos.push(() => {
    const vez = {}, guia = animar(svg, [{}, {}])
    const por = (m, v) => { const c = correndo.get(m.el) || {}; c[m.a] = { escrito: v, alvo: m.alvo, vez }; correndo.set(m.el, c); m.el.setAttribute(m.a, v) }
    const passo = primeiro => {
      const p = guia.effect.getComputedTiming().progress
      for (const m of mudam) {
        const c = correndo.get(m.el)?.[m.a]
        // outra troca assumiu, ou o React já escreveu um valor novo
        if (!primeiro && (c?.vez !== vez || m.el.getAttribute(m.a) !== c.escrito)) continue
        por(m, p === null ? m.alvo : `${(m.de + (m.ate - m.de) * p).toFixed(2)}${m.un}`)
      }
      if (p !== null && svg.isConnected) requestAnimationFrame(() => passo(false))
    }
    passo(true)
  })
}

// ── Linhas, barras e marcadores ──────────────────────────────────────────────
// Recorte exato na área do gráfico enquanto se move, para quem não tem o seu
function recorte(el) {
  const a = !el.closest('[clip-path]') && !el.matches('.rx-dashed-line, .rx-stat-mean') && areaDe(el)
  return a ? `polygon(${a[0]}px ${a[1] - 1}px, ${a[2]}px ${a[1] - 1}px, ${a[2]}px ${a[3] + 1}px, ${a[0]}px ${a[3] + 1}px) view-box` : null
}
const comRecorte = (q, r) => (r ? { ...q, clipPath: [r, r] } : q)
const comoCaminho = q => q.map(d => `path("${d}")`)
const numeros = p => (p.match(/-?[\d.]+/g) || []).map(Number)
const igual = p => p
// Leva uma forma de uma posição a outra. `de` e `ate` levam cada ponto do desenho
// atual do elemento para onde ele começa e para onde termina.
function deslocar(el, de, ate, extra = {}) {
  const [x0, y0] = de, [x1, y1] = ate, q = { ...extra }
  const par = (k, a, b) => { if (Math.abs(a - b) > .2 || Math.abs(b - num(el, k)) > .2) q[k] = [px(a), px(b)] }
  if (el.tagName === 'path') {
    const r = ler(el.getAttribute('d') || '')
    if (!r || !r.x.length || r.x.length > MAX_PONTOS) return Object.keys(q).length ? q : null
    q.d = comoCaminho(passar(r, r.x.map(x0), r.y.map(y0), r.x.map(x1), r.y.map(y1)))
  } else if (el.tagName === 'rect') {
    const x = num(el, 'x'), y = num(el, 'y'), w = num(el, 'width'), h = num(el, 'height')
    par('x', x0(x), x1(x)); par('width', Math.max(0, x0(x + w) - x0(x)), Math.max(0, x1(x + w) - x1(x)))
    par('y', y0(y), y1(y)); par('height', Math.max(0, y0(y + h) - y0(y)), Math.max(0, y1(y + h) - y1(y)))
  } else if (el.tagName === 'circle') {
    par('cx', x0(num(el, 'cx')), x1(num(el, 'cx'))); par('cy', y0(num(el, 'cy')), y1(num(el, 'cy')))
  } else {
    const [x, y] = el.tagName === 'text' ? [num(el, 'x'), num(el, 'y')] : el.tagName === 'line' ? [num(el, 'x1'), num(el, 'y1')] : numeros(el.getAttribute('points') || '')
    if (!Number.isFinite(x + y)) return null
    const t0 = `translate(${x0(x) - x}px, ${y0(y) - y}px)`, t1 = `translate(${x1(x) - x}px, ${y1(y) - y}px)`
    // texto e marcador não se recortam: do lado de fora ficam apagados
    const a = areaDe(el), sobra = (p, q, i) => (a ? fora(p, q, [a[i] - 8, a[i + 2] + 8]) : 0)
    const f0 = Math.max(sobra(x0(x), x1(x), 0), sobra(y0(y), y1(y), 1)), f1 = Math.max(sobra(x1(x), x0(x), 0), sobra(y1(y), y0(y), 1))
    if (f0) return [{ transform: t0, opacity: 0 }, { opacity: 0, offset: f0 }, { transform: t1 }]
    if (f1) return [{ transform: t0 }, { opacity: 0, offset: 1 - f1 }, { transform: t1, opacity: 0 }]
    q.transform = [t0, t1]
  }
  if (el.tagName !== 'text' && Object.keys(q).length) { const r = recorte(el); if (r) q.clipPath = [r, r] }
  return Object.keys(q).length ? q : null
}
const FORMAS = 'path, rect, circle, line, text, polygon'
const formas = n => (n.matches(FORMAS) ? [n] : [...n.querySelectorAll(FORMAS)])
// antes de qual elemento do gráfico o que saiu continua desenhado
const vagaDe = (svg, pai, n) => {
  const temDepois = n => { for (; n; n = n.nextSibling) if (n.nodeType === 1 && formas(n).some(e => !oculto(e))) return true; return false }
  if (pai === svg) return n?.isConnected ? n : null
  let g = pai
  while (g && g.parentNode !== svg) g = g.parentNode
  return !g ? null : n?.isConnected && temDepois(n) ? g : g.nextSibling
}
const oculto = el => el.getAttribute('stroke') === 'transparent' || (el.getAttribute('fill') === 'transparent' && !el.getAttribute('stroke'))

function moverForma(el, velho, planos) {
  const era = a => (velho.has(a) ? parseFloat(velho.get(a)) || 0 : num(el, a))
  const andando = vivo(el), c = andando ? getComputedStyle(el) : null
  if (andando) parar(el)
  if (el.tagName === 'circle' || el.tagName === 'rect') {
    const q = {}
    for (const p of el.tagName === 'circle' ? ['cx', 'cy'] : ['x', 'y', 'width', 'height']) {
      const de = c ? parseFloat(c[p]) : era(p), ate = num(el, p)
      if (Math.abs(de - ate) > .2) q[p] = [px(de), px(ate)]
    }
    if (Object.keys(q).length) planos.push(() => animar(el, comRecorte(q, recorte(el))))
    return
  }
  // de onde estava para onde está, com esticamento quando a linha muda de tamanho
  let m = new DOMMatrix()
  if (el.tagName === 'text') m = m.translate(era('x') - num(el, 'x'), era('y') - num(el, 'y'))
  else if (el.tagName === 'line') {
    const [x1, x2, y1, y2] = ['x1', 'x2', 'y1', 'y2'].map(a => num(el, a)), [a1, a2, b1, b2] = ['x1', 'x2', 'y1', 'y2'].map(era)
    const sx = Math.abs(x2 - x1) > .5 ? (a2 - a1) / (x2 - x1) : 1, sy = Math.abs(y2 - y1) > .5 ? (b2 - b1) / (y2 - y1) : 1
    m = new DOMMatrix([sx, 0, 0, sy, a1 - sx * x1, b1 - sy * y1])
  } else if (velho.has('points')) {
    const a = numeros(velho.get('points')), b = numeros(el.getAttribute('points') || '')
    m = m.translate(a[0] - b[0], a[1] - b[1])
  }
  if (c && c.transform !== 'none') m = new DOMMatrix(c.transform).multiply(m)
  if (![m.a, m.d, m.e, m.f].every(Number.isFinite) || (Math.hypot(m.e, m.f) < .3 && Math.abs(m.a - 1) + Math.abs(m.d - 1) < .001)) return
  planos.push(() => animar(el, { transform: [m.toString(), 'matrix(1, 0, 0, 1, 0, 0)'] }))
}
function moverLinha(p, velho, planos, fundo, ctx) {
  const novo = p.getAttribute('d')
  if (!velho || !novo || velho === novo) return
  const andando = vivo(p), de = andando ? getComputedStyle(p).d.replace(/^path\("|"\)$/g, '') : velho
  if (andando) parar(p)
  const q = transicaoDe(de, novo, fundo), r = recorte(p)
  if (q) { planos.push(() => animar(p, comRecorte({ d: comoCaminho(q) }, r))); return }
  // desenhos sem correspondência: o antigo sai andando e o novo entra andando
  const c = p.cloneNode(true); c.setAttribute('d', de)
  sair(p.ownerSVGElement, c, p.parentElement, planos, ctx)
  const e = deslocar(p, ctx.entra(p), [igual, igual]) || {}
  planos.push(() => animar(p, { ...e, opacity: [0, getComputedStyle(p).opacity] }))
}
// o que saiu vai para onde estaria na escala nova, apagando
function sair(svg, c, lugar, planos, ctx, visto, vaga) {
  for (const e of [c, ...c.querySelectorAll('*')]) { e.style.animation = 'none'; e.style.transition = 'none'; if (oculto(e)) e.setAttribute('visibility', 'hidden') }
  const eixo = lugar.closest?.('[data-eixo]')?.dataset.eixo, area = areaDe(lugar), corte = lugar.closest?.('[clip-path]')?.getAttribute('clip-path')
  if (visto) formas(c).forEach((e, i) => { const v = visto[i]; if (!v) return; if (v.d) e.setAttribute('d', v.d); if (v.traco) { e.style.strokeDasharray = 1; e.style.strokeDashoffset = v.traco }; if (v.clip) e.style.clipPath = v.clip; e.style.opacity = v.op; e.style.fillOpacity = v.enche })
  let forca = 1 // o grupo de onde saiu podia estar esmaecido
  for (let x = lugar; x && x !== svg && x.nodeType === 1; x = x.parentElement) forca *= +getComputedStyle(x).opacity
  const g = document.createElementNS(NS, 'g')
  g.append(c) // o grupo apaga; a forma guarda a própria transparência
  planos.push(() => {
    const some = ctx.escala ? { ...TEMPO } : { duration: 260, easing: 'ease-out' }
    const caixa = fantasma(svg, g, ctx.escala ? [{ opacity: forca }, { opacity: 0, offset: .7 }, { opacity: 0 }] : [{ opacity: forca }, { opacity: 0 }], some, corte, vaga)
    if (eixo && !c.dataset.eixo) caixa.setAttribute('data-eixo', eixo)
    if (area) caixa.setAttribute('data-area', area.join(' '))
    if (ctx.escala) for (const e of formas(c)) { const q = !oculto(e) && deslocar(e, [igual, igual], ctx.sai(e)); if (q) e.animate(q, { ...TEMPO, fill: 'forwards' }) }
  })
}
const SAINDO = '[class*=leaving]'
// Linha que muda de ideia no meio (some e volta): continua de onde estava
function retomar(el, v, planos) {
  const css = el.getAnimations().filter(a => a instanceof CSSAnimation)
  if (!css.length) return
  const sai = el.matches(SAINDO), traco = css.some(a => /draw/.test(a.animationName) && a.animationName !== 'rx-undraw-fill')
  css.forEach(a => paradas.push(a))
  const enche = el.getAttribute('fill') !== 'none'
  const q = traco && el.getAttribute('fill') === 'none'
    ? [{ strokeDasharray: '1', strokeDashoffset: v.traco || 0 }, { strokeDasharray: '1', strokeDashoffset: sai ? 1 : 0 }]
    : enche ? [{ fillOpacity: v.enche }, { fillOpacity: sai ? 0 : el.getAttribute('fill-opacity') || 1 }] : [{ opacity: v.op }, { opacity: sai ? 0 : el.getAttribute('opacity') || 1 }]
  planos.push(() => animar(el, q, { duration: 500, easing: 'ease-out', fill: sai ? 'forwards' : 'none' }))
}

// ── Vigia ────────────────────────────────────────────────────────────────────
// O que está na tela neste instante, para quem for interrompido no meio
function fotografar(svg) {
  const m = new Map()
  if (!svg.getAnimations({ subtree: true }).some(a => a.playState === 'running' && a.effect.getComputedTiming().progress !== null)) return m
  for (const el of svg.querySelectorAll(FORMAS)) {
    if (el.closest(FORA) || oculto(el) || !el.getAnimations().length) continue
    const c = getComputedStyle(el)
    m.set(el, { op: c.opacity, enche: c.fillOpacity, d: el.tagName === 'path' ? c.d.replace(/^path\("|"\)$/g, '') : '', traco: c.strokeDasharray === '1px' || c.strokeDasharray === '1' ? parseFloat(c.strokeDashoffset) || 0 : 0, clip: /^inset/.test(c.clipPath) ? c.clipPath : '' })
  }
  return m
}
// Troca do gráfico inteiro (outra fonte, sazonal ↔ contínuo): o antigo se dissolve por cima
let numero = 0
function dissolver(velho, novo, caixa) {
  const cartao = novo.closest('.card') || novo.parentElement
  if (!caixa || !cartao) return
  const c = velho.cloneNode(true), fim = `-v${++numero}`, base = cartao.getBoundingClientRect()
  c.querySelectorAll('.ms-cursor, .ms-fantasma').forEach(e => e.remove())
  c.removeAttribute('data-graf'); c.setAttribute('aria-hidden', 'true')
  for (const e of c.querySelectorAll('[id]')) e.id += fim
  for (const e of c.querySelectorAll('*')) {
    e.style.animation = 'none'; e.style.transition = 'none'
    for (const a of ['fill', 'stroke', 'clip-path']) { const v = e.getAttribute(a); if (v?.startsWith('url(#')) e.setAttribute(a, v.replace(')', `${fim})`)) }
  }
  if (getComputedStyle(cartao).position === 'static') cartao.style.position = 'relative'
  c.classList.add('ms-antigo')
  c.style.cssText += `;position:absolute;pointer-events:none;margin:0;left:${caixa.left - base.left - cartao.clientLeft}px;top:${caixa.top - base.top - cartao.clientTop}px;width:${caixa.width}px;height:${caixa.height}px`
  cartao.append(c)
  const a = animar(c, [{ opacity: 1 }, { opacity: 0 }], { duration: 320, easing: 'ease-out', fill: 'forwards' })
  a.onfinish = a.oncancel = () => c.remove()
}

export function mover() {
  if (!CSS.supports('d', 'path("M0,0L1,1")')) return () => {}
  let toque = -1e9, fotos = new Map()
  const alvo = document.getElementById('conteudo')
  // guarda o gráfico como está na tela, logo antes de ele responder ao clique
  const tocou = e => {
    if (!e.isTrusted || calmo() || (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ')) return
    const agora = performance.now()
    if (e.type === 'click' && agora - toque < 60) return
    toque = agora
    fotos = new Map()
    for (const svg of alvo.querySelectorAll('svg[data-graf]')) {
      const r = svg.getBoundingClientRect()
      if (r.bottom > -100 && r.top < innerHeight + 100) fotos.set(svg, { eixos: lerEixos(svg, true), degrades: lerDegrades(svg), visto: fotografar(svg), caixa: r, cartao: svg.closest('.card') })
    }
  }
  const olho = new MutationObserver(ms => {
    // só quando a mudança vem de um clique; redimensionar a janela não anima
    if (performance.now() - toque > 1500 || document.documentElement.hasAttribute('data-ampliando') || calmo()) return
    const porSvg = new Map(), sairam = []
    const de = svg => { let g = porSvg.get(svg); if (!g) porSvg.set(svg, g = { attrs: new Map(), novos: [], fora: [] }); return g }
    for (const m of ms) {
      const t = m.target, svg = t.closest?.('svg[data-graf]')
      if (!svg && m.type === 'childList') for (const n of m.removedNodes) if (n.nodeType === 1 && !n.isConnected) for (const v of n.matches('svg[data-graf]') ? [n] : n.querySelectorAll('svg[data-graf]')) sairam.push(v)
      if (!svg || t.closest(FORA)) continue
      if (m.type === 'attributes') {
        if (m.attributeName === 'class' && t === svg) continue
        const g = de(svg)
        let a = g.attrs.get(t)
        if (!a) g.attrs.set(t, a = new Map())
        if (!a.has(m.attributeName) && m.oldValue != null) a.set(m.attributeName, m.oldValue)
      } else {
        for (const n of m.addedNodes) if (n.nodeType === 1 && n.isConnected && !n.matches(FORA)) de(svg).novos.push(n)
        for (const n of m.removedNodes) if (n.nodeType === 1 && !n.isConnected && !n.matches(FORA)) de(svg).fora.push([n, t, m.nextSibling])
      }
    }
    for (const v of sairam) {
      const f = fotos.get(v), novo = f?.cartao?.isConnected && f.cartao.querySelector('svg[data-graf]')
      if (novo && !fotos.has(novo)) dissolver(v, novo, f.caixa)
      fotos.delete(v)
    }
    // primeiro lê tudo, depois anima: assim o navegador faz a conta uma vez só
    for (const [svg, { attrs, novos, fora }] of porSvg) {
      if (!svg.isConnected || (!attrs.size && !novos.length && !fora.length)) continue
      const planos = [], foto = fotos.get(svg)
      if (!foto) continue
      let depois = lerEixos(svg)
      // segunda leva da mesma troca: segue a escala da primeira, no mesmo compasso
      const passou = foto.inicio ? performance.now() - foto.inicio : 0
      const mudouEixo = [...attrs.keys()].some(e => e.hasAttribute('data-x') || e.hasAttribute('data-y')) || novos.some(n => n.matches('[data-x], [data-y]') || n.querySelector('[data-x], [data-y]'))
      const segue = foto.inicio && !mudouEixo && passou < DURA
      const antes = segue || !foto.inicio ? foto.eixos : lerEixos(svg, true)
      decorrido = segue ? passou : 0
      const memo = {}
      const util = (g, inv) => memo[g + inv] ??= (() => { const f = inv ? volta(depois[g], antes[g] && { ...antes[g], vert: antes[g].vert }) : volta(antes[g], depois[g]); return { f: f || igual, ok: !!f } })()
      const eixoDe = e => { const g = `y|${e.closest('[data-eixo]')?.dataset.eixo || ''}`; return depois[g] || antes[g] ? g : null }
      const troca = (e, inv) => { const y = eixoDe(e); return [util('x|', inv).f, y ? util(y, inv).f : igual] }
      const mexeu = [...new Set([...Object.keys(antes), ...Object.keys(depois)])].some(g => { const { f, ok } = util(g, false); return ok && (Math.abs(f(0)) > .3 || Math.abs(f(500) - 500) > .3) })
      const ctx = { escala: mexeu, entra: e => troca(e, false), sai: e => troca(e, true) }
      const fundo = svg.querySelector('path[fill^="url"]') ? areaDe(svg)?.[3] : null
      if (!segue) { moverEixos(svg, antes, depois, planos); moverDegrades(svg, foto.inicio ? lerDegrades(svg) : foto.degrades, planos) }
      const nascidos = new Set(novos)
      const novo = el => { for (let x = el; x && x !== svg; x = x.parentElement) if (nascidos.has(x)) return true; return false }
      for (const [el, velho] of attrs) {
        if (!el.isConnected || el.hasAttribute('data-x') || el.hasAttribute('data-y') || novo(el)) continue
        if (velho.has('class') && foto.visto.has(el) && el.matches(FORMAS)) retomar(el, foto.visto.get(el), planos)
        if (oculto(el)) continue
        if (el.tagName === 'path') moverLinha(el, velho.get('d'), planos, fundo, ctx)
        else if ([...velho.keys()].some(k => k !== 'class')) moverForma(el, velho, planos)
      }
      for (const n of nascidos) {
        if (!n.isConnected || n.closest('.ms-fantasma') || (n.parentElement !== svg && novo(n.parentElement))) continue
        if (n.matches('[data-x], [data-y]') || n.querySelector('[data-x], [data-y]')) continue
        const css = n.getAnimations({ subtree: true }).some(a => a instanceof CSSAnimation)
        if (mexeu) for (const e of formas(n)) {
          if (oculto(e)) continue
          const q = deslocar(e, ctx.entra(e), [igual, igual])
          if (!q) continue
          if (e.tagName === 'rect') { parar(e, true); q.opacity = [0, getComputedStyle(e).opacity] }
          planos.push(() => animar(e, q))
        }
        if (!css && !n.closest('.chart-svg') && n.matches(`g, ${FORMAS}`)) planos.push(() => animar(n, [{ opacity: 0 }, {}], { duration: 320, easing: 'ease-out' }))
      }
      // o que saiu sem despedida própria
      const anos = new Set(novos.map(n => n.dataset?.ano).filter(Boolean))
      for (const [n, pai, depoisDele] of fora) {
        if (n.matches(SAINDO) || n.querySelector(SAINDO) || pai.closest(SAINDO) || /reverse/.test(n.getAttribute('style')) || anos.has(n.dataset?.ano)
          || n.matches('[data-x], [data-y]') || n.querySelector('[data-x], [data-y]') || !formas(n).length) continue
        const c = n.cloneNode(true)
        if (n.dataset.eixo) c.dataset.eixo = n.dataset.eixo
        sair(svg, c, pai, planos, ctx, foto.visto.size ? formas(n).map(e => foto.visto.get(e)) : null, vagaDe(svg, pai, depoisDele))
      }
      foto.inicio ||= performance.now()
      if (mudouEixo && !segue) { foto.inicio = performance.now(); foto.eixos = antes }
      paradas.forEach(a => a.cancel()); paradas = []
      planos.forEach(f => f())
      decorrido = 0
      // enquanto se move, o gráfico fica em camada própria e com pintura mais leve
      if (planos.length) {
        const fim = performance.now() + DURA + 50
        emMovimento.set(svg, fim)
        svg.setAttribute('data-movendo', '')
        setTimeout(() => { if (emMovimento.get(svg) === fim) svg.removeAttribute('data-movendo') }, DURA + 60)
      }
    }
  })
  olho.observe(alvo, { subtree: true, childList: true, attributes: true, attributeFilter: GEO, attributeOldValue: true })
  const quando = ['mouseup', 'click', 'dblclick', 'keydown']
  for (const t of quando) window.addEventListener(t, tocou, true)
  return () => { olho.disconnect(); for (const t of quando) window.removeEventListener(t, tocou, true) }
}
