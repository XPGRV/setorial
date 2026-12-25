// Interações que valem para todos os gráficos, sem mexer em cada um deles:
//   1. régua: ligada pelo botão do cartão, mostra a variação entre dois pontos;
//      onde cada linha é um ano, mede só o ano mais perto do cursor
//   2. a linha se ajusta ao trocar o período, em vez de trocar de uma vez
// Os valores mostrados são os que o próprio gráfico pôs no cartão de leitura
// (data-v); nada é recalculado a partir dos textos.

const calmo = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const entre = (v, a, b) => Math.max(a, Math.min(b, v))
const criar = (tag, classe, texto) => { const el = document.createElement(tag); if (classe) el.className = classe; if (texto) el.textContent = texto; return el }

// ── 1. Régua ─────────────────────────────────────────────────────────────────
const limpo = el => (el?.textContent || '').replace(/\s+/g, ' ').trim()
function lerCartao(svg) {
  const cartao = svg.parentElement?.querySelector(':scope > .hover-card')
  if (!cartao) return null
  const linhas = [...cartao.querySelectorAll('.hover-val[data-v]')].map(el => {
    const nome = [...el.parentElement.children].find(c => c !== el), texto = limpo(el), un = limpo(el.querySelector('.hover-unit'))
    return { nome: limpo(nome).replace(/ \(fc\)$/, ''), ano: el.closest('.hover-row')?.dataset.ano, cor: nome && getComputedStyle(nome).color, v: +el.dataset.v, texto: un ? texto.replace(un, '').trim() : texto, unidade: un || (/%$/.test(texto) ? '%' : '') }
  })
  // bolinhas (ou barras contornadas) que o gráfico põe em cada série
  const marcas = [...svg.querySelectorAll('.ms-cursor :is(circle, rect)')].map(el => {
    const q = el.getBoundingClientRect(), barra = el.matches('rect')
    return { ano: el.closest('[data-ano]')?.dataset.ano, barra, x: q.left + q.width / 2, y: barra ? q.top : q.top + q.height / 2 }
  })
  const risco = svg.querySelector('.ms-cursor line')?.getBoundingClientRect().left ?? (marcas.length ? (marcas[0].x + marcas.at(-1).x) / 2 : null)
  return linhas.length && risco != null ? { data: limpo(cartao.querySelector('.hover-month')), linhas, marcas, x: risco } : null
}
const numero = (v, casas) => `${v < 0 ? '−' : ''}${Math.abs(v).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })}`
const comSinal = (v, casas) => `${v > 0 ? '+' : ''}${numero(v, casas)}`
const digitos = s => s.replace(/\D/g, '')
// Quantas casas o gráfico mostrou, para a diferença bater com os dois valores à
// vista, e o sufixo dele ("x", "%"). Sem reconhecer o formato, fica o texto dele.
function formato({ v, texto }) {
  const n = digitos(texto), fim = texto.match(/[^\d.,]*$/)[0]
  // o texto pode vir em outra escala: fração mostrada em %, milhares, milhões
  for (const escala of n === '' ? [] : [1, fim.includes('%') ? 100 : 1e-3, 1e-6, 1e-9]) {
    const casas = [0, 1, 2, 3, 4].find(c => n.length > c && Math.abs(Math.abs(v * escala) * 10 ** c - n) <= .5001)
    if (casas != null) return { casas, v: Math.sign(v) * n / 10 ** casas, fim }
  }
  return null
}
// Diferença sempre; variação em % só quando os dois valores são positivos: com
// negativo ou zero no meio, o percentual sairia com sinal trocado ou sem sentido
export function comparar(a, b) {
  const fa = formato(a), fb = formato(b), certo = fa && fb && fa.fim === fb.fim
  const casas = certo ? Math.max(fa.casas, fb.casas) : Math.abs(b.v - a.v) < 10 ? 2 : 1
  const d = +(certo ? fb.v - fa.v : b.v - a.v).toFixed(casas)
  const emPct = b.unidade.startsWith('%')
  const p = +((b.v / a.v - 1) * 100).toFixed(1)
  return {
    d,
    de: certo ? numero(fa.v, casas) + fa.fim : a.texto,
    ate: certo ? numero(fb.v, casas) + fb.fim : b.texto,
    dif: comSinal(d, casas) + (emPct ? ' p.p.' : certo ? fb.fim : ''),
    pct: emPct ? '' : a.v > 0 && b.v > 0 ? `${comSinal(p, 1)}%` : 'n.s.',
  }
}

function regua() {
  const toque = window.matchMedia('(hover: none)').matches
  let card = null // cartão com a régua ligada
  let dica = null
  let m = null // { svg, de, ate, x, preso, faixa, painel }
  let quadro = 0, espera = 0

  // Gráficos com um ano por linha: `ano` é o medido; `preso`, o escolhido na legenda
  let ano = null, preso = null
  const estilo = document.head.appendChild(document.createElement('style'))
  const temAnos = svg => svg?.hasAttribute('data-anos')
  const focar = novo => {
    if (novo === ano) return
    ano = novo
    const so = `.card[data-regua] [data-ano="${ano}"]`, fora = `[data-ano]:not([data-ano="${ano}"])`
    estilo.textContent = !ano ? '' : `.card[data-regua] svg ${fora} { opacity: .13 !important; }
.card[data-regua] :is(.legend-year, .hover-row)${fora} { opacity: .4 !important; }
.card[data-regua][data-copiando] :is(svg, .ciclo-legend) ${fora} { opacity: .5 !important; transition: none !important; }
${so}.legend-year { opacity: 1 !important; box-shadow: 0 0 0 1.5px var(--accent); border-radius: 7px; }
.card[data-regua] svg [data-ano="${ano}"] > path[fill=none]:not([stroke=transparent]) { opacity: 1 !important; stroke-width: 2.6; }`
  }
  const anoFixo = svg => preso || svg.dataset.anos || null
  const anoPerto = (svg, p, x, y) => {
    const perto = p.marcas.filter(k => k.ano).map(k => [k.barra ? Math.abs(k.x - x) : Math.abs(k.y - y), k.ano]).sort((a, b) => a[0] - b[0])[0]
    return anoFixo(svg) || perto?.[1] || null
  }

  const apagar = () => {
    cancelAnimationFrame(quadro); cancelAnimationFrame(espera); quadro = espera = 0
    if (!m) return
    m.faixa?.remove(); m.painel?.remove(); m.pontos?.forEach(p => p.remove())
    m.svg.parentElement?.removeAttribute('data-medindo')
    m = null
  }
  const avisar = () => {
    dica?.remove()
    const svg = card.querySelector('svg[data-mede]'), ato = toque ? 'Toque' : 'Clique'
    dica = criar('div', 'ms-dica', temAnos(svg) && !anoFixo(svg) ? `${ato} na linha do ano, no ponto inicial` : `${ato} no ponto inicial`)
    dica.setAttribute('role', 'status')
    svg?.parentElement.append(dica)
  }
  const botao = c => c.querySelector('.ms-acoes [data-acao=medir]')
  const desligar = () => {
    apagar()
    dica?.remove(); dica = null
    preso = null; focar(null)
    if (!card) return
    botao(card)?.setAttribute('aria-pressed', 'false')
    card.removeAttribute('data-regua')
    card = null
  }
  const ligar = c => {
    desligar()
    card = c
    card.setAttribute('data-regua', '')
    botao(card)?.setAttribute('aria-pressed', 'true')
    focar(card.querySelector('svg[data-anos]')?.dataset.anos || null)
    avisar()
  }

  const desenhar = () => {
    if (!m?.de || !m.ate || !m.svg.isConnected) return
    const caixa = m.svg.parentElement
    if (!m.painel) {
      m.faixa = criar('div', 'ms-medida-faixa')
      m.painel = criar('div', 'ms-medida')
      m.painel.setAttribute('role', 'status')
      m.pontos = temAnos(m.svg) ? [criar('div', 'ms-medida-ponto'), criar('div', 'ms-medida-ponto')] : []
      caixa.append(m.faixa, ...m.pontos, m.painel)
      caixa.setAttribute('data-medindo', '')
    }
    const [a, b] = m.ate.x < m.de.x ? [m.ate, m.de] : [m.de, m.ate]
    const c = caixa.getBoundingClientRect(), s = m.svg.getBoundingClientRect()
    Object.assign(m.faixa.style, { left: `${a.x - c.left}px`, width: `${b.x - a.x}px`, top: `${s.top - c.top}px`, height: `${s.height}px` })
    const mesmo = a.data === b.data
    const pcts = [], um = temAnos(m.svg)
    const doAno = l => !um || l.ano === ano
    const cor = b.linhas.find(doAno)?.cor
    m.pontos.forEach((el, i) => {
      const k = [a, b][i].marcas.findLast(q => q.ano === ano)
      el.hidden = !k
      if (k) Object.assign(el.style, { left: `${k.x - c.left}px`, top: `${k.y - c.top}px`, background: cor })
    })
    const linhas = mesmo ? [] : b.linhas.filter(doAno).flatMap(l => {
      const antes = a.linhas.find(o => o.nome === l.nome)
      if (!antes || !Number.isFinite(l.v) || !Number.isFinite(antes.v)) return []
      const r = comparar(antes, l), linha = criar('span')
      const nome = criar('i', '', um ? l.nome.replace(/^\d{4}( · )?/, '') : l.nome), dif = criar('em', '', r.dif), pct = criar('em', '', r.pct || '–')
      nome.style.color = l.cor
      dif.dataset.sinal = r.d > 0 ? 'up' : r.d < 0 ? 'down' : ''
      if (/\d/.test(r.pct)) pct.dataset.sinal = dif.dataset.sinal
      linha.append(nome, criar('small', '', `${r.de} → ${r.ate}`), dif, pct)
      pcts.push(r.pct)
      return [linha]
    })
    // sem nenhum percentual a mostrar, a coluna sai
    const semPct = pcts.every(x => !x || (um && x === 'n.s.'))
    if (semPct) linhas.forEach(l => l.lastChild.remove())
    m.painel.toggleAttribute('data-so-dif', semPct)
    m.painel.toggleAttribute('data-um', um && linhas.length < 2)
    const datas = criar('b')
    if (um && ano) { const q = criar('i', '', `${ano} · `); q.style.color = cor; datas.append(q) }
    const unidades = new Set(b.linhas.map(l => l.unidade).filter(u => u && !u.startsWith('%')))
    const ato = toque ? 'Toque' : 'Clique'
    datas.append(`${mesmo ? a.data : `${a.data} → ${b.data}`}${unidades.size === 1 ? ` · ${[...unidades][0]}` : ''}`)
    const notas = !mesmo && !linhas.length ? [`Sem dado de ${ano || 'todas as séries'} nesse período`]
      : pcts.includes('n.s.') ? [semPct ? '% não se aplica com valor negativo ou zero' : 'n.s.: % sem sentido com valor negativo ou zero'] : []
    m.painel.replaceChildren(datas, ...linhas, ...notas.map(t => criar('p', '', t)), Object.assign(criar('p', 'ms-medida-ato'), { textContent: m.preso ? `${ato} para limpar` : `${ato} no ponto final` }))
    m.painel.toggleAttribute('data-preso', !!m.preso)
    // ao lado do trecho medido, para não cobrir as linhas dele
    m.painel.style.left = '0' // mede com a largura toda disponível
    const larg = m.painel.offsetWidth, ini = a.x - c.left, fim = b.x - c.left
    const x = fim + 12 + larg <= c.width ? fim + 12 : ini - 12 - larg >= 0 ? ini - 12 - larg : (ini + fim - larg) / 2
    m.painel.style.left = `${entre(x, 0, Math.max(0, c.width - larg))}px`
    m.painel.style.top = `${s.top - c.top + 6}px`
  }
  // a leitura do gráfico muda no quadro seguinte ao do mouse
  const ler = (svg, usar) => {
    cancelAnimationFrame(espera)
    espera = requestAnimationFrame(() => { espera = requestAnimationFrame(() => { const p = lerCartao(svg); if (p) usar(p) }) })
  }
  let mouse = null
  const seguir = () => {
    quadro ||= requestAnimationFrame(() => {
      quadro = requestAnimationFrame(() => {
        quadro = 0
        // antes do primeiro clique, acende o ano mais perto do cursor
        if (!m && card && temAnos(mouse.svg)) { const p = lerCartao(mouse.svg); if (p) focar(anoPerto(mouse.svg, p, mouse.x, mouse.y)); return }
        const p = m?.de && !m.preso && lerCartao(m.svg)
        if (p) { m.ate = p; desenhar() }
      })
    })
  }
  const prender = () => {
    const este = m
    este.fechando = true
    ler(este.svg, p => { if (m === este) { m.ate = p; m.preso = true; desenhar() } })
  }

  const naLegenda = e => (card ? e.target.closest?.('.legend-year[data-ano]') : null)
  const noGrafico = e => (card && e.isTrusted ? e.target.closest?.('svg[data-mede]') : null)
  const baixar = e => {
    if (!card) return
    const svg = noGrafico(e)
    if (!svg || !card.contains(svg)) {
      // trocar período ou estilo muda o gráfico: a medida antiga não vale mais
      if (card.contains(e.target) && !naLegenda(e) && !e.target.closest('.ms-acoes')) { apagar(); preso = null; focar(null); avisar() }
      return
    }
    if (e.button !== 0) return
    e.stopPropagation(); e.preventDefault() // com a régua, arrastar não aproxima o período
    if (m?.de && !m.preso && m.svg === svg) { prender(); return }
    // com a medida pronta, o clique só limpa
    if (m) { apagar(); avisar(); return }
    m = { svg, x: e.clientX }
    const este = m
    ler(svg, p => { if (m !== este) return; dica?.remove(); dica = null; m.de = p; m.ate = p; if (temAnos(svg)) focar(anoPerto(svg, p, e.clientX, e.clientY)); desenhar(); if (m.soltou) prender() })
  }
  const mover = e => {
    if (!card || !e.isTrusted) return
    if (!m) {
      const svg = noGrafico(e)
      if (svg && card.contains(svg)) { mouse = { svg, x: e.clientX, y: e.clientY }; seguir() } else if (ano && !preso) focar(card.querySelector('svg[data-anos]')?.dataset.anos || null)
      return
    }
    if (m.preso) return
    // enquanto um ponto está sendo lido, o cursor do gráfico fica onde foi o clique
    if (!m.de || m.fechando) { e.stopPropagation(); return }
    seguir()
  }
  // arrastar também mede: soltar longe do ponto inicial marca o final
  const soltar = e => {
    if (!m || m.preso || m.fechando || Math.abs(e.clientX - m.x) < 8) return
    if (m.de) prender()
    else m.soltou = true
  }
  const clique = e => {
    const b = e.target.closest?.('.ms-acoes [data-acao=medir]')
    if (b) { const c = b.closest('.card'); if (c === card) desligar(); else ligar(c); return }
    if (noGrafico(e)) { e.stopPropagation(); return }
    // legenda: com a medida na tela, mostra o mesmo período em outro ano; sem ela,
    // escolhe o ano a medir
    const leg = naLegenda(e)
    if (!leg || !card.contains(leg)) return
    e.stopPropagation()
    if (e.type !== 'click') return
    const novo = leg.dataset.ano
    if (m) { focar(novo); desenhar(); return }
    preso = preso === novo ? null : novo
    focar(preso); avisar()
  }
  const tecla = e => { if (e.key === 'Escape' && card) { desligar(); e.preventDefault(); e.stopPropagation() } }
  const tamanho = () => { if (m) { apagar(); avisar() } }
  // a página mudou por baixo da régua
  const olho = new MutationObserver(() => {
    if (card && !card.isConnected) { desligar(); return }
    if (m && !m.svg.isConnected) { apagar(); avisar() }
  })
  olho.observe(document.getElementById('conteudo'), { childList: true, subtree: true })
  const ouvir = [['mousedown', baixar], ['mousemove', mover], ['mouseup', soltar], ['click', clique], ['dblclick', clique], ['keydown', tecla], ['resize', tamanho]]
  ouvir.forEach(([t, f]) => window.addEventListener(t, f, true))
  return () => { desligar(); estilo.remove(); olho.disconnect(); ouvir.forEach(([t, f]) => window.removeEventListener(t, f, true)) }
}

// ── 2. Linha que se transforma ───────────────────────────────────────────────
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
  const fins = [regua(), transformar()]
  return () => fins.forEach(f => f())
}
