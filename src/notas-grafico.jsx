import React from 'react'
import { flushSync } from 'react-dom'
import { ANTES, CORES, deDoy, deIso, isoDe, ROTULO_MAX, TEXTO_MAX, abrirLapis, alterar, alternarOcultas, apagar, apagarTodas, baixarCopia, criar, desfazer, doyDe, duracao, escolher, escreverData, fecharLapis, podeDesfazer, restaurarCopia, salvar, trocou, usarFerramenta, useNotas, verNotas } from './notas.js'
import { comparar, desligarRegua } from './interacao.js'
import { ehCelular } from './tamanho-grafico.js'
import { tabelaAnual, tabelaContinua } from './tabela.js'

// Desenho e edição das anotações (o que fica guardado está em notas.js).
//
// Cada gráfico entrega a sua `escala`, na medida do próprio desenho:
//   area [x0, y0, x1, y1], W, H
//   anual                um ano por linha; as datas não têm ano
//   x(data), dataEm(x)   onde fica a data e o caminho inverso; dataTxt(data): por extenso
//   series [{ id, nome, cor, eixo, fmt }] à vista (fmt, se escrita com outras casas); foco: a isolada pela legenda, ou null
//   ponto(serie, data)   { x, y, v, data } do dado mais perto, ou null fora da vista
//   eixos                quase sempre um. Cada um tem un (unidade), casas, fmt(v), y(valor)
//                        e valorEm(y); se preciso, chave (o que guarda o nível, quando a
//                        unidade se repete), lado 'e' (números à esquerda), area (quando
//                        ocupa só parte do desenho), nome (na escolha da escala), mult (100 para fração mostrada em %)
//                        e campo(v), o número como se escreve na caixa de edição
// Quando a escala muda, as anotações andam no mesmo tempo e na mesma curva das
// linhas (movimento.js), cada uma inteira: caixa, texto e seta não se separam.

const escalas = new WeakMap() // svg → { graf, escala }
export const tabelaDasNotas = svg => escalas.get(svg)?.escala.tabela
const entre = (v, a, b) => Math.max(a, Math.min(b, v))
const dentro = (v, a, b) => v >= a - .5 && v <= b + .5
const cor = c => (c === 'tinta' ? 'var(--tinta)' : `var(--nota-${c})`)
const curto = nome => { const s = nome.split(' - ').pop(); return s.length > 26 ? `${s.slice(0, 25).trimEnd()}…` : s }
const eixoDe = (e, id) => e.eixos[e.series.find(s => s.id === id)?.eixo || 0]
const eixoDoNivel = (e, n) => e.eixos.find(a => a.chave === n.un)
const letra = e => (!e.fixo ? 12 : ehCelular() ? 17 : innerWidth < 1100 ? 15 : 12.5)

// ── Medida dos textos ────────────────────────────────────────────────────────
let lapis = null, fonte = ''
const larguras = new Map()
document.fonts?.addEventListener?.('loadingdone', () => larguras.clear())
function largura(s, tam, peso = 600) {
  const k = `${peso}|${tam}|${s}`
  let v = larguras.get(k)
  if (v === undefined) {
    lapis ||= document.createElement('canvas').getContext('2d')
    fonte ||= getComputedStyle(document.body).fontFamily
    lapis.font = `${peso} ${tam}px ${fonte}`
    if (larguras.size > 800) larguras.clear()
    larguras.set(k, v = lapis.measureText(s).width)
  }
  return v
}
function quebrar(texto, max, tam) {
  const linhas = []
  for (const par of texto.split('\n')) {
    let atual = ''
    for (let p of par.split(/\s+/)) {
      while (largura(p, tam) > max && p.length > 1) { // palavra maior que a caixa
        let n = p.length - 1
        while (n > 1 && largura(p.slice(0, n), tam) > max) n--
        if (atual) { linhas.push(atual); atual = '' }
        linhas.push(p.slice(0, n)); p = p.slice(n)
      }
      const junto = atual ? `${atual} ${p}` : p
      if (atual && largura(junto, tam) > max) { linhas.push(atual); atual = p } else atual = junto
    }
    linhas.push(atual)
  }
  return linhas
}

// ── Onde cada anotação fica ──────────────────────────────────────────────────
// null: não cabe na vista atual (outra moeda, outro período, ano desligado). Com
// `livre`, níveis e datas têm posição mesmo fora dos eixos
function dispor(n, e, livre) {
  const [x0, y0, x1, y1] = e.area, t = letra(e), larg = x1 - x0, alt = y1 - y0
  if (n.tipo === 'h') {
    const a = eixoDoNivel(e, n), y = a ? a.y(n.valor) : NaN
    return (livre ? Number.isFinite(y) : a && dentro(y, a.area[1], a.area[3])) ? { y, ancora: [x0 + larg * .3, y] } : null
  }
  if (n.tipo === 'v') {
    const x = n.ano && !e.series.some(s => s.id === n.ano) ? NaN : e.x(n.data)
    if (livre ? !Number.isFinite(x) : !dentro(x, x0, x1)) return null
    const data = e.dataTxt(n.data) + (n.ano ? `/${n.ano.slice(2)}` : ''), nome = n.rotulo.trim()
    const w = Math.max(largura(nome || data, t), nome ? largura(data, t - 1, 500) : 0)
    return { x, data, nome, w, lado: x + 6 + w > x1 ? -1 : 1, ancora: [x, y0 + 40] }
  }
  const caixa = (cx, cy, w, h) => ({ x: entre(cx - w / 2, x0 + 2, Math.max(x0 + 2, x1 - w - 2)), y: entre(cy - h / 2, y0 + 2, Math.max(y0 + 2, y1 - h - 2)), w, h })
  if (n.tipo === 'texto') {
    const p = e.series.some(s => s.id === n.serie) ? e.ponto(n.serie, n.data) : null
    if (!p) return null
    const vazio = !n.texto.trim(), linhas = quebrar(vazio ? 'Escreva…' : n.texto.trim(), Math.min(17 * t, larg * .5), t)
    const passo = t * 1.32, w = Math.max(...linhas.map(l => largura(l, t))) + 1.5 * t, h = linhas.length * passo + t * .95
    const c = caixa(p.x + n.dx * larg, p.y + n.dy * alt, w, h)
    return { p, c, linhas, passo, vazio, seta: flecha(c, p), ancora: [c.x + w / 2, c.y + h] }
  }
  // régua: os valores são os do dado de hoje, não os do dia em que foi fixada
  const [de, ate] = n.de <= n.ate ? [n.de, n.ate] : [n.ate, n.de]
  const quais = e.series.filter(s => (n.serie ? s.id === n.serie : !e.foco || s.id === e.foco))
  const linhas = quais.flatMap(s => {
    const a = e.ponto(s.id, de), b = e.ponto(s.id, ate)
    if (!a || !b || a.data === b.data) return []
    const q = eixoDe(e, s.id), lido = v => { const texto = (s.fmt || q.fmt)(v); return { v, texto, unidade: q.un || (/%$/.test(texto) ? '%' : '') } }
    const r = comparar(lido(a.v), lido(b.v))
    return [{ s, a, b, dif: r.dif, pct: /\d/.test(r.pct) ? r.pct : '', sinal: r.d > 0 ? 'up' : r.d < 0 ? 'down' : '' }]
  })
  if (!linhas.length) return null
  const { a, b } = linhas[0], topo = `${n.serie ? `${n.serie} · ` : ''}${e.dataTxt(a.data)} → ${e.dataTxt(b.data)}`, sub = duracao(a.data, b.data)
  const col = [n.serie ? 0 : Math.max(...linhas.map(l => largura(curto(l.s.nome), t))) + 2 * t, Math.max(...linhas.map(l => largura(l.dif, t, 700))) + t, Math.max(0, ...linhas.map(l => largura(l.pct, t, 700)))]
  const passo = t * 1.45, w = Math.max(col[0] + col[1] + col[2], largura(topo, t), largura(sub, t - 1, 500)) + 1.7 * t, h = (linhas.length + 2) * passo + t * .9
  // sem lugar escolhido, ao lado do trecho para não cobrir as linhas medidas
  const lado = b.x + 10 + w <= x1 ? b.x + 10 + w / 2 : a.x - 10 - w >= x0 ? a.x - 10 - w / 2 : (a.x + b.x) / 2
  const c = n.dx == null ? caixa(lado, y0 + 6 + h / 2, w, h) : caixa((a.x + b.x) / 2 + n.dx * larg, y0 + n.dy * alt, w, h)
  return { a, b, linhas, topo, sub, col, passo, c, ancora: [c.x + w / 2, c.y + h] }
}
// da borda da caixa até perto do ponto, com a ponta da seta; sem espaço, não há seta
function flecha(c, p) {
  const cx = c.x + c.w / 2, cy = c.y + c.h / 2, dx = p.x - cx, dy = p.y - cy
  if (Math.abs(dx) <= c.w / 2 + 4 && Math.abs(dy) <= c.h / 2 + 4) return null
  const k = Math.min(dx ? c.w / 2 / Math.abs(dx) : Infinity, dy ? c.h / 2 / Math.abs(dy) : Infinity)
  const x1 = cx + dx * k, y1 = cy + dy * k, d = Math.hypot(p.x - x1, p.y - y1)
  if (d < 15) return null
  const u = [(p.x - x1) / d, (p.y - y1) / d], x2 = p.x - u[0] * 6, y2 = p.y - u[1] * 6
  const asa = s => `${(x2 - u[0] * 8 - s * u[1] * 4).toFixed(1)},${(y2 - u[1] * 8 + s * u[0] * 4).toFixed(1)}`
  return { x1, y1, x2: x2 - u[0] * 5, y2: y2 - u[1] * 5, ponta: `${x2.toFixed(1)},${y2.toFixed(1)} ${asa(1)} ${asa(-1)}` }
}
// ── Movimento ────────────────────────────────────────────────────────────────
const DURA = 620
const bez = (a, b, t) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3
function curva(x) { // cubic-bezier(.4, 0, .15, 1)
  let a = 0, b = 1
  for (let i = 0; i < 20; i++) { const m = (a + b) / 2; if (bez(.4, .15, m) < x) a = m; else b = m }
  return bez(0, 1, a)
}
// a anotação entre a posição antiga e a nova
function meio(tipo, a, b, p) {
  const m = (x, y) => x + (y - x) * p, ponto = (x, y) => (x ? { ...y, x: m(x.x, y.x), y: m(x.y, y.y) } : y)
  if (tipo === 'h') return { ...b, y: m(a.y, b.y) }
  if (tipo === 'v') return { ...b, x: m(a.x, b.x), desce: m(a.desce || 0, b.desce || 0) }
  const c = ponto(a.c, b.c)
  if (tipo === 'texto') { const q = ponto(a.p, b.p); return { ...b, p: q, c, seta: flecha(c, q) } }
  return { ...b, c, a: ponto(a.a, b.a), b: ponto(a.b, b.b), linhas: b.linhas.map(l => { const o = a.linhas.find(k => k.s.id === l.s.id); return o ? { ...l, a: ponto(o.a, l.a), b: ponto(o.b, l.b) } : l }) }
}
// `de` e `ate`: { e, postas }. Quem entra ou sai da vista vem ou vai pela escala e apaga
function misturar(de, ate, p) {
  const [x0, y0, x1, y1] = ate.e.area, fim = []
  const cabe = (n, s) => (n.tipo === 'h' ? dentro(s.y, y0, y1) : n.tipo !== 'v' || dentro(s.x, x0, x1))
  const anda = n => n.tipo === 'h' || n.tipo === 'v'
  for (const { n, s } of ate.postas) {
    const era = de.postas.find(q => q.n.id === n.id), a = era?.s || (anda(n) && dispor(n, de.e, true)), m = a ? meio(n.tipo, a, s, p) : s
    if (cabe(n, m)) fim.push({ n, s: m, op: Math.max(era?.op ?? (era ? 1 : 0), entre((p - .3) / .5, 0, 1)) })
  }
  for (const { n, s, op = 1 } of de.postas) {
    if (ate.postas.some(q => q.n.id === n.id)) continue
    const b = anda(n) && dispor(n, ate.e, true), m = b ? meio(n.tipo, s, b, p) : s
    if (cabe(n, m) && p < .45) fim.push({ n, s: m, op: op * (1 - p / .45), sai: true })
  }
  return fim
}

// rótulos de datas próximas descem uma linha em vez de se cobrirem
function empilhar(lista, t) {
  const fim = []
  for (const s of [...lista].sort((a, b) => a.x - b.x)) {
    const ini = s.lado > 0 ? s.x : s.x - s.w - 6, ate = ini + s.w + 12
    let i = 0
    while (fim[i] > ini) i++
    fim[i] = ate
    s.desce = i * t * 2.7
  }
}

// ── Do clique ao dado ────────────────────────────────────────────────────────
const noDesenho = (svg, e, ev) => { const r = svg.getBoundingClientRect(); return [(ev.clientX - r.left) * e.W / r.width, (ev.clientY - r.top) * e.H / r.height] }
function pontoPerto(e, x, y) {
  const data = e.dataEm(x), alvo = e.foco ? e.series.filter(s => s.id === e.foco) : e.series
  let melhor = null
  for (const s of alvo) { const p = data && e.ponto(s.id, data); if (p && (!melhor || Math.abs(p.y - y) < Math.abs(melhor.y - y))) melhor = { ...p, serie: s.id } }
  return melhor
}
// o nível gruda no dado que estiver perto do cursor; longe dele, fica onde foi posto.
// `fixo`: o eixo de um nível que já existe; um novo fica no eixo do dado em que grudou
function nivel(e, x, y, fixo) {
  const p = pontoPerto(e, x, y), a = p && Math.abs(p.y - y) < 9 ? eixoDe(e, p.serie) : null
  if (a && (!fixo || a === fixo)) return { valor: p.v, un: a.chave }
  const q = fixo || (e.foco && eixoDe(e, e.foco)) || e.eixos.find(k => dentro(y, k.area[1], k.area[3])) || e.eixos[0]
  return { valor: +q.valorEm(entre(y, q.area[1], q.area[3])).toFixed(q.casas), un: q.chave }
}
function novaNota(tipo, graf, e, x, y) {
  if (tipo === 'h') return { tipo, graf, ...nivel(e, x, y) }
  if (tipo === 'v') { const data = e.dataEm(x); return data && { tipo, graf, data, ano: e.anual && e.foco ? e.foco : null } }
  const p = pontoPerto(e, x, y)
  return p && { tipo, graf, data: p.data, serie: p.serie, texto: '', dx: p.x < (e.area[0] + e.area[2]) / 2 ? .1 : -.1, dy: p.y > (e.area[1] + e.area[3]) / 2 ? -.24 : .24 }
}
function porNota(tipo, graf, e, x, y) {
  const n = novaNota(tipo, graf, e, x, y), id = n && criar(n)
  if (id) escolher(id, true)
}
// Régua pronta na tela → anotação. `xs` são as posições na tela dos dois pontos
export function fixarRegua(svg, xs, ano) {
  const r = escalas.get(svg)
  if (!r) return
  const [de, ate] = xs.map(x => r.escala.dataEm(noDesenho(svg, r.escala, { clientX: x, clientY: 0 })[0]))
  const id = de && ate && de !== ate && criar({ tipo: 'regua', graf: r.graf, de, ate, serie: ano || r.escala.foco || null, cor: 'azul' })
  if (id) { abrirLapis(r.graf); escolher(id) }
}

// ── Desenho ──────────────────────────────────────────────────────────────────
function Marca({ n, s, e, t, escolhida, pegar }) {
  const [x0, y0, x1, y1] = e.area, c = cor(n.cor), traco = escolhida ? 2.2 : 1.5
  if (n.tipo === 'h') {
    const eixo = eixoDoNivel(e, n) || e.eixos[0], esq = eixo.lado === 'e', v = eixo.fmt(n.valor), cabe = esq ? x0 - 5 : e.W - x1 - 5, tv = Math.min(t, t * cabe / (largura(v, t, 700) + t * .8)), w = largura(v, t, 700) * tv / t + tv * .8, h = tv * 1.55, acima = s.y - eixo.area[1] > t * 2, xv = esq ? x0 - 3 - w : x1 + 3
    return (<>
      <line x1={x0} x2={x1} y1={s.y} y2={s.y} stroke={c} strokeWidth={traco}/>
      <line className="ms-nota-alvo" x1={x0} x2={x1} y1={s.y} y2={s.y} stroke="transparent" strokeWidth={14} onPointerDown={pegar('tudo')}/>
      {n.rotulo.trim() && <text className="ms-nota-t" x={x0 + 8} y={acima ? s.y - 7 : s.y + t + 4} fontSize={t} fill={c} onPointerDown={pegar('tudo')}>{n.rotulo.trim()}</text>}
      {/* o valor mora no eixo, fora da área das linhas */}
      <g data-area={esq ? `0 ${y0 - h} ${x0} ${y1 + h}` : `${x1} ${y0 - h} ${e.W} ${y1 + h}`} onPointerDown={pegar('tudo')}>
        <rect x={xv} y={s.y - h / 2} width={w} height={h} rx={h * .28} fill={c} stroke="var(--bloco)" strokeWidth={3} paintOrder="stroke"/>
        <text x={xv + w / 2} y={s.y} fontSize={tv} fill="var(--bloco)" textAnchor="middle" dominantBaseline="central" className="ms-nota-v">{v}</text>
      </g>
    </>)
  }
  if (n.tipo === 'v') {
    const x = s.x + s.lado * 6, y = y0 + t + s.desce, lado = s.lado > 0 ? 'start' : 'end'
    return (<>
      <line x1={s.x} x2={s.x} y1={y0} y2={y1} stroke={c} strokeWidth={traco} strokeDasharray="5 4"/>
      <line className="ms-nota-alvo" x1={s.x} x2={s.x} y1={y0} y2={y1} stroke="transparent" strokeWidth={14} onPointerDown={pegar('tudo')}/>
      <g onPointerDown={pegar('tudo')}>
        <text className="ms-nota-t" x={x} y={y} fontSize={t} fill={c} textAnchor={lado}>{s.nome || s.data}</text>
        {s.nome && <text className="ms-nota-t is-fraco" x={x} y={y + t * 1.2} fontSize={t - 1} fill="var(--tinta2)" textAnchor={lado}>{s.data}</text>}
      </g>
    </>)
  }
  const { c: q } = s
  const quadro = <rect x={q.x} y={q.y} width={q.w} height={q.h} rx={t * .6} fill="var(--bloco)" stroke={c} strokeWidth={escolhida ? 2 : 1.25} strokeOpacity={escolhida ? 1 : .75}/>
  if (n.tipo === 'texto') return (<>
    {s.seta && <line x1={s.seta.x1} y1={s.seta.y1} x2={s.seta.x2} y2={s.seta.y2} stroke={c} strokeWidth={1.5}/>}
    {s.seta && <polygon points={s.seta.ponta} fill={c}/>}
    <circle cx={s.p.x} cy={s.p.y} r={4} fill="var(--bloco)" stroke={c} strokeWidth={2}/>
    <circle className="ms-nota-alvo" cx={s.p.x} cy={s.p.y} r={12} fill="transparent" onPointerDown={pegar('ponto')}/>
    <g onPointerDown={pegar('caixa')}>
      {quadro}
      {s.linhas.map((l, i) => <text key={i} className="ms-nota-c" x={q.x + t * .75} y={q.y + t * .48 + s.passo * (i + .5)} fontSize={t} dominantBaseline="central" fill="var(--tinta)" fillOpacity={s.vazio ? .5 : 1}>{l}</text>)}
    </g>
  </>)
  const xi = q.x + t * .85, yi = i => q.y + t * .45 + s.passo * (i + .5)
  return (<>
    <rect x={s.a.x} y={y0} width={Math.max(0, s.b.x - s.a.x)} height={y1 - y0} fill={c} fillOpacity={.09} pointerEvents="none"/>
    {[['de', s.a.x], ['ate', s.b.x]].map(([k, x]) => (
      <g key={k}>
        <line x1={x} x2={x} y1={y0} y2={y1} stroke={c} strokeOpacity={.6} strokeWidth={traco - .3}/>
        <line className="ms-nota-alvo" x1={x} x2={x} y1={y0} y2={y1} stroke="transparent" strokeWidth={14} onPointerDown={pegar(n.de <= n.ate ? k : k === 'de' ? 'ate' : 'de')}/>
      </g>
    ))}
    {s.linhas.map(l => [l.a, l.b].map((p, i) => <circle key={l.s.id + i} cx={p.x} cy={p.y} r={4} fill="var(--bloco)" stroke={l.s.cor} strokeWidth={2} pointerEvents="none"/>))}
    <g onPointerDown={pegar('caixa')}>
      {quadro}
      <text className="ms-nota-c" x={xi} y={yi(0)} fontSize={t} dominantBaseline="central" fill="var(--tinta)">{s.topo}</text>
      <text className="ms-nota-c is-fraco" x={xi} y={yi(1)} fontSize={t - 1} dominantBaseline="central" fill="var(--tinta2)">{s.sub}</text>
      {s.linhas.map((l, i) => {
        const tom = l.sinal ? `var(--${l.sinal})` : 'var(--tinta2)', y = yi(i + 2), fim = xi + s.col[0] + s.col[1] - t
        return (
          <React.Fragment key={l.s.id}>
            {!n.serie && <circle cx={xi + 4} cy={y} r={4} fill={l.s.cor}/>}
            {!n.serie && <text className="ms-nota-c" x={xi + t} y={y} fontSize={t} dominantBaseline="central" fill="var(--tinta)">{curto(l.s.nome)}</text>}
            <text className="ms-nota-v" x={fim} y={y} fontSize={t} textAnchor="end" dominantBaseline="central" fill={tom}>{l.dif}</text>
            {l.pct && <text className="ms-nota-v" x={fim + t + s.col[2]} y={y} fontSize={t} textAnchor="end" dominantBaseline="central" fill={tom}>{l.pct}</text>}
          </React.Fragment>
        )
      })}
    </g>
  </>)
}

const NOMES = { h: 'Nível', v: 'Data', texto: 'Comentário', regua: 'Medida' }
const dizer = (n, s, e) => (n.tipo === 'h' ? `Nível ${(eixoDoNivel(e, n) || e.eixos[0]).fmt(n.valor)} ${n.rotulo}` : n.tipo === 'v' ? `Data ${s.data} ${n.rotulo}` : n.tipo === 'texto' ? `Comentário: ${n.texto}` : `Medida, ${s.topo}`).trim()

let vez = 0
export function Notas({ graf, escala: e }) {
  const { notas, ocultos, graf: aberto, ferramenta, escolhida } = useNotas()
  const ref = React.useRef(null)
  const [previa, setPrevia] = React.useState(null)
  const editando = aberto === graf, usa = editando ? ferramenta : null
  React.useLayoutEffect(() => { const svg = ref.current?.ownerSVGElement; if (svg) escalas.set(svg, { graf, escala: e }) })
  React.useEffect(() => { if (!usa) setPrevia(null) }, [usa])
  React.useEffect(trocou, [graf]) // o botão do cartão lê daqui de que gráfico se trata

  const t = letra(e)
  const minhas = ocultos.includes(graf) ? [] : notas.filter(n => n.graf === graf)
  const postas = minhas.map(n => ({ n, s: dispor(n, e) })).filter(p => p.s)
  empilhar(postas.filter(p => p.n.tipo === 'v').map(p => p.s), t)
  // as caixas ficam por cima; entre as datas, a da esquerda, cujo nome cruza a linha seguinte
  const plano = p => (p.n.tipo === 'v' ? 1e5 - p.s.x : p.n.tipo === 'h' ? 0 : 2e5)
  postas.sort((a, b) => plano(a) - plano(b))

  const [anda, setAnda] = React.useState(null) // { de, p } enquanto a escala muda
  const cena = React.useRef(null), relogio = React.useRef(0)
  const vista = anda ? misturar(anda.de, { e, postas }, anda.p) : postas
  React.useLayoutEffect(() => {
    const antes = cena.current, onde = JSON.stringify(postas.map(p => p.s))
    cena.current = { e, notas, onde, postas: vista }
    // só o que vem do gráfico anda; o que muda na própria anotação responde na hora
    if (!antes || antes.e === e || antes.onde === onde) return
    const svg = ref.current.ownerSVGElement
    // o motor do gráfico decide na sequência se esta troca tem movimento
    queueMicrotask(() => {
      cancelAnimationFrame(relogio.current)
      if (antes.notas !== notas || !svg.isConnected || !svg.hasAttribute('data-movendo')) { if (anda) flushSync(() => setAnda(null)); return }
      const de = { e: antes.e, postas: antes.postas }
      // o relógio é o da própria linha em movimento: nenhuma das duas se adianta
      const guia = svg.getAnimations({ subtree: true }).find(a => a.id === 'ms-mov' && a.effect.getTiming().duration === DURA && a.effect.target?.tagName === 'path')
      let inicio = null
      const passo = agora => {
        inicio ??= agora
        const t = (guia && guia.playState !== 'finished' && guia.currentTime != null ? guia.currentTime : agora - inicio) / DURA
        flushSync(() => setAnda(t >= 1 ? null : { de, p: curva(t) }))
        if (t < 1) relogio.current = requestAnimationFrame(passo)
      }
      flushSync(() => setAnda({ de, p: 0 }))
      relogio.current = requestAnimationFrame(passo)
    })
  })
  React.useEffect(() => () => cancelAnimationFrame(relogio.current), [])

  const pegar = n => parte => ev => {
    if (ev.button !== 0) return
    ev.stopPropagation()
    const svg = ref.current.ownerSVGElement, grupo = `arrasta-${++vez}`, inicio = [ev.clientX, ev.clientY], s = dispor(n, e)
    const [mx, my] = noDesenho(svg, e, ev), [x0, y0, x1, y1] = e.area
    // distância entre o cursor e o que foi pego: nada salta ao começar
    const pega = parte === 'caixa' ? [s.c.x + s.c.w / 2 - mx, s.c.y + s.c.h / 2 - my] : [0, 0]
    let andou = false
    const mover = m => {
      if (!andou && (!editando || Math.hypot(m.clientX - inicio[0], m.clientY - inicio[1]) < 4)) return
      if (!andou) { andou = true; if (escolhida !== n.id) escolher(null); svg.parentElement.setAttribute('data-arrastando', '') }
      const [x, y] = noDesenho(svg, e, m), px = entre(x, x0, x1), larg = x1 - x0, alt = y1 - y0
      let novo = null
      if (n.tipo === 'h') novo = nivel(e, px, y, eixoDoNivel(e, n))
      else if (n.tipo === 'v') novo = { data: e.dataEm(px) }
      else if (parte === 'caixa') {
        const cx = entre(x + pega[0], x0 + s.c.w / 2, x1 - s.c.w / 2), cy = entre(y + pega[1], y0 + s.c.h / 2, y1 - s.c.h / 2)
        novo = n.tipo === 'texto' ? { dx: (cx - s.p.x) / larg, dy: (cy - s.p.y) / alt } : { dx: (cx - (s.a.x + s.b.x) / 2) / larg, dy: (cy - y0) / alt }
      } else if (parte === 'ponto') { const p = pontoPerto(e, px, y); novo = p && { data: p.data, serie: p.serie } }
      else { const data = e.dataEm(px), outra = parte === 'de' ? n.ate : n.de; novo = data && data !== outra && { [parte]: data } }
      if (novo) alterar(n.id, novo, { grupo, guardar: false })
    }
    const fim = () => {
      window.removeEventListener('pointermove', mover); window.removeEventListener('pointerup', fim); window.removeEventListener('pointercancel', fim)
      svg.parentElement?.removeAttribute('data-arrastando')
      if (andou) { salvar(); return }
      if (!editando) abrirLapis(graf)
      escolher(n.id)
    }
    window.addEventListener('pointermove', mover); window.addEventListener('pointerup', fim); window.addEventListener('pointercancel', fim)
  }
  const tecla = n => ev => {
    if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); escolher(n.id, true) }
  }

  const [x0, y0, x1, y1] = e.area
  const espiar = ev => { const [x, y] = noDesenho(ref.current.ownerSVGElement, e, ev), n = novaNota(usa, graf, e, x, y); setPrevia(n ? { ...n, id: 'previa', cor: 'tinta', rotulo: '', texto: '' } : null) }
  const sombra = usa && previa?.tipo === usa ? dispor(previa, e) : null
  if (sombra) sombra.desce = 0
  return (
    <g ref={ref} className="ms-notas" data-nome={graf} data-area={e.area.join(' ')} data-editando={editando ? '' : undefined}
      onMouseDown={ev => ev.stopPropagation()} onClick={ev => ev.stopPropagation()} onDoubleClick={ev => ev.stopPropagation()}>
      {vista.map(({ n, s, op = 1, sai }) => (
        <g key={n.id} className="ms-nota" data-nota={n.id} data-ano={e.anual ? n.serie || n.ano || undefined : undefined} data-escolhida={escolhida === n.id ? '' : undefined}
          opacity={e.foco && (n.serie || n.ano) && (n.serie || n.ano) !== e.foco ? .15 * op : op} pointerEvents={sai ? 'none' : undefined}
          tabIndex={editando ? 0 : undefined} role={editando ? 'button' : undefined} aria-label={dizer(n, s, e)} onKeyDown={editando ? tecla(n) : undefined}>
          <Marca n={n} s={s} e={e} t={t} escolhida={escolhida === n.id} pegar={pegar(n)}/>
        </g>
      ))}
      {usa && (
        <g className="ms-nota-apoio">
          {sombra && <g opacity={.6} pointerEvents="none">{usa === 'texto'
            ? <circle cx={sombra.p.x} cy={sombra.p.y} r={6} fill="var(--bloco)" stroke="var(--tinta)" strokeWidth={2.5}/>
            : <Marca n={previa} s={sombra} e={e} t={t} pegar={() => undefined}/>}</g>}
          <rect className="rx-no-anim" x={x0} y={y0} width={x1 - x0} height={y1 - y0} fill="transparent" onPointerMove={espiar} onPointerLeave={() => setPrevia(null)}
            onClick={ev => { const [x, y] = noDesenho(ref.current.ownerSVGElement, e, ev); porNota(usa, graf, e, x, y) }}/>
        </g>
      )}
    </g>
  )
}

// ── Barrinha do lápis ────────────────────────────────────────────────────────
const Ic = ({ d }) => <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d}/></svg>
const IC = {
  regua: 'M4 5v14M20 5v14M7.500 12h9M10 9l-3 3 3 3M14 9l3 3-3 3', h: 'M3 12h18', v: 'M12 3v3M12 9v3M12 15v3M12 20.900v.1',
  texto: 'M5 5h14v10h-8l-4 4v-4H5zM9 9h6M9 12h3', desfazer: 'M9 7L4 12l5 5M4 12h10a5 5 0 0 1 5 5v1',
  olho: 'M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12zM12 9.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5z',
  fechado: 'M4 4l16 16M9.900 5.800A9 9 0 0 1 12 5.500c6 0 9.500 6.500 9.500 6.500a16 16 0 0 1-2.700 3.400M6.300 7.700A15.500 15.500 0 0 0 2.500 12S6 18.500 12 18.500a9 9 0 0 0 4.200-1M10.200 10.300a2.500 2.500 0 0 0 3.500 3.500',
  mais: 'M5 12h.01M12 12h.01M19 12h.01', lixo: 'M5 7h14M10 7V4.500h4V7M7 7l1 12.500h8L17 7', certo: 'M5 12.500l4.500 4.500L19 7.500',
}
const DICAS = { h: 'Clique no gráfico, na altura do nível', v: 'Clique no gráfico, na data', texto: 'Clique no ponto que quer comentar' }
const quantas = n => (n === 1 ? '1 anotação' : `${n} anotações`)

function Mais({ graf, tem, avisar }) {
  const [aberto, setAberto] = React.useState(false)
  const ref = React.useRef(null), arquivo = React.useRef(null)
  React.useEffect(() => {
    if (!aberto) return
    const fora = e => { if (!ref.current?.contains(e.target)) setAberto(false) }
    const tecla = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setAberto(false); ref.current?.querySelector('button').focus() } }
    window.addEventListener('pointerdown', fora, true); window.addEventListener('keydown', tecla, true)
    return () => { window.removeEventListener('pointerdown', fora, true); window.removeEventListener('keydown', tecla, true) }
  }, [aberto])
  const fazer = f => () => { setAberto(false); f() }
  const restaurar = async e => {
    const f = e.target.files[0]
    e.target.value = ''
    if (!f) return
    const n = restaurarCopia(await f.text())
    avisar(n === null ? 'Este arquivo não é uma cópia das anotações' : n ? `${quantas(n)} de volta` : 'Nada novo nesta cópia')
  }
  return (
    <div className="ms-lapis-mais" ref={ref}>
      <button type="button" aria-label="Mais opções das anotações" title="Mais opções" aria-expanded={aberto} onClick={() => setAberto(a => !a)}><Ic d={IC.mais}/></button>
      {aberto && (
        <div className="ms-lapis-menu">
          <button type="button" onClick={fazer(() => { baixarCopia(); avisar('Cópia baixada, com as anotações de todos os gráficos') })}>Baixar uma cópia</button>
          <button type="button" onClick={fazer(() => arquivo.current.click())}>Restaurar de uma cópia</button>
          <button type="button" disabled={!tem} onClick={fazer(() => apagarTodas(graf))}>Apagar as deste gráfico</button>
        </div>
      )}
      <input ref={arquivo} type="file" accept=".json,application/json" hidden onChange={restaurar}/>
    </div>
  )
}

function Barra({ graf, e }) {
  const { notas, ocultos, ferramenta, erro } = useNotas()
  const ref = React.useRef(null)
  const [aviso, setAviso] = React.useState('')
  React.useEffect(() => { if (!aviso) return; const p = setTimeout(() => setAviso(''), 3500); return () => clearTimeout(p) }, [aviso])
  // em tela cheia o gráfico cede a altura da barrinha
  React.useEffect(() => {
    const ajustar = () => { if (document.querySelector('.card[data-cheio]')) window.dispatchEvent(new Event('resize')) }
    ajustar()
    return () => { desligarRegua(); setTimeout(ajustar) }
  }, [])
  const minhas = notas.filter(n => n.graf === graf), some = ocultos.includes(graf), fora = some ? 0 : minhas.filter(n => !dispor(n, e)).length
  const usar = tipo => ev => {
    desligarRegua()
    if (some) alternarOcultas(graf)
    // pelo teclado não há onde clicar: nasce no último dado e se ajusta nos campos
    if (ev.detail === 0) { const s = e.series.find(x => x.id === e.foco) || e.series[0], p = s && e.ultimo(s.id); if (p) { porNota(tipo, graf, e, p.x, p.y); return } }
    usarFerramenta(ferramenta === tipo ? null : tipo)
  }
  const texto = erro ? 'Não deu para salvar: o espaço deste navegador acabou' : aviso || DICAS[ferramenta]
    || (some ? `${quantas(minhas.length)} ${minhas.length === 1 ? 'escondida' : 'escondidas'}` : minhas.length ? quantas(minhas.length) : 'Fica salvo só neste navegador')
  return (
    <div className="ms-lapis" ref={ref} role="toolbar" aria-label="Anotar no gráfico">
      <div className="ms-lapis-usos">
        {/* a régua é ligada em interacao.js, que também cuida do estado deste botão */}
        <button type="button" data-acao="medir" onClick={() => usarFerramenta(null)}><Ic d={IC.regua}/><span>Régua</span></button>
        {[['h', 'Horizontal'], ['v', 'Vertical'], ['texto', 'Texto']].map(([k, nome]) => <button key={k} type="button" aria-pressed={ferramenta === k} onClick={usar(k)}><Ic d={IC[k]}/><span>{nome}</span></button>)}
      </div>
      <p role="status" data-erro={erro ? '' : undefined}>{texto}{!ferramenta && !aviso && !erro && !!fora && <span title="Estão em outro período, em outra moeda ou em anos desligados"> · {fora} fora desta vista</span>}</p>
      <button type="button" aria-label="Desfazer" title="Desfazer (Ctrl+Z)" disabled={!podeDesfazer()} onClick={desfazer}><Ic d={IC.desfazer}/></button>
      <button type="button" aria-label={some ? 'Mostrar anotações' : 'Esconder anotações'} title={some ? 'Mostrar anotações' : 'Esconder anotações'} aria-pressed={some} disabled={!minhas.length} onClick={() => alternarOcultas(graf)}><Ic d={some ? IC.fechado : IC.olho}/></button>
      <Mais graf={graf} tem={!!minhas.length} avisar={setAviso}/>
      <button type="button" className="ms-lapis-fim" onClick={() => fecharLapis()}>Concluir</button>
    </div>
  )
}

// ── Edição de uma anotação ───────────────────────────────────────────────────
// "1.234,5", "1234.5" e "+3,2%"; `milhar`: o gráfico escreve com ponto de milhar, então
// "12.345" são doze mil
const numeroDe = (s, milhar) => { const t = s.replace(/\s|[^\d]+$/g, ''), v = +(t.includes(',') || (milhar && /^[+-]?\d{1,3}(\.\d{3})+$/.test(t)) ? t.replace(/\./g, '').replace(',', '.') : t); return t && Number.isFinite(v) ? v : null }
const mesDe = s => { const m = s.trim().match(/^(\d{1,2})\/(\d{4})$/); return m && +m[1] >= 1 && +m[1] <= 12 && +m[2] > 1900 ? `${m[2]}-${m[1].padStart(2, '0')}-01` : null }
const diaDe = s => { const m = s.trim().match(/^(\d{1,2})\/(\d{1,2})$/); return m && +m[1] >= 1 && +m[1] <= 31 && +m[2] >= 1 && +m[2] <= 12 ? `${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : null }
// Campo que aceita rascunho: só vale para o gráfico quando o que está escrito faz sentido
function Campo({ valor, ler, aoMudar, ...resto }) {
  const [rascunho, setRascunho] = React.useState(null)
  return <input {...resto} value={rascunho ?? valor} aria-invalid={rascunho != null && ler(rascunho) == null ? true : undefined}
    onChange={ev => { setRascunho(ev.target.value); const v = ler(ev.target.value); if (v != null) aoMudar(v) }} onBlur={() => setRascunho(null)}/>
}
function Editor({ n, e }) {
  const { digitar } = useNotas()
  const ref = React.useRef(null)
  const s = dispor(n, e), onde = s?.ancora.join()
  React.useLayoutEffect(() => {
    const el = ref.current, caixa = el.parentElement, svg = caixa.querySelector(':scope > svg[data-graf]')
    if (!s || !svg) return
    const c = caixa.getBoundingClientRect(), r = svg.getBoundingClientRect(), k = r.width / e.W
    const x = r.left - c.left + s.ancora[0] * k, y = r.top - c.top + s.ancora[1] * r.height / e.H, w = el.offsetWidth, h = el.offsetHeight
    const topo = s.c ? r.top - c.top + s.c.y * k : y // caixa anotada não pode ficar coberta
    el.style.left = `${entre(x - w / 2, 4, Math.max(4, c.width - w - 4))}px`
    el.style.top = `${y + 12 + h <= r.bottom - c.top ? y + 12 : topo - 12 - h >= 0 ? topo - 12 - h : Math.max(0, r.bottom - c.top - h)}px`
  }, [onde, n.id])
  React.useEffect(() => {
    const campo = digitar ? ref.current.querySelector('textarea, input') : null
    campo?.focus({ preventScroll: true }); campo?.select?.()
  }, [n.id, digitar])
  const mudar = novo => alterar(n.id, novo)
  const eixo = n.tipo === 'h' ? eixoDoNivel(e, n) || e.eixos[0] : null, mult = eixo?.mult || 1
  const escrito = eixo && (eixo.campo || (v => eixo.fmt(v).replace(/[^\d]+$/, ''))), milhar = eixo && escrito(123456 / mult).includes('.')
  // a linha fica onde está e passa a ser lida na outra escala; se essa ocupa outra parte
  // do desenho, vai para o meio dela
  const trocarEixo = chave => {
    const q = e.eixos.find(a => a.chave === chave), y = eixo.y(n.valor), [, a, , b] = q.area
    mudar({ un: chave, valor: +q.valorEm(dentro(y, a, b) ? y : (a + b) / 2).toFixed(q.casas) })
  }
  const enter = ev => { if (ev.key === 'Enter' && !ev.shiftKey && !ev.nativeEvent.isComposing && !ev.target.closest('button')) { ev.preventDefault(); escolher(null) } }
  return (
    <div className="ms-nota-ed" ref={ref} role="group" aria-label={`Editar ${NOMES[n.tipo].toLowerCase()}`} onKeyDown={enter}>
      {n.tipo === 'texto' && <textarea rows={3} maxLength={TEXTO_MAX} aria-label="Comentário" placeholder="O que aconteceu aqui?" value={n.texto} onChange={ev => mudar({ texto: ev.target.value })}/>}
      {(n.tipo === 'h' || n.tipo === 'v') && <input type="text" maxLength={ROTULO_MAX} aria-label="Nome" placeholder={n.tipo === 'h' ? 'Nome (opcional)' : 'Ex.: Tarifa'} value={n.rotulo} onChange={ev => mudar({ rotulo: ev.target.value })}/>}
      {n.tipo === 'h' && <label><span>Valor</span><Campo key={n.id} type="text" inputMode="decimal" valor={escrito(n.valor)} ler={s => numeroDe(s, milhar)} aoMudar={v => mudar({ valor: v / mult })}/><span>{eixo.un}</span></label>}
      {n.tipo === 'h' && e.eixos.length > 1 && <select aria-label="Escala do nível" value={eixo.chave} onChange={ev => trocarEixo(ev.target.value)}>
        {e.eixos.map(a => <option key={a.chave} value={a.chave}>{a.nome || (a.lado === 'e' ? 'Escala da esquerda' : 'Escala da direita')}</option>)}
      </select>}
      {n.tipo === 'v' && <div className="ms-nota-campos">
        {e.grade ? <select aria-label="Data" value={e.dataEm(e.x(n.data))} onChange={ev => mudar({ data: ev.target.value })}>{e.grade.map(g => <option key={g.doy} value={deDoy(g.doy)}>{g.nome}</option>)}</select>
          : !e.anual && !e.comDia ? <label><span>Mês</span><Campo key={n.id} type="text" size={8} placeholder="mm/aaaa" valor={n.data.slice(0, 7).split('-').reverse().join('/')} ler={mesDe} aoMudar={data => mudar({ data })}/></label>
          : e.anual ? <label><span>Dia</span><Campo key={n.id} type="text" size={6} valor={n.data.split('-').reverse().join('/')} ler={diaDe} aoMudar={data => mudar({ data })}/></label>
          : <label><span>Dia</span><Campo key={n.id} type="date" valor={n.data} ler={v => (/^\d{4}-\d\d-\d\d$/.test(v) && +v.slice(0, 4) > 1900 ? v : null)} aoMudar={data => mudar({ data })}/></label>}
        {e.anual && <select aria-label="Em que anos vale" value={n.ano || ''} onChange={ev => mudar({ ano: ev.target.value || null })}>
          <option value="">Todos os anos</option>
          {[...new Set([n.ano, ...e.series.map(x => x.id)].filter(Boolean))].sort().reverse().map(a => <option key={a} value={a}>Só {a}</option>)}
        </select>}
      </div>}
      <div className="ms-nota-pe">
        <div className="ms-nota-cores" role="group" aria-label="Cor">{CORES.map(([c, nome]) => <button key={c} type="button" aria-label={nome} title={nome} aria-pressed={n.cor === c} style={{ '--cor': cor(c) }} onClick={() => mudar({ cor: c })}/>)}</div>
        <button type="button" className="ms-nota-lixo" aria-label="Apagar" title="Apagar (Delete)" onClick={() => apagar(n.id)}><Ic d={IC.lixo}/></button>
        <button type="button" className="ms-nota-ok" aria-label="Pronto" title="Pronto (Enter)" onClick={() => escolher(null)}><Ic d={IC.certo}/></button>
      </div>
    </div>
  )
}

const escreve = el => !!el?.closest?.('input, textarea, select')
// Vai logo depois do <svg>, no mesmo contêiner
export function Lapis({ graf, escala: e }) {
  const { graf: aberto, escolhida, notas } = useNotas(), ligado = aberto === graf
  React.useEffect(() => {
    if (!ligado) return
    const tecla = ev => {
      if (ev.defaultPrevented || document.querySelector('.card[data-regua]')) return
      const para = () => { ev.preventDefault(); ev.stopPropagation() }
      if (ev.key === 'Escape') { para(); sair() }
      else if (escreve(ev.target)) return
      else if (ev.key === 'Delete' || ev.key === 'Backspace') {
        const id = ev.target.closest?.('[data-nota]')?.dataset.nota || escolhida
        if (id) { para(); apagar(id) }
      } else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z' && podeDesfazer()) { para(); desfazer() }
    }
    const sair = () => { if (escolhida) escolher(null); else if (verNotas().ferramenta) usarFerramenta(null); else fecharLapis() }
    // clicar em outro lugar conclui a edição
    const fora = ev => { if (escolhida && !ev.target.closest?.('.ms-nota, .ms-nota-ed')) escolher(null) }
    window.addEventListener('keydown', tecla, true); window.addEventListener('pointerdown', fora, true)
    return () => { window.removeEventListener('keydown', tecla, true); window.removeEventListener('pointerdown', fora, true) }
  }, [ligado, escolhida])
  // ao trocar de aba o lápis não fica aberto para trás
  React.useEffect(() => () => fecharLapis(graf), [graf])
  if (!ligado) return null
  const n = notas.find(x => x.id === escolhida)
  return <>{n && <Editor n={n} e={e}/>}<Barra graf={graf} e={e}/></>
}

// ── Escalas prontas ──────────────────────────────────────────────────────────
// o gráfico de um eixo só entrega un, casas, fmt, y e valorEm soltos
const comEixos = ({ eixos, un, casas, fmt, y, valorEm, mult, campo, lado, ...base }) => ({
  ...base, eixos: (eixos || [{ un, casas, fmt, y, valorEm, mult, campo, lado }]).map(a => ({ ...a, un: a.un || '', chave: a.chave || a.un || '', area: a.area || base.area })),
})
// Contínuo: linhas { year, month, day, ... } em ordem de data. `t(linha)` é o tempo na
// régua do próprio gráfico; xDe(t) e tEm(x), a ida e a volta. `passo`: meses entre um
// dado e o seguinte, quando o gráfico não é mensal nem diário
export function escalaContinua({ linhas, campos, t, xDe, tEm, passo, dataTxt, ...resto }) {
  const e = comEixos(resto), comDia = linhas.some(r => r.day), eixo = id => eixoDe(e, id)
  const tempo = data => { const r = deIso(data); return t(passo ? { ...r, month: r.month - (r.month - 1) % passo } : r) }
  // posição da linha mais perto de um instante
  const perto = alvo => {
    let a = 0, b = linhas.length - 1
    while (a < b) { const m = (a + b) >> 1; if (t(linhas[m]) < alvo) a = m + 1; else b = m }
    return a && alvo - t(linhas[a - 1]) <= t(linhas[a]) - alvo ? a - 1 : a
  }
  return Object.assign(e, {
    anual: false, comDia, dataTxt: dataTxt || (d => escreverData(d, comDia)),
    series: campos.map(f => ({ id: f.key, nome: f.label, cor: f.color, eixo: f.eixo || 0, fmt: f.fmt })),
    x: data => xDe(tempo(data)),
    dataEm: x => (linhas.length ? isoDe(linhas[perto(tEm(x))]) : null),
    ponto: (id, data) => {
      if (!linhas.length) return null
      const alvo = Date.parse(data), i = perto(tempo(data))
      // dia sem dado nesta série: vale o vizinho mais próximo, até dez dias
      let r = null
      for (let k = 0; k < 12 && !r; k++) r = [linhas[i - k], linhas[i + k]].find(q => q && q[id] != null)
      return r && Math.abs(Date.parse(isoDe(r)) - alvo) < (passo || 0) * 31 * 864e5 + 10 * 864e5 ? { x: xDe(t(r)), y: eixo(id).y(r[id]), v: r[id], data: isoDe(r) } : null
    },
    tabela: () => tabelaContinua(e, linhas, !!passo),
    ultimo: id => { const r = linhas.findLast(q => q[id] != null); return r && { x: xDe(t(r)), y: eixo(id).y(r[id]) } },
  })
}
// Sazonal: porAno { ano: [{ doy, value }] }. Com um dado por mês, bimestre ou trimestre,
// `grade` diz onde as datas podem cair. xDe(doy, ano): nas barras, cada ano tem o seu lugar
export function escalaAnual({ porAno, anos, corDe, xDe, doyEm, grade, extras, nomeAno, ...resto }) {
  const e = comEixos(resto), { y } = e.eixos[0]
  const daGrade = f => grade.reduce((a, b) => (f(b) < f(a) ? b : a))
  return Object.assign(e, {
    anual: true, comDia: !grade, grade, nomeAno, dataTxt: d => (grade ? daGrade(g => Math.abs(g.doy - doyDe(d))).nome : escreverData(d)),
    series: anos.map(a => ({ id: String(a), nome: String(a), cor: corDe(a) })),
    x: data => xDe(doyDe(data)),
    dataEm: x => deDoy(grade ? daGrade(g => Math.abs(xDe(g.doy) - x)).doy : entre(Math.round(doyEm(x)), 1, 365)),
    ponto: (id, data) => {
      const doy = doyDe(data)
      let r = null
      for (const p of porAno[id] || []) if (!r || Math.abs(p.doy - doy) < Math.abs(r.doy - doy)) r = p
      return r && Math.abs(r.doy - doy) <= (grade ? 14 : 4) ? { x: xDe(r.doy, id), y: y(r.value), v: r.value, data: deDoy(r.doy) } : null
    },
    tabela: () => tabelaAnual(e, porAno, extras),
    ultimo: id => { const r = porAno[id]?.at(-1); return r && { x: xDe(r.doy, id), y: y(r.value) } },
  })
}
// Doze meses, seis bimestres ou quatro trimestres: as datas, os dados de cada ano (em
// ordem, com null onde falta) e a posição de um dia, contada em períodos
export const gradeDe = nomes => nomes.map((nome, i) => ({ doy: ANTES[i * 12 / nomes.length] + 1, nome }))
export const naGrade = valores => valores.flatMap((value, i) => (value == null ? [] : [{ doy: ANTES[i * 12 / valores.length] + 1, value }]))
export const periodoDe = (doy, n) => { const [m, d] = deDoy(doy).split('-').map(Number); return (m - 1 + (d - 1) / 31) * n / 12 }
