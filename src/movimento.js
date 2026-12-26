// Movimento dos gráficos quando a escala ou os dados mudam.
//
// Linhas, grade, números do eixo, barras e marcadores andam juntos, na mesma
// curva e no mesmo tempo. O gráfico já nasce no lugar final (React); aqui só se
// anima o caminho entre o que estava na tela e o que passou a estar.
//
// Nos eixos, data-y e data-x dizem o valor de cada marca. Com eles se compara a
// escala antiga com a nova: a marca que continua desliza até o novo lugar; a que
// chega vem de onde estaria na escala antiga; a que sai vai para onde estaria na nova.

import { encadear } from './encadear.js'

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
const FAIXA = 3, FAIXA_AREA = 20, FOLGA = 30
function principais(p, escalas, faixa) {
  const n = p.c.length, fica = new Uint8Array(n), larg = 1400
  for (let i = 0; i < n; i++) if (p.c[i] === 'M' || i + 1 === n || p.c[i + 1] === 'M' || (p.z && i > n - 4)) fica[i] = 1
  for (const [x, y] of escalas) {
    let col = NaN, mi = 0, ma = 0
    const fechar = () => { if (col === col) { fica[mi] = 1; fica[ma] = 1 } }
    for (let i = 0; i < n; i++) {
      const q = Math.floor(entre(x[i], -FOLGA, larg + FOLGA) / faixa)
      if (q !== col) { fechar(); col = q; mi = ma = i } else { if (y[i] < y[mi]) mi = i; if (y[i] > y[ma]) ma = i }
    }
    fechar()
  }
  return fica
}
function passar(p, x0, y0, x1, y1) {
  if (p.c.length < 1200) return [escrever(p, x0, y0), escrever(p, x1, y1)]
  const fica = principais(p, [[x0, y0], [x1, y1]], p.z ? FAIXA_AREA : FAIXA), so = v => v.filter((_, i) => fica[i]), r = { c: so(p.c), z: p.z }
  return [escrever(r, so(x0), so(y0)), escrever(r, so(x1), so(y1))]
}
// O caminho inteiro que cada linha está fazendo. Quem é interrompido no meio parte
// daqui, com todos os pontos, e não do desenho reduzido que está na tela.
const trajetos = new WeakMap()
const trajeto = (p, x0, y0, x1, y1) => ({ q: passar(p, x0, y0, x1, y1), c: p.c, z: p.z, x0, y0, x1, y1 })
function noMeio(el) {
  const t = trajetos.get(el), k = t?.anim?.playState === 'idle' || t?.anim?.playState === 'finished' ? null : t?.anim?.effect?.getComputedTiming().progress
  if (k == null) return null
  const p = { c: t.c, z: t.z, x: t.x0.map((v, i) => v + (t.x1[i] - v) * k), y: t.y0.map((v, i) => v + (t.y1[i] - v) * k) }
  if (p.c.length < 14000) return p
  const fica = principais(p, [[p.x, p.y], [t.x1, t.y1]], .5), so = v => v.filter((_, i) => fica[i])
  return { c: so(p.c), z: p.z, x: so(p.x), y: so(p.y) }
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
// Sem encaixe (um dia a mais, outra moeda): os dois desenhos ganham os pontos um do
// outro, casados pela posição, e nenhum pico se perde
function casar(a, nA, b, nB) {
  const rel = (p, n) => { const d = p.x[n - 1] - p.x[0] || 1; return i => (p.x[i] - p.x[0]) / d }
  const fa = rel(a, nA), fb = rel(b, nB), t = [], E = 5e-5
  for (let i = 0, j = 0; i < nA || j < nB;) {
    const u = i < nA ? fa(i) : 2, v = j < nB ? fb(j) : 2, m = Math.min(u, v)
    t.push(m)
    if (u <= m + E) i++
    if (v <= m + E) j++
  }
  const em = (p, n, f) => {
    const x = [], y = [], larg = p.x[n - 1] - p.x[0]
    for (let i = 0, j = 0; i < t.length; i++) {
      while (j < n - 2 && f(j + 1) < t[i]) j++
      const d = f(j + 1) - f(j), k = d > 0 ? entre((t[i] - f(j)) / d, 0, 1) : 0
      x.push(p.x[0] + larg * t[i]); y.push(p.y[j] + (p.y[j + 1] - p.y[j]) * k)
    }
    for (let i = n; i < p.x.length; i++) { x.push(p.x[i]); y.push(p.y[i]) }
    return { x, y }
  }
  const p = em(a, nA, fa), q = em(b, nB, fb)
  return trajeto({ c: p.x.map((_, i) => (i ? 'L' : 'M')), z: a.z }, p.x, p.y, q.x, q.y)
}

// fundo: onde a área termina; o degradê se mede pelo desenho inteiro, então o que
// ainda está fora da tela não pode esticá-lo
function transicaoDe(a, b, fundo) {
  if (!a || !b || a.z !== b.z || a.z > 1 || !a.c.length || !b.c.length) return null
  if (a.c.length === b.c.length && a.c.every((c, i) => c === b.c[i])) return trajeto(b, a.x, a.y, b.x, b.y)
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
    return cresce ? trajeto(longa, x, y, longa.x, longa.y) : trajeto(longa, longa.x, longa.y, x, y)
  }
  if (a.c.filter(c => c === 'M').length > 1 || b.c.filter(c => c === 'M').length > 1) return null
  return casar(a, nA, b, nB)
}


const NS = 'http://www.w3.org/2000/svg'
const GEO = ['class', 'd', 'x', 'y', 'x1', 'x2', 'y1', 'y2', 'cx', 'cy', 'width', 'height', 'points']
const FORA = '.ms-cursor, .ms-fantasma, .ms-notas, defs, clipPath' // as anotações andam sozinhas (notas-grafico.jsx)
const TEMPO = { duration: DURA, easing: CURVA }
const px = v => `${v}px`
const num = (el, a) => parseFloat(el.getAttribute(a)) || 0
const emMovimento = new WeakMap() // svg → até quando
const correntes = new WeakMap() // svg → troca em andamento
const vivo = el => (emMovimento.get(el.closest('svg')) || 0) > performance.now() && el.getAnimations().some(a => a.id === 'ms-mov')
const desvio = el => { const t = getComputedStyle(el).transform; if (t === 'none') return [0, 0]; const m = new DOMMatrix(t); return [m.e, m.f] }
// o que nasce no meio de uma troca entra no mesmo compasso de quem já está andando
let decorrido = 0
const animar = (el, quadros, tempo = TEMPO) => { const a = el.animate(quadros, { id: 'ms-mov', ...tempo }); if (decorrido) a.currentTime = decorrido; return a }
const solto = (el, quadros, tempo) => el.animate(quadros, { id: 'ms-mov', ...tempo })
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
    let pos = num(el, linha ? (vert ? 'y1' : 'x1') : vert ? 'y' : 'x')
    const cheia = parseFloat(el.getAttribute(linha ? 'stroke-opacity' : 'opacity') ?? 1)
    let op = cheia
    // rótulo deslocado da marca (rental): vale a diferença, não a posição
    if (guardar && vivo(el)) { pos += desvio(el)[vert ? 1 : 0]; const c = getComputedStyle(el); op = +(linha ? c.strokeOpacity : c.opacity * c.fillOpacity) }
    const e = eixos[g] ||= { vert, itens: new Map() }
    const traco = linha ? `${el.getAttribute('class')}${el.getAttribute(vert ? 'x1' : 'y1')}` : `${el.textContent}@${Math.round(num(el, vert ? 'x' : 'y'))}`
    e.itens.set(`${el.tagName}${traco}|${v}`, { el: guardar ? el.cloneNode(true) : el, v, pos, op, cheia, linha, area: areaDe(el) })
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
  const [i, f] = e.vert ? [a[1], a[3]] : [a[0], a[2]]
  // a marca pega no meio de outra troca pode estar fora do gráfico: a janela não vai até ela
  return [Math.min(i + off, Math.max(m.pos, i + off - 4)) - 1, Math.max(f + off, Math.min(m.pos, f + off + 4)) + 1]
}
// Janela fixa por onde a marca aparece. O recorte anda junto com quem se desloca,
// então ele é escrito ao contrário do deslocamento d e fica parado na tela.
const janela = (m, e, d) => {
  if (!m.area) return null
  const [i, f] = limites(m, e), meio = m.linha ? 0 : e.vert ? 9 : m.el.textContent.length * 3.6 + 2
  // só o rótulo que mora na ponta pode sobrar meia largura para fora
  const a = i - (m.pos - i < meio ? meio : 2) - d, b = f + (f - m.pos < meio ? meio : 2) - d, L = 9999
  return (e.vert ? `polygon(${-L}px ${a}px, ${L}px ${a}px, ${L}px ${b}px, ${-L}px ${b}px)` : `polygon(${a}px ${-L}px, ${b}px ${-L}px, ${b}px ${L}px, ${a}px ${L}px)`) + ' view-box'
}
// Fração do caminho feita fora do gráfico, para a marca não passar por cima do resto
const fora = (longe, perto, [de, ate]) => {
  const borda = longe < de ? de : longe > ate ? ate : null
  return borda === null || Math.abs(longe - perto) < 1 ? 0 : entre((longe - borda) / (longe - perto), 0, .996)
}

// As marcas andam por --ms-x e --ms-y (reactive.css) e apagam pela tinta. Com transform
// e opacity, cada número e cada linha viraria uma camada própria, pintada à parte a cada
// quadro: dezenas delas pesam mais que as próprias séries.
const tinta = (m, op) => (m.linha ? { strokeOpacity: op } : { fillOpacity: m.cheia ? op / m.cheia : 0 })
const cabe = (m, e, p) => { const [i, f] = limites(m, e); return p >= i && p <= f }

function moverEixos(svg, antes, depois, planos) {
  for (const g of new Set([...Object.keys(antes), ...Object.keys(depois)])) {
    const A = antes[g], D = depois[g], ft = volta(A, D, true), fl = volta(A, D, false), vert = (D || A).vert
    const mexe = vert ? '--ms-y' : '--ms-x'
    const troca = !!A && !fl && !ft // escalas sem relação
    // o zero é o mesmo em qualquer unidade: continua sendo a mesma linha
    const mesma = m => !troca || (vert && m.v === 0)
    D?.itens.forEach((m, k) => {
      const f = m.linha ? fl : ft
      const era = mesma(m) ? A?.itens.get(k) : null, de = era ? era.pos : f ? f(m.pos) : m.pos, d = de - m.pos
      const surge = !era || era.op < era.cheia - .02
      // a mesma etiqueta pode ter servido a outro valor: não herda o movimento dele
      if (Math.abs(d) < .3 && !surge) { parar(m.el); return }
      parar(m.el, true)
      planos.push(() => {
        if (Math.abs(d) >= .3) { const j = !cabe(m, D, de) && janela(m, D, d); animar(m.el, { [mexe]: [px(d), '0px'], ...(j && { clipPath: [j, janela(m, D, 0)] }) }) }
        if (!surge) return
        const dentro = fora(de, m.pos, limites(m, D)), espera = Math.max(troca ? .4 : .25, dentro)
        animar(m.el, era && !dentro ? [tinta(m, era.op), tinta(m, m.cheia)] : [tinta(m, 0), { ...tinta(m, 0), offset: espera }, { ...tinta(m, m.cheia), offset: Math.min(1, espera + .5) }, tinta(m, m.cheia)])
      })
    })
    A?.itens.forEach((m, k) => {
      if ((mesma(m) && D?.itens.has(k)) || m.op < .05) return
      // para onde esta marca iria na escala nova
      const f = m.linha ? fl : ft, r = f && ((m.linha ? D.rl : D.rt) || [D.a, D.b])
      let alvo = f ? r[0] * m.v + r[1] : m.pos
      // rótulo que já estava na ponta e iria para fora: apaga no lugar
      if (!m.linha && fora(alvo, m.pos, limites(m, A)) > .8) alvo = m.pos
      const base = num(m.el, m.linha ? (vert ? 'y1' : 'x1') : vert ? 'y' : 'x')
      const ultimo = troca ? .4 : m.linha ? .55 : alvo === m.pos ? .12 : Math.min(.55, 1 - fora(alvo, m.pos, limites(m, A)))
      planos.push(() => {
        m.el.style.animation = 'none'
        const caixa = fantasma(svg, m.el, [{ [mexe]: px(m.pos - base), ...tinta(m, m.op) }, { ...tinta(m, 0), offset: ultimo }, { [mexe]: px(alvo - base), ...tinta(m, 0) }], TEMPO)
        const j = !cabe(m, A, alvo) && janela(m, A, 0)
        if (j) caixa.style.clipPath = j
        if (m.area) caixa.setAttribute('data-area', m.area.join(' '))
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
    const a = areaDe(el)
    // a linha que vai de um eixo ao outro só anda no outro sentido
    if (el.tagName === 'line' && a) {
      if (Math.abs(num(el, 'x2') - x) > a[2] - a[0] - 3) return deslocarRisco(el, 0, y0(y) - y, y1(y) - y, a, q)
      if (Math.abs(num(el, 'y2') - y) > a[3] - a[1] - 3) return deslocarRisco(el, 1, x0(x) - x, x1(x) - x, a, q)
    }
    const t0 = `translate(${x0(x) - x}px, ${y0(y) - y}px)`, t1 = `translate(${x1(x) - x}px, ${y1(y) - y}px)`
    // texto e marcador não se recortam: do lado de fora ficam apagados
    const meia = el.tagName === 'text' ? el.textContent.length * 3.2 : 0, anc = el.getAttribute('text-anchor') || 'start'
    const esq = anc === 'end' ? 2 * meia : anc === 'middle' ? meia : 0, dir = anc === 'start' ? 2 * meia : anc === 'middle' ? meia : 0
    const sobra = (p, q, i) => (a ? fora(p, q, i ? [Math.min(a[1] - 8, q), Math.max(a[3] + 8, q)] : [Math.min(a[0] + esq, q), Math.max(a[2] - dir, q)]) : 0)
    const f0 = Math.max(sobra(x0(x), x1(x), 0), sobra(y0(y), y1(y), 1)), f1 = Math.max(sobra(x1(x), x0(x), 0), sobra(y1(y), y0(y), 1))
    if (f0) return [{ transform: t0, opacity: 0 }, { opacity: 0, offset: f0 }, { transform: t1 }]
    if (f1) return [{ transform: t0 }, { opacity: 0, offset: 1 - f1 }, { transform: t1, opacity: 0 }]
    q.transform = [t0, t1]
  }
  if (el.tagName !== 'text' && Object.keys(q).length) { const r = recorte(el); if (r) q.clipPath = [r, r] }
  return Object.keys(q).length ? q : null
}
function deslocarRisco(el, emX, d0, d1, a, q) {
  if (Math.abs(d0) < .2 && Math.abs(d1) < .2) return Object.keys(q).length ? q : null
  const t = d => (emX ? `translate(${d}px, 0px)` : `translate(0px, ${d}px)`)
  const c = d => { const [i, f] = emX ? [a[0] - 1 - d, a[2] + 1 - d] : [a[1] - 1 - d, a[3] + 1 - d], L = 9999; return (emX ? `polygon(${i}px ${-L}px, ${f}px ${-L}px, ${f}px ${L}px, ${i}px ${L}px)` : `polygon(${-L}px ${i}px, ${L}px ${i}px, ${L}px ${f}px, ${-L}px ${f}px)`) + ' view-box' }
  return { ...q, transform: [t(d0), t(d1)], clipPath: [c(d0), c(d1)] }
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
  // texto que vem de fora do gráfico só aparece depois de cruzar o eixo
  const a = el.tagName === 'text' && areaDe(el), x = num(el, 'x'), y = num(el, 'y')
  const f = a ? Math.max(fora(x + m.e, x, [Math.min(a[0], x), Math.max(a[2], x)]), fora(y + m.f, y, [Math.min(a[1] - 8, y), Math.max(a[3] + 8, y)])) : 0
  planos.push(() => animar(el, f ? [{ transform: m.toString(), opacity: 0 }, { opacity: 0, offset: f }, { transform: 'matrix(1, 0, 0, 1, 0, 0)' }] : { transform: [m.toString(), 'matrix(1, 0, 0, 1, 0, 0)'] }))
}
function moverLinha(p, velho, planos, fundo, ctx) {
  const novo = p.getAttribute('d')
  if (!velho || !novo || velho === novo) return
  const andando = vivo(p), de = andando ? getComputedStyle(p).d.replace(/^path\("|"\)$/g, '') : velho
  const meio = andando && noMeio(p)
  if (andando) parar(p)
  const q = transicaoDe(meio || ler(de), ler(novo), fundo), r = recorte(p)
  if (q) { planos.push(() => { q.anim = animar(p, comRecorte({ d: comoCaminho(q.q) }, r)); trajetos.set(p, q) }); return }
  // desenhos sem correspondência: o antigo sai andando e o novo entra andando
  const c = p.cloneNode(true); c.setAttribute('d', de)
  sair(p.ownerSVGElement, c, p.parentElement, planos, ctx)
  const e = deslocar(p, ctx.entra(p), [igual, igual]) || {}
  planos.push(() => animar(p, { ...e, opacity: [0, getComputedStyle(p).opacity] }))
}
// Área ligada com a linha em movimento: nasce colada na linha, no mesmo compasso
function areaNaLinha(e, planos) {
  if (e.tagName !== 'path' || !e.getAttribute('fill')?.startsWith('url(')) return false
  const linha = [...e.parentElement.children].find(x => x.tagName === 'path' && x.getAttribute('fill') === 'none' && !oculto(x))
  const t = linha && vivo(linha) && noMeio(linha) && trajetos.get(linha), f = t && ler(e.getAttribute('d') || '')
  if (!t || !f?.z || t.c.lastIndexOf('M') > 0) return false
  const b = f.y[f.y.length - 1], fecha = x => [...x, x[x.length - 1], x[0]]
  const q = trajeto({ c: [...t.c, 'L', 'L'], z: 1 }, fecha(t.x0), [...t.y0, b, b], fecha(t.x1), [...t.y1, b, b]), r = recorte(e)
  planos.push(() => { q.anim = solto(e, comRecorte({ d: comoCaminho(q.q) }, r), TEMPO); q.anim.currentTime = t.anim.currentTime; trajetos.set(e, q) })
  return true
}
// o que saiu vai para onde estaria na escala nova, apagando
function sair(svg, c, lugar, planos, ctx, visto, vaga) {
  for (const e of [c, ...c.querySelectorAll('*')]) { e.style.animation = 'none'; e.style.transition = 'none'; if (oculto(e)) e.setAttribute('visibility', 'hidden') }
  const eixo = lugar.closest?.('[data-eixo]')?.dataset.eixo, area = areaDe(lugar), corte = lugar.closest?.('[clip-path]')?.getAttribute('clip-path')
  if (visto) formas(c).forEach((e, i) => { const v = visto[i]; if (!v) return; if (v.d) e.setAttribute('d', v.d); if (v.traco) { e.style.strokeDasharray = 1; e.style.strokeDashoffset = v.traco }; if (v.clip) e.style.clipPath = v.clip; if (v.geo) for (const k in v.geo) e.setAttribute(k, v.geo[k]); if (v.anda) e.style.translate = v.anda; e.style.opacity = v.op; e.style.fillOpacity = v.enche })
  let forca = 1 // o grupo de onde saiu podia estar esmaecido
  for (let x = lugar; x && x !== svg && x.nodeType === 1; x = x.parentElement) forca *= +getComputedStyle(x).opacity
  const g = document.createElementNS(NS, 'g')
  // a cor em degradê de quem saiu foi embora com ele: vai junto na cópia
  for (const e of formas(c)) { const d = ctx.degrades?.get(e.getAttribute('fill')?.slice(5, -1)); if (d && !g.querySelector(`[id="${d.id}"]`)) g.append(d.cloneNode(true)) }
  g.append(c) // o grupo apaga; a forma guarda a própria transparência
  planos.push(() => {
    const some = ctx.anda ? { ...TEMPO } : { duration: 260, easing: 'ease-out' }
    const caixa = fantasma(svg, g, ctx.anda ? [{ opacity: forca }, { opacity: 0, offset: .7 }, { opacity: 0 }] : [{ opacity: forca }, { opacity: 0 }], some, corte, vaga)
    if (eixo && !c.dataset.eixo) caixa.setAttribute('data-eixo', eixo)
    if (area) caixa.setAttribute('data-area', area.join(' '))
    // parado ou andando, o que saiu continua cortado nos eixos
    for (const e of formas(c)) if (/^(path|rect|circle)$/.test(e.tagName) && !e.style.clipPath) e.style.clipPath = recorte(e) || ''
    if (ctx.anda) for (const e of formas(c)) { const q = !oculto(e) && deslocar(e, [igual, igual], ctx.sai(e)); if (q) e.animate(q, { ...TEMPO, fill: 'forwards' }) }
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
  planos.push(() => solto(el, q, { duration: 500, easing: 'ease-out', fill: sai ? 'forwards' : 'none' }))
}

// ── Vigia ────────────────────────────────────────────────────────────────────
// O que está na tela neste instante, para quem for interrompido no meio
function fotografar(svg) {
  const m = new Map()
  if (!svg.getAnimations({ subtree: true }).some(a => a.playState === 'running' && a.effect.getComputedTiming().progress !== null)) return m
  for (const el of svg.querySelectorAll(FORMAS)) {
    if (el.closest(FORA) || oculto(el) || !el.getAnimations().length) continue
    const c = getComputedStyle(el), geo = { circle: ['cx', 'cy'], rect: ['x', 'y', 'width', 'height'] }[el.tagName], tr = c.transform === 'none' ? null : new DOMMatrix(c.transform)
    m.set(el, { geo: geo && vivo(el) && Object.fromEntries(geo.map(k => [k, parseFloat(c[k])])), anda: tr && `${tr.e}px ${tr.f}px`, op: c.opacity, enche: c.fillOpacity, d: el.tagName === 'path' ? c.d.replace(/^path\("|"\)$/g, '') : '', traco: c.strokeDasharray === '1px' || c.strokeDasharray === '1' ? parseFloat(c.strokeDashoffset) || 0 : 0, clip: /^inset/.test(c.clipPath) ? c.clipPath : '' })
  }
  return m
}
// Troca do gráfico inteiro (outra fonte, sazonal ↔ contínuo): o antigo se dissolve por cima
let numero = 0
function dissolver(velho, novo, caixa) {
  const cartao = novo.closest('.card') || novo.parentElement
  if (!caixa || !cartao) return
  const semLinhas = encadear(velho, novo, caixa, lerEixos, ler)
  const c = velho.cloneNode(true), fim = `-v${++numero}`, base = cartao.getBoundingClientRect()
  c.querySelectorAll('.ms-cursor, .ms-fantasma').forEach(e => e.remove())
  semLinhas?.(c)
  c.removeAttribute('data-graf'); c.setAttribute('aria-hidden', 'true')
  for (const e of c.querySelectorAll('[id]')) e.id += fim
  for (const e of c.querySelectorAll('*')) {
    e.style.animation = 'none'; e.style.transition = 'none'
    for (const a of ['fill', 'stroke', 'clip-path']) { const v = e.getAttribute(a); if (v?.startsWith('url(#')) e.setAttribute(a, v.replace(')', `${fim})`)) }
  }
  if (getComputedStyle(cartao).position === 'static') cartao.style.position = 'relative'
  c.classList.add('ms-antigo')
  c.style.cssText += `;position:absolute;pointer-events:none;margin:0;left:${caixa.left - base.left - cartao.clientLeft}px;top:${caixa.top - base.top - cartao.clientTop}px;width:${caixa.width}px;height:${caixa.height}px`
  // o cabeçalho novo pode ser mais alto: o desenho antigo não passa por cima dele
  const cabeca = cartao.querySelector('.card-head')?.getBoundingClientRect().bottom - caixa.top
  if (cabeca > 0) c.style.clipPath = `inset(${cabeca}px -90px -90px -90px)`
  cartao.append(c)
  const a = animar(c, [{ opacity: 1 }, { opacity: 0 }], { duration: 320, easing: 'ease-out', fill: 'forwards' })
  a.onfinish = a.oncancel = () => c.remove()
}

// Troca sem clique (máquina do tempo, barra do período): quem vai mudar o gráfico
// avisa logo antes, para a animação saber de onde sair
let guardar = null, esquecer = null
export const avisarTroca = () => guardar?.()
// O contrário: o gráfico segue o dedo, e uma animação por cima só atrasaria
export const semTroca = () => esquecer?.()

export function mover() {
  if (!CSS.supports('d', 'path("M0,0L1,1")')) return () => {}
  let toque = -1e9, fotos = new Map()
  const alvo = document.getElementById('conteudo')
  // guarda o gráfico como está na tela, logo antes de ele responder ao clique
  const tocou = e => {
    if (!e.isTrusted || calmo() || (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ')) return
    const agora = performance.now()
    if (e.type === 'click' && agora - toque < 60) return
    guardarTudo(agora)
  }
  const guardarTudo = agora => {
    toque = agora
    fotos = new Map()
    for (const svg of alvo.querySelectorAll('svg[data-graf]')) {
      const r = svg.getBoundingClientRect()
      if (r.bottom > -100 && r.top < innerHeight + 100) fotos.set(svg, { eixos: lerEixos(svg, true), degrades: lerDegrades(svg), visto: fotografar(svg), caixa: r, cartao: svg.closest('.card'), alto: svg.closest('.card')?.offsetHeight })
    }
  }
  const meu = guardar = () => { if (!calmo()) guardarTudo(performance.now()) }
  esquecer = () => { toque = -1e9 }
  const olho = new MutationObserver(ms => {
    // só quando a mudança vem de um clique; redimensionar a janela não anima
    if (performance.now() - toque > 1500 || document.documentElement.hasAttribute('data-ampliando') || calmo()) return
    const porSvg = new Map(), sairam = []
    const de = svg => { let g = porSvg.get(svg); if (!g) porSvg.set(svg, g = { attrs: new Map(), novos: [], fora: [], degrades: new Map() }); return g }
    for (const m of ms) {
      const t = m.target, svg = t.closest?.('svg[data-graf]')
      if (!svg && m.type === 'childList') for (const n of m.removedNodes) if (n.nodeType === 1 && !n.isConnected) for (const v of n.matches('svg[data-graf]') ? [n] : n.querySelectorAll('svg[data-graf]')) sairam.push(v)
      if (svg && t.closest('defs') && m.type === 'childList') for (const n of m.removedNodes) if (n.id && !n.isConnected) de(svg).degrades.set(n.id, n)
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
      // o cartão inteiro pode ter sido trocado (contínuo ↔ sazonal): vale o de mesmo nome
      const f = fotos.get(v), id = f?.cartao?.dataset.cardId
      const cartao = f?.cartao?.isConnected ? f.cartao : id && alvo.querySelector(`.card[data-card-id="${id}"]`), novo = cartao && cartao.querySelector('svg[data-graf]')
      if (novo && !fotos.has(novo)) {
        dissolver(v, novo, f.caixa)
        if (Math.abs(cartao.offsetHeight - f.alto) > 2) cartao.animate({ height: [px(f.alto), px(cartao.offsetHeight)] }, { duration: 320, easing: CURVA })
      }
      fotos.delete(v)
    }
    // primeiro lê tudo, depois anima: assim o navegador faz a conta uma vez só
    for (const [svg, { attrs, novos, fora, degrades }] of porSvg) {
      if (!svg.isConnected || (!attrs.size && !novos.length && !fora.length)) continue
      const planos = [], foto = fotos.get(svg)
      if (!foto) continue
      const depois = lerEixos(svg)
      // O que muda sem mexer no eixo segue a troca que já está andando, no mesmo
      // compasso. A segunda leva do mesmo clique refaz a troca a partir da foto.
      const agora = performance.now(), rec = correntes.get(svg), passou = rec ? agora - rec.inicio : Infinity, mesmo = rec?.toque === toque
      const mudouEixo = [...attrs.keys()].some(e => e.hasAttribute('data-x') || e.hasAttribute('data-y')) || novos.some(n => n.matches('[data-x], [data-y]') || n.querySelector('[data-x], [data-y]'))
      const segue = passou < DURA && !mudouEixo && (mesmo || rec.eixo), refaz = mesmo && mudouEixo && passou < 120
      const antes = segue || refaz ? rec.antes : mesmo ? lerEixos(svg, true) : foto.eixos
      decorrido = segue ? passou : 0
      if (refaz) svg.querySelectorAll('.ms-fantasma :is([data-x], [data-y])').forEach(e => e.getAnimations().forEach(a => a.cancel()))
      const memo = {}
      const util = (g, inv) => memo[g + inv] ??= (() => { const f = inv ? volta(depois[g], antes[g] && { ...antes[g], vert: antes[g].vert }) : volta(antes[g], depois[g]); return { f: f || igual, ok: !!f } })()
      const eixoDe = e => { const g = `y|${e.closest('[data-eixo]')?.dataset.eixo || ''}`; return depois[g] || antes[g] ? g : null }
      const troca = (e, inv) => { const y = eixoDe(e); return [util('x|', inv).f, y ? util(y, inv).f : igual] }
      const mexeu = [...new Set([...Object.keys(antes), ...Object.keys(depois)])].some(g => { const { f, ok } = util(g, false); return ok && (Math.abs(f(0)) > .3 || Math.abs(f(500) - 500) > .3) })
      const ctx = { escala: mexeu, anda: mexeu && !segue, degrades, entra: e => troca(e, false), sai: e => troca(e, true) }
      const fundo = svg.querySelector('path[fill^="url"]') ? areaDe(svg)?.[3] : null
      if (!segue) { moverEixos(svg, antes, depois, planos); moverDegrades(svg, mesmo && !refaz ? lerDegrades(svg) : foto.degrades, planos) }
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
          if (oculto(e) || areaNaLinha(e, planos)) continue
          const q = deslocar(e, ctx.entra(e), [igual, igual])
          if (!q) continue
          if (e.tagName === 'rect') { parar(e, true); q.opacity = [0, getComputedStyle(e).opacity] }
          planos.push(() => animar(e, q))
        }
        if (!css && !n.closest('.chart-svg') && n.matches(`g, ${FORMAS}`)) planos.push(() => solto(n, [{ opacity: 0 }, {}], { duration: 320, easing: 'ease-out' }))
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
      if (!segue) correntes.set(svg, { inicio: agora, antes, eixo: mudouEixo, toque })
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
  return () => { if (guardar === meu) guardar = null; olho.disconnect(); for (const t of quando) window.removeEventListener(t, tocou, true) }
}
