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
const GEO = ['d', 'x', 'y', 'x1', 'x2', 'y1', 'y2', 'cx', 'cy', 'width', 'height', 'points']
const FORA = '.ms-cursor, .ms-fantasma, defs, clipPath'
const TEMPO = { duration: DURA, easing: CURVA }
const px = v => `${v}px`
const num = (el, a) => parseFloat(el.getAttribute(a)) || 0
const emMovimento = new WeakMap() // svg → até quando
const vivo = el => (emMovimento.get(el.closest('svg')) || 0) > performance.now() && el.getAnimations().some(a => a.id === 'ms-mov')
const desvio = el => { const t = getComputedStyle(el).transform; if (t === 'none') return [0, 0]; const m = new DOMMatrix(t); return [m.e, m.f] }
const animar = (el, quadros, tempo = TEMPO) => el.animate(quadros, { id: 'ms-mov', ...tempo })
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
    e.itens.set(`${el.tagName}${traco}|${v}`, { el: guardar ? el.cloneNode(true) : el, v, pos, op, linha, dono: el })
  }
  for (const e of Object.values(eixos)) {
    // a reta valor → posição sai das duas marcas mais afastadas do mesmo tipo
    let lista = [...e.itens.values()].filter(m => !m.linha)
    if (lista.length < 2) lista = [...e.itens.values()].filter(m => m.linha)
    if (lista.length < 2) continue
    const p = lista.reduce((a, m) => (m.v < a.v ? m : a)), q = lista.reduce((a, m) => (m.v > a.v ? m : a))
    if (p.v === q.v) continue
    e.a = (q.pos - p.pos) / (q.v - p.v); e.b = p.pos - e.a * p.v
  }
  return eixos
}
// Leva um ponto da escala nova para a antiga. Sem relação entre as duas (outra
// moeda, outra unidade), devolve null e as marcas só trocam no lugar.
function volta(antes, depois) {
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
function fantasma(svg, el, quadros, tempo, recorte) {
  const caixa = document.createElementNS(NS, 'g')
  if (recorte) caixa.setAttribute('clip-path', recorte)
  caixa.append(el)
  camada(svg, el.matches('[data-x], [data-y]')).append(caixa)
  const some = () => { const g = caixa.parentNode; caixa.remove(); if (g && !g.firstChild) g.remove() }
  const a = el.animate(quadros, { ...tempo, fill: 'forwards' })
  a.onfinish = some; a.oncancel = some
  return caixa
}

// Limites da área do gráfico, em cada direção, pelas linhas de grade
function limites(depois, vert) {
  let de = Infinity, ate = -Infinity
  for (const e of Object.values(depois)) for (const m of e.itens.values()) {
    const v = !m.linha ? (e.vert === vert ? [m.pos] : []) : e.vert === vert ? [m.pos] : vert ? [num(m.el, 'y1'), num(m.el, 'y2')] : [num(m.el, 'x1'), num(m.el, 'x2')]
    for (const q of v) { de = Math.min(de, q); ate = Math.max(ate, q) }
  }
  return [de - 6, ate + 6]
}
// Fração do caminho feita fora do gráfico, para a marca não passar por cima do resto
const fora = (longe, perto, [de, ate]) => {
  const borda = longe < de ? de : longe > ate ? ate : null
  return borda === null || Math.abs(longe - perto) < 1 ? 0 : entre((longe - borda) / (longe - perto), 0, .9)
}

function moverEixos(svg, antes, depois, planos) {
  for (const g of new Set([...Object.keys(antes), ...Object.keys(depois)])) {
    const A = antes[g], D = depois[g], f = volta(A, D), vert = (D || A).vert
    const mexe = d => (vert ? `translate(0px, ${d}px)` : `translate(${d}px, 0px)`)
    const troca = !!A && !f // escalas sem relação
    const lim = limites(depois, vert)
    D?.itens.forEach((m, k) => {
      const era = troca ? null : A?.itens.get(k), de = era ? era.pos : f ? f(m.pos) : m.pos, d = de - m.pos
      const surge = !era || era.op < .98, prop = m.linha ? 'strokeOpacity' : 'opacity'
      if (Math.abs(d) < .3 && !surge) return
      parar(m.el, true)
      planos.push(() => {
        if (Math.abs(d) >= .3) animar(m.el, { transform: [mexe(d), 'none'] })
        const espera = Math.max(.25, fora(de, m.pos, lim))
        if (surge) animar(m.el, era ? [{ [prop]: era.op }, {}] : [{ [prop]: 0 }, { [prop]: 0, offset: espera }, { [prop]: 1, offset: Math.min(1, espera + .5) }, { [prop]: 1 }])
      })
    })
    A?.itens.forEach((m, k) => {
      if ((!troca && D?.itens.has(k)) || m.op < .05) return
      // para onde esta marca iria na escala nova
      const alvo = f ? D.a * m.v + D.b : m.pos, base = num(m.el, m.linha ? (vert ? 'y1' : 'x1') : vert ? 'y' : 'x')
      const prop = m.linha ? 'strokeOpacity' : 'opacity', ultimo = Math.min(.55, 1 - fora(alvo, m.pos, lim))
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
const ultimos = p => (p.match(/-?[\d.]+/g) || []).map(Number)
function moverForma(el, velho, planos, lim) {
  const tem = a => velho.has(a), era = a => (tem(a) ? parseFloat(velho.get(a)) || 0 : num(el, a))
  const andando = vivo(el), c = andando ? getComputedStyle(el) : null
  if (el.tagName === 'circle' || el.tagName === 'rect') {
    const props = el.tagName === 'circle' ? ['cx', 'cy'] : ['x', 'y', 'width', 'height']
    const q = {}
    for (const p of props) { const de = c ? parseFloat(c[p]) : era(p), ate = num(el, p); if (Math.abs(de - ate) > .2) q[p] = [px(Math.max(p === 'x' || p === 'y' || p[0] === 'c' ? -1e5 : 0, de)), px(ate)] }
    if (andando) parar(el)
    if (Object.keys(q).length) planos.push(() => { animar(el, comRecorte(q, el.tagName === 'rect' && recorte(el, lim))) })
    return
  }
  let dx = 0, dy = 0
  if (el.tagName === 'text') { dx = era('x') - num(el, 'x'); dy = era('y') - num(el, 'y') }
  else if (el.tagName === 'line') {
    dx = era('x1') - num(el, 'x1'); dy = era('y1') - num(el, 'y1')
    if (Math.abs(era('x2') - num(el, 'x2') - dx) > .5 || Math.abs(era('y2') - num(el, 'y2') - dy) > .5) return
  } else if (el.tagName === 'polygon' && tem('points')) {
    const a = ultimos(velho.get('points')), b = ultimos(el.getAttribute('points') || '')
    dx = a[0] - b[0]; dy = a[1] - b[1]
  }
  if (c) { const [ax, ay] = desvio(el); dx += ax; dy += ay }
  if (!Number.isFinite(dx + dy) || Math.hypot(dx, dy) < .3) return
  if (c) parar(el)
  planos.push(() => { animar(el, { transform: [`translate(${dx}px, ${dy}px)`, 'none'] }) })
}
// Gráfico sem recorte próprio: segura o que passa da área enquanto se move
function recorte(el, lim) {
  if (!lim || el.closest('[clip-path]')) return null
  const [[x0, x1], [y0, y1]] = lim
  return `polygon(${x0}px ${y0}px, ${x1}px ${y0}px, ${x1}px ${y1}px, ${x0}px ${y1}px) view-box`
}
const comRecorte = (q, r) => (r ? { ...q, clipPath: [r, r] } : q)
const comoCaminho = q => q.map(d => `path("${d}")`)
function moverLinha(p, velho, planos, lim, fundo) {
  const novo = p.getAttribute('d')
  if (!velho || !novo || velho === novo) return
  const andando = vivo(p), de = andando ? getComputedStyle(p).d.replace(/^path\("|"\)$/g, '') : velho
  if (andando) parar(p)
  const q = transicaoDe(de, novo, fundo), r = recorte(p, lim)
  planos.push(() => {
    if (q) animar(p, comRecorte({ d: comoCaminho(q) }, r))
    else animar(p, [{ opacity: 0 }, {}])
  })
}
// linha que acabou de entrar (ou que está saindo): acompanha a troca de escala
function acompanhar(p, fx, fy, planos, lim) {
  if (p.tagName === 'rect') {
    const x = num(p, 'x'), y = num(p, 'y'), w = num(p, 'width'), h = num(p, 'height'), q = {}
    if (fx) { q.x = [px(fx(x)), px(x)]; q.width = [px(fx(x + w) - fx(x)), px(w)] }
    if (fy) { q.y = [px(fy(y)), px(y)]; q.height = [px(Math.max(0, fy(y + h) - fy(y))), px(h)] }
    parar(p, true)
    planos.push(() => { animar(p, comRecorte(q, recorte(p, lim))) })
    return
  }
  const d = p.getAttribute('d'), r = d && ler(d)
  if (!r || !r.x.length || r.x.length > MAX_PONTOS) return
  const q = passar(r, fx ? r.x.map(fx) : r.x, fy ? r.y.map(fy) : r.y, r.x, r.y)
  planos.push(() => animar(p, comRecorte({ d: comoCaminho(q) }, recorte(p, lim))))
}
const SAINDO = '[class*=leaving]'

// ── Vigia ────────────────────────────────────────────────────────────────────
export function mover() {
  if (!CSS.supports('d', 'path("M0,0L1,1")')) return () => {}
  let toque = -1e9, fotos = new Map()
  const alvo = document.getElementById('conteudo')
  // guarda os eixos como estão na tela, logo antes de o gráfico responder ao clique
  const tocou = e => {
    if (!e.isTrusted || calmo()) return
    const agora = performance.now()
    if (e.type === 'click' && agora - toque < 60) return
    toque = agora
    fotos = new Map()
    for (const svg of alvo.querySelectorAll('svg[data-graf]')) {
      const r = svg.getBoundingClientRect()
      if (r.bottom > -100 && r.top < innerHeight + 100) fotos.set(svg, { eixos: lerEixos(svg, true), degrades: lerDegrades(svg) })
    }
  }
  const olho = new MutationObserver(ms => {
    // só quando a mudança vem de um clique; redimensionar a janela não anima
    if (performance.now() - toque > 1500 || document.documentElement.hasAttribute('data-ampliando') || calmo()) return
    const porSvg = new Map()
    const de = svg => { let g = porSvg.get(svg); if (!g) porSvg.set(svg, g = { attrs: new Map(), novos: [], fora: [] }); return g }
    for (const m of ms) {
      const t = m.target, svg = t.closest?.('svg[data-graf]')
      if (!svg || t.closest(FORA)) continue
      if (m.type === 'attributes') {
        const g = de(svg)
        let a = g.attrs.get(t)
        if (!a) g.attrs.set(t, a = new Map())
        if (!a.has(m.attributeName) && m.oldValue != null) a.set(m.attributeName, m.oldValue)
      } else {
        for (const n of m.addedNodes) if (n.nodeType === 1 && n.isConnected && !n.matches(FORA)) de(svg).novos.push(n)
        for (const n of m.removedNodes) if (n.nodeType === 1 && !n.isConnected && !n.matches(FORA)) de(svg).fora.push([n, t])
      }
    }
    // primeiro lê tudo, depois anima: assim o navegador faz a conta uma vez só
    const planos = []
    for (const [svg, { attrs, novos, fora }] of porSvg) {
      if (!svg.isConnected || (!attrs.size && !novos.length && !fora.length)) continue
      const foto = fotos.get(svg), antes = foto?.eixos, depois = lerEixos(svg)
      let fx = null, fy = null
      const lim = Object.keys(depois).length ? [limites(depois, false), limites(depois, true)] : null
      const fundo = lim && svg.querySelector('path[fill^="url"]') ? lim[1][1] - 6 : null
      if (antes) {
        const gs = Object.keys(depois), ys = gs.filter(g => g[0] === 'y')
        const util = g => { const f = volta(antes[g], depois[g]); return f && (Math.abs(f(0)) > .3 || Math.abs(f(500) - 500) > .3) ? f : null }
        fx = util('x|'); fy = ys.length === 1 ? util(ys[0]) : null
        moverEixos(svg, antes, depois, planos)
        moverDegrades(svg, foto.degrades, planos)
        fotos.delete(svg)
      }
      const nascidos = new Set(novos)
      const novo = el => { for (let x = el; x && x !== svg; x = x.parentElement) if (nascidos.has(x)) return true; return false }
      for (const [el, velho] of attrs) {
        if (!el.isConnected || el.hasAttribute('data-x') || el.hasAttribute('data-y') || novo(el)) continue
        if (el.tagName !== 'path') moverForma(el, velho, planos, lim)
        else if (el.getAttribute('stroke') !== 'transparent') moverLinha(el, velho.get('d'), planos, lim, fundo)
      }
      if (fx || fy) for (const n of nascidos) for (const p of n.matches('path, rect') ? [n] : n.querySelectorAll(fx ? 'path, rect' : 'path')) {
        if (p.isConnected && p.getAttribute('stroke') !== 'transparent' && p.getAttribute('fill') !== 'transparent' && (fx || p.tagName === 'path')) acompanhar(p, fx, fy, planos, lim)
      }
      // o que entrou sem animação própria aparece aos poucos
      for (const n of nascidos) if (n.isConnected && !n.closest('.ms-fantasma') && !novo(n.parentElement) && n.matches('path, g, rect, circle, line, text, polygon') && !n.matches('[data-x], [data-y]') && !n.querySelector('[data-x], [data-y]') && !n.closest('.chart-svg')) {
        if (!n.getAnimations({ subtree: true }).some(a => a instanceof CSSAnimation)) planos.push(() => animar(n, [{ opacity: 0 }, {}], { duration: 320, easing: 'ease-out' }))
      }
      // o que saiu sem despedida própria esmaece no lugar
      const anos = new Set(novos.map(n => n.dataset?.ano).filter(Boolean))
      for (const [n, pai] of fora) {
        if (n.matches(SAINDO) || n.querySelector(SAINDO) || pai.closest(SAINDO) || /reverse/.test(n.getAttribute('style')) || anos.has(n.dataset?.ano)
          || n.matches('[data-x], [data-y]') || n.querySelector('[data-x], [data-y]') || !(n.matches('path, rect, circle, line, text, polygon') || n.querySelector('path, rect, circle, line, text, polygon'))) continue
        const c = n.cloneNode(true)
        for (const e of [c, ...c.querySelectorAll('*')]) { e.style.animation = 'none'; if (e.getAttribute('stroke') === 'transparent' || e.getAttribute('fill') === 'transparent') e.setAttribute('visibility', 'hidden') }
        const barras = fx && (c.matches('rect') || (c.querySelector('rect') && !c.querySelector('text, path')))
        planos.push(() => {
          const corte = pai.closest('[clip-path]')?.getAttribute('clip-path')
          if (!barras) return fantasma(svg, c, [{ opacity: 1 }, { opacity: 0 }], { duration: 260, easing: 'ease-out' }, corte)
          // barras vão para onde estariam na escala nova
          const k = fx(1) - fx(0), r = recorte(pai, lim)
          c.style.transformBox = 'view-box'; c.style.transformOrigin = '0 0'
          const g = fantasma(svg, c, [{ transform: 'none', opacity: 1 }, { opacity: 0, offset: .6 }, { transform: `matrix(${1 / k}, 0, 0, 1, ${-fx(0) / k}, 0)`, opacity: 0 }], TEMPO, corte)
          if (r) g.style.clipPath = r
        })
      }
    }
    paradas.forEach(a => a.cancel()); paradas = []
    planos.forEach(f => f())
    // enquanto se move, o gráfico fica em camada própria e com pintura mais leve
    if (planos.length) for (const svg of porSvg.keys()) {
      const fim = performance.now() + DURA + 50
      emMovimento.set(svg, fim)
      svg.setAttribute('data-movendo', '')
      setTimeout(() => { if (emMovimento.get(svg) === fim) svg.removeAttribute('data-movendo') }, DURA + 60)
    }
  })
  olho.observe(alvo, { subtree: true, childList: true, attributes: true, attributeFilter: GEO, attributeOldValue: true })
  const quando = ['mouseup', 'click', 'dblclick']
  for (const t of quando) window.addEventListener(t, tocou, true)
  return () => { olho.disconnect(); for (const t of quando) window.removeEventListener(t, tocou, true) }
}
