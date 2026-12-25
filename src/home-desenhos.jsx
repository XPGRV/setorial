// Desenhos da página inicial: cada setor tem o seu tipo de gráfico.
// Todos devolvem o formato lido por <Grafico> (ver grafico.jsx).
import React from 'react'
import { MES, dataBR, num, pct, porMes, tempo, ultimo, variacao } from './home-calculos.js'
import { caminho, lin, passos } from './grafico.jsx'

const T = ({ children }) => <span className="t">{children}</span>
const Lista = ({ itens }) => <div className="ls">{itens.map(([a, b]) => <React.Fragment key={a}><span>{a}</span><span>{b}</span></React.Fragment>)}</div>
const casas = t => (t.every(Number.isInteger) ? 0 : t.every(v => Math.abs(v * 10 - Math.round(v * 10)) < 1e-6) ? 1 : 2)
const entra = (primeira, classe, atraso = 0) => (primeira ? `class="${classe}" style="--a:${atraso}ms"` : '')

const VAZIO = { svg: '', pos: [], rotulo: 'Sem dados no período.' }

const PALETA = [[94, 26, 53], [163, 38, 74], [238, 70, 83], [255, 138, 85], [255, 217, 163]]
function tom(t) {
  t = Math.max(0, Math.min(1, t)) * (PALETA.length - 1)
  const i = Math.min(PALETA.length - 2, Math.floor(t))
  return PALETA[i].map((v, k) => Math.round(v + (PALETA[i + 1][k] - v) * (t - i)))
}
const casasMosaico = (s, v) => (s.dec === 2 && v < 100 ? 1 : 0)
export function limites(s) {
  const v = Object.values(porMes(s)).flat().filter(x => x != null)
  const mi = Math.min(...v), ma = Math.max(...v)
  return [num(mi, casasMosaico(s, mi)), num(ma, casasMosaico(s, ma))]
}

// Dez anos em azulejos, um por mês
export const mosaico = s => (w, h, prim) => {
  const Z = porMes(s), anos = Object.keys(Z).sort(), todos = anos.flatMap(y => Z[y]).filter(v => v != null)
  const mi = Math.min(...todos), ma = Math.max(...todos), cel = w < 520
  const L = cel ? 34 : 46, vao = cel ? 3 : 5, topo = 22, cw = (w - L - vao * 11) / 12, fim = cel ? 44 : 62
  const rh = (h - topo - fim - vao * (anos.length - 1) - 2) / (anos.length - 1), R = Math.min(9, rh / 3)
  const [dU, vU] = ultimo(s), [anoU, mesU, diaU] = dU.split('-')
  let o = ''
  const pos = [], caixas = [], ref = []
  MES.forEach((m, i) => { o += `<text x="${L + i * (cw + vao) + cw / 2}" y="11" text-anchor="middle">${cel ? m[0].toUpperCase() : m}</text>` })
  anos.forEach((y, j) => {
    const at = j === anos.length - 1, yy = topo + j * (rh + vao), hh = at ? fim : rh
    o += `<text x="0" y="${yy + hh / 2 + 4}" class="${at ? 'forte' : ''}">${cel ? `’${y.slice(2)}` : y}</text>`
    Z[y].forEach((v, i) => {
      const x = L + i * (cw + vao)
      const forma = `<rect x="${x.toFixed(1)}" y="${yy.toFixed(1)}" width="${cw.toFixed(1)}" height="${hh.toFixed(1)}" rx="${at ? Math.min(12, cw / 3.4) : R}"`
      if (v == null) { o += `${forma} fill="none" stroke="#ffffff2e" stroke-dasharray="3 4"/>`; return }
      const c = tom((v - mi) / (ma - mi)), claro = c[0] * 0.299 + c[1] * 0.587 + c[2] * 0.114 > 125
      o += `<g ${entra(prim, 'd-pop', (i + j) * 16)}>${forma} fill="rgb(${c})"/>`
      if (at && cw > 38) o += `<text x="${x + cw / 2}" y="${yy + hh / 2 + 5}" text-anchor="middle" style="fill:${claro ? '#2c0a19' : '#fff'};font-weight:700;font-size:${cw > 56 ? 16 : 14}px">${num(v, casasMosaico(s, v))}</text>`
      o += '</g>'
      pos.push([x + cw / 2, yy]); caixas.push([x, yy, cw, hh, at]); ref.push([y, i, v])
    })
  })
  return {
    svg: o, pos, dois: true, colunas: 12, rotulo: `${s.nome}: média de cada mês, de ${anos[0]} a ${anos.at(-1)}. Último dado: ${num(vU, s.dec)} ${s.un}.`,
    marca: i => { const [x, y, a, b, at] = caixas[i]; return `<rect x="${x - 2.5}" y="${y - 2.5}" width="${a + 5}" height="${b + 5}" rx="${at ? 14 : R + 2}" fill="none" stroke="#fff" stroke-width="2.5"/>` },
    dica: i => {
      const [y, m, v] = ref[i], a = Z[y - 1]?.[m], parcial = s.freq === 'd' && y === anoU && m === mesU - 1
      return <><T>{MES[m]}/{y}{s.freq === 'd' ? ', média' : ''}{parcial ? ` até dia ${+diaU}` : ''}</T><br/><b>{num(v, s.dec)}</b> {s.un}{a ? <><br/>{pct((v / a - 1) * 100, 1)} contra {MES[m]}/{y - 1}</> : null}</>
    },
  }
}

// Selic em degraus: realizado cheio, projeção tracejada
export const degraus = s => (w, h, prim) => {
  const p = s.pontos, b = 22, t = 24, v = p.map(q => q.v)
  const mi = Math.min(...v) - 0.8, ma = Math.max(...v) + 0.2
  const X = i => i / p.length * w, Y = lin(mi, ma, h - b, t), fi = p.findIndex(q => q.proj), corte = fi < 0 ? p.length : fi
  const deg = (a, z) => { let d = ''; for (let i = a; i < z; i++) { const y = Y(p[i].v).toFixed(1); d += (i === a ? `M${X(i).toFixed(1)} ${y}` : `V${y}`) + `H${X(i + 1).toFixed(1)}` } return d }
  let o = `<path d="${deg(0, corte)}V${h - b}H0Z" fill="var(--cn)" opacity=".2"/>`
  o += `<path d="${deg(0, corte)}" pathLength="1" fill="none" stroke="var(--cn)" stroke-width="3.5" stroke-linejoin="round" ${entra(prim, 'd-traco')}/>`
  if (corte < p.length) {
    o += `<path d="${deg(corte, p.length)}V${h - b}H${X(corte)}Z" fill="var(--cn)" opacity=".09"/>`
    o += `<path d="M${X(corte)} ${Y(p[corte - 1].v)}${deg(corte, p.length).replace(/^M[\d.]+ /, 'V')}" fill="none" stroke="var(--cn)" stroke-width="2.5" stroke-dasharray="2 5" stroke-linecap="round"/>`
    o += `<text class="forte" x="${w}" y="${Y(p.at(-1).v) - 10}" text-anchor="end">${num(p.at(-1).v)}</text>`
  }
  p.forEach((q, i) => { if (q.mes === 1) o += `<text x="${X(i)}" y="${h - 4}">${q.ano}${q.proj ? ', CDI projetado' : ''}</text>` })
  const pico = v.indexOf(Math.max(...v))
  o += `<text class="forte" x="${X(pico)}" y="${Y(v[pico]) - 9}">${num(v[pico])}</text><circle cx="${X(corte)}" cy="${Y(p[corte - 1].v)}" r="6" fill="var(--cn)" stroke="var(--c)" stroke-width="3"/>`
  return {
    linha: { pontos: p.flatMap((q, i) => [i, i + 1].map(k => [`${q.ano}-${String(q.mes).padStart(2, '0')}`, X(k), Y(q.v)])) },
    svg: o, pos: p.map((q, i) => [X(i + 0.5), Y(q.v)]), rotulo: `Selic, média mensal desde ${p[0].ano}, e projeção de CDI até ${p.at(-1).ano}.`,
    marca: i => `<path d="M${X(i + 0.5)} ${Y(p[i].v)}V${h - b}" stroke="var(--cn)" stroke-width="1.5"/><circle cx="${X(i + 0.5)}" cy="${Y(p[i].v)}" r="5" fill="var(--cn)"/>`,
    dica: i => <><T>{MES[p[i].mes - 1]}/{p[i].ano}{p[i].proj ? `, CDI projetado em ${s.foto}` : ', Selic realizada'}</T><br/><b>{num(p[i].v)}%</b> ao ano</>,
  }
}

// Frete: um ponto por semana
export const semanas = s => (w, h, prim) => {
  const p = s.pontos.slice(w < 230 ? -26 : -52), v = p.map(q => q[1])
  const X = lin(0, p.length - 1, 5, w - 9), Y = lin(Math.min(...v), Math.max(...v), h - 24, 8)
  const r = w < 230 ? 3 : Math.min(5, w / p.length / 2.7)
  let o = ''
  p.forEach((q, i) => {
    const u = i === p.length - 1
    o += `<g ${entra(prim, 'd-pop', i * 7)}><path d="M${X(i)} ${Y(q[1])}V${h - 20}" stroke="var(--cn)" stroke-width="1" opacity=".22"/><circle cx="${X(i)}" cy="${Y(q[1])}" r="${u ? r + 3.5 : r}" fill="${u ? '#fff' : 'var(--cn)'}" ${u ? 'stroke="var(--cn)" stroke-width="3"' : ''}/></g>`
  })
  o += `<text x="0" y="${h - 3}">${dataBR(p[0][0]).slice(3)}</text><text x="${w}" y="${h - 3}" text-anchor="end">${dataBR(p.at(-1)[0]).slice(3)}</text>`
  return {
    linha: { pontos: p.map((q, i) => [q[0], X(i), Y(q[1])]), bolas: r },
    svg: o, pos: p.map((q, i) => [X(i), Y(q[1])]), rotulo: `${s.nome} por semana, em ${s.un}.`,
    marca: i => `<circle cx="${X(i)}" cy="${Y(p[i][1])}" r="${r + 4}" fill="none" stroke="var(--cn)" stroke-width="2.5"/>`,
    dica: i => <><T>Semana de {dataBR(p[i][0])}</T><br/><b>{num(p[i][1], s.dec)}</b> {s.un}</>,
  }
}

// Agro: calendário de variações; quadrado sobe, círculo cai
export const calendario = s => (w, h, prim) => {
  if (s.pontos.length < 2) return VAZIO
  const p = s.pontos, L = 26, b = 22, t = 16, sem = d => Math.floor((tempo(d) / 864e5 + 3) / 7)
  const fimS = sem(p.at(-1)[0]), alt = (h - t - b) / 5, n = Math.min(fimS - sem(p[1][0]) + 1, Math.floor((w - L) / alt))
  const lx = (w - L) / n, c = Math.min(alt, lx) - 3.5
  let o = '', mesAnt = ''
  const pos = [], centros = [], ref = []
  ;['seg', '', 'qua', '', 'sex'].forEach((d, i) => { if (d) o += `<text x="0" y="${t + i * alt + alt / 2 + 4}">${d}</text>` })
  p.forEach((q, i) => {
    if (!i) return
    const k = sem(q[0]) - (fimS - n + 1), dia = (tempo(q[0]) / 864e5 + 3) % 7
    if (k < 0 || dia > 4) return
    const v = (q[1] / p[i - 1][1] - 1) * 100, forca = Math.min(1, Math.abs(v) / 2)
    const cx = L + k * lx + lx / 2, cy = t + dia * alt + alt / 2, m = q[0].slice(5, 7)
    if (m !== mesAnt) { mesAnt = m; if (+q[0].slice(8) <= 9 && cx + 20 < w) o += `<text x="${cx - c / 2}" y="8">${MES[m - 1]}</text>` }
    const cor = Math.abs(v) < 0.05 ? 'var(--traco)' : `color-mix(in oklab,${v > 0 ? 'var(--c)' : 'var(--queda)'} ${Math.round(28 + forca * 72)}%,var(--bloco))`
    o += `<rect ${entra(prim, 'd-pop', k * 14)} x="${(cx - c / 2).toFixed(1)}" y="${(cy - c / 2).toFixed(1)}" width="${c.toFixed(1)}" height="${c.toFixed(1)}" rx="${(v < -0.05 ? c / 2 : c * 0.24).toFixed(1)}" fill="${cor}"/>`
    pos.push([cx, cy - c / 2]); centros.push([cx, cy]); ref.push([q, v])
  })
  const y = h - 5
  o += `<rect x="${L}" y="${y - 10}" width="11" height="11" rx="2.5" fill="var(--c)"/><text x="${L + 17}" y="${y}">alta no dia</text><circle cx="${L + 98}" cy="${y - 4.5}" r="5.5" fill="var(--queda)"/><text x="${L + 109}" y="${y}">queda</text><text x="${w}" y="${y}" text-anchor="end">${w < 330 ? 'cheia: 2%+' : 'cor cheia: 2% ou mais'}</text>`
  return {
    svg: o, pos, dois: true, rotulo: `${s.nome}: variação de cada dia útil.`,
    marca: i => `<rect x="${centros[i][0] - c / 2 - 2.5}" y="${centros[i][1] - c / 2 - 2.5}" width="${c + 5}" height="${c + 5}" rx="${ref[i][1] < -0.05 ? c : 6}" fill="none" stroke="var(--tinta)" stroke-width="2"/>`,
    dica: i => <><T>{dataBR(ref[i][0][0])}</T><br/><b>{pct(ref[i][1])}</b><br/>{num(ref[i][0][1], s.dec)} {s.un}</>,
  }
}

const MESES_LINHA = 180 // cerca de oito meses e meio de pregões

// Frango e porco: a distância entre as duas linhas
export const duasLinhas = (s1, s2) => (w, h, prim) => {
  const outro = new Map(s2.pontos)
  const a = s1.pontos.filter(q => outro.has(q[0])).slice(-MESES_LINHA), b = a.map(q => [q[0], outro.get(q[0])])
  if (a.length < 2) return VAZIO
  const v = [...a, ...b].map(q => q[1])
  const X = lin(tempo(a[0][0]), tempo(a.at(-1)[0]), 2, w - 8), Y = lin(Math.min(...v), Math.max(...v), h - 24, 8)
  const pa = a.map(q => [X(tempo(q[0])), Y(q[1])]), pb = b.map(q => [X(tempo(q[0])), Y(q[1])])
  let o = `<path d="${caminho(pa)}${caminho([...pb].reverse()).replace('M', 'L')}Z" fill="var(--c)" opacity=".16"/>`
  ;[[pa, '--c'], [pb, '--par']].forEach(([q, c]) => {
    o += `<path d="${caminho(q)}" pathLength="1" fill="none" stroke="var(${c})" stroke-width="2.8" stroke-linejoin="round" ${entra(prim, 'd-traco')}/><circle cx="${q.at(-1)[0]}" cy="${q.at(-1)[1]}" r="5" fill="var(${c})" stroke="var(--cs)" stroke-width="2"/>`
  })
  o += `<text x="0" y="${h - 3}">${dataBR(a[0][0]).slice(3)}</text><text x="${w}" y="${h - 3}" text-anchor="end">${dataBR(a.at(-1)[0]).slice(3)}</text>`
  return {
    linha: { pontos: pa.map((q, i) => [a[i][0], ...q]) },
    svg: o, pos: pa.map((q, i) => [q[0], Math.min(q[1], pb[i][1])]), rotulo: `Preço de ${s1.nome.toLowerCase()} e ${s2.nome.toLowerCase()} no mercado interno, em ${s1.un}.`,
    marca: i => `<path d="M${pa[i][0]} ${pa[i][1]}V${pb[i][1]}" stroke="var(--tinta)" stroke-width="1.5"/><circle cx="${pa[i][0]}" cy="${pa[i][1]}" r="5" fill="var(--c)"/><circle cx="${pb[i][0]}" cy="${pb[i][1]}" r="5" fill="var(--par)"/>`,
    dica: i => <><T>{dataBR(a[i][0])}</T><Lista itens={[[s1.nome, num(a[i][1])], [s2.nome, num(b[i][1])], ['Diferença', num(Math.abs(b[i][1] - a[i][1]))]]}/></>,
  }
}

// Locadoras: preço atual entre a mínima e a máxima recentes.
// Em 26/10/2026 as três caíram de 40% a 58% num dia: a escala começa depois disso
// para o movimento recente ficar visível. A data de início aparece na tela.
const INICIO_LOCADORAS = '2026-10-27'
export const janelaLocadoras = s => s.pontos.filter(q => q[0] >= INICIO_LOCADORAS).slice(-60)
export const faixas = (todas, janela) => (w, h, prim) => {
  const series = todas.filter(s => janelaLocadoras(s).length)
  if (!series.length) return VAZIO
  const lw = w / series.length, bw = Math.min(58, lw * 0.62), t = 24, b = h - 72
  let o = ''
  const pos = [], ref = []
  series.forEach((s, i) => {
    const p = janelaLocadoras(s), v = p.map(q => q[1]), mi = Math.min(...v), ma = Math.max(...v), u = v.at(-1)
    const cx = i * lw + lw / 2, Y = lin(mi, ma, b - 13, t + 13), y = Y(u)
    o += `<rect x="${cx - bw / 2}" y="${t}" width="${bw}" height="${b - t}" rx="${bw / 2.6}" fill="var(--cs)"/>`
    o += v.map(z => `<path d="M${cx - bw / 2 + 7} ${Y(z).toFixed(1)}h${bw - 14}" stroke="var(--c)" stroke-width="1.6" stroke-linecap="round" opacity=".42"/>`).join('')
    o += `<g ${entra(prim, 'd-pop', 200 + i * 70)}><rect x="${cx - bw / 2 - 5}" y="${y - 4}" width="${bw + 10}" height="8" rx="4" fill="var(--c)" stroke="var(--bloco)" stroke-width="2"/></g>`
    o += `<text x="${cx}" y="${t - 9}" text-anchor="middle">${num(ma)}</text><text x="${cx}" y="${b + 16}" text-anchor="middle">${num(mi)}</text><text class="forte grande" x="${cx}" y="${h - 24}" text-anchor="middle">${num(u)}</text><text x="${cx}" y="${h - 5}" text-anchor="middle">${s.nome}</text>`
    pos.push([cx, y - 6]); ref.push([s, mi, ma, u, p[0][0]])
  })
  return {
    svg: o, pos, rotulo: 'Locadoras: preço atual entre a mínima e a máxima do período.',
    dica: i => {
      const [s, mi, ma, u, desde] = ref[i], r = variacao(s, janela)
      return <><T>{s.nome}, {dataBR(ultimo(s)[0])}</T><br/><b>{num(u)}</b> {s.un}{r && <><br/>{r.texto} {r.rotulo}</>}<br/><T>Mín. {num(mi)} · máx. {num(ma)} desde {dataBR(desde).slice(0, 5)}</T></>
    },
  }
}

export const area = s => (w, h, prim) => {
  const p = s.pontos.slice(-MESES_LINHA), v = p.map(q => q[1])
  const X = lin(0, p.length - 1, 6, w - 12), Y = lin(Math.min(...v), Math.max(...v), h - 34, 8), c = p.map((q, i) => [X(i), Y(q[1])]), u = c.at(-1)
  return {
    svg: `<path d="${caminho(c)}V${h - 20}H6Z" fill="var(--c)" opacity=".22"/><path d="${caminho(c)}" pathLength="1" fill="none" stroke="var(--c)" stroke-width="3" stroke-linejoin="round" ${entra(prim, 'd-traco')}/><circle cx="${u[0]}" cy="${u[1]}" r="6" fill="var(--c)" stroke="var(--cs)" stroke-width="3"/><text x="6" y="${h - 3}">${dataBR(p[0][0]).slice(3)}</text><text x="${w - 6}" y="${h - 3}" text-anchor="end">${dataBR(p.at(-1)[0]).slice(3)}</text>`,
    linha: { pontos: c.map((q, i) => [p[i][0], ...q]) },
    pos: c, rotulo: `${s.nome}, preço diário em ${s.un}.`,
    marca: i => `<path d="M${c[i][0]} ${c[i][1]}V${h - 20}" stroke="var(--c)" stroke-width="1.5"/><circle cx="${c[i][0]}" cy="${c[i][1]}" r="5" fill="var(--c)"/>`,
    dica: i => <><T>{dataBR(p[i][0])}</T><br/><b>{num(p[i][1], s.dec)}</b> {s.un}</>,
  }
}

// WEG: mínima, máxima e último preço de cada mês
export const faixaMensal = s => (w, h, prim) => {
  const g = {}
  s.pontos.forEach(([d, v]) => (g[d.slice(0, 7)] ??= []).push(v))
  const meses = Object.keys(g).slice(-9), v = meses.flatMap(m => g[m]), mi = Math.min(...v), ma = Math.max(...v)
  const L = 30, lw = (w - L) / meses.length, bw = Math.min(26, lw * 0.6), Y = lin(mi, ma, h - 26, 8), ti = passos(mi, ma, 3)
  let o = ti.map(t => `<path d="M${L} ${Y(t)}H${w}" stroke="var(--grade)"/><text x="0" y="${Y(t) + 4}">${num(t, casas(ti))}</text>`).join('')
  const r = meses.map((m, i) => ({ m, x: L + i * lw + lw / 2, lo: Math.min(...g[m]), hi: Math.max(...g[m]), f: g[m].at(-1) }))
  r.forEach((q, i) => {
    const at = i === r.length - 1
    o += `<g ${entra(prim, 'd-sobe', i * 35)}><rect x="${q.x - bw / 2}" y="${Y(q.hi)}" width="${bw}" height="${Math.max(4, Y(q.lo) - Y(q.hi))}" rx="${Math.min(8, bw / 2.5)}" fill="var(--c)" opacity="${at ? 1 : 0.3}"/><rect x="${q.x - bw / 2 - 3}" y="${Y(q.f) - 2}" width="${bw + 6}" height="4" rx="2" fill="${at ? 'var(--tinta)' : 'var(--c)'}"/></g><text x="${q.x}" y="${h - 4}" text-anchor="middle" class="${at ? 'forte' : ''}">${MES[q.m.slice(5) - 1]}</text>`
  })
  return {
    svg: o, pos: r.map(q => [q.x, Y(q.hi)]), rotulo: `${s.nome} em ${s.un}: mínima, máxima e último preço de cada mês.`,
    dica: i => <><T>{dataBR(r[i].m)}</T><Lista itens={[['Máxima', num(r[i].hi)], ['Mínima', num(r[i].lo)], ['Último', num(r[i].f)]]}/></>,
  }
}
