import { calmo } from './grafico.jsx'

// O gráfico do bloco viaja até o gráfico da aba: a linha sai do bloco, espera no
// lugar do primeiro cartão enquanto os dados chegam e pousa em cima da linha de
// verdade, nas mesmas datas. Só acontece quando os dois mostram a mesma série:
// antes de pousar, `conferir` compara as duas curvas; se não baterem, a linha só some.
//   bloco → { card, chave e data de cada ponto da série na base da aba }
const p2 = n => String(n).padStart(2, '0')
const dia = r => `${r.year}-${p2(r.month)}-${p2(r.day)}`
const serie = (linhas, campo, data = dia) => (linhas || []).filter(r => r[campo] != null).map(data)
const ROTAS = {
  m: { card: 'card-macro-cdi', datas: d => { const s = d.selic_snapshots; return serie(s?.bySnapshot?.[s.snapshots?.at(-1)], 'value', r => `${r.year}-${p2(r.month)}`) } },
  t: { card: 'card-transport-freights', datas: d => serie(d.transport_freights, 'sorriso_santos') },
  f: { card: 'card-frango-mi', datas: d => serie(d.frango_mi_daily, 'value') },
  s: { card: 'card-software-peers', datas: d => serie(d.software_peers, 'totvs') },
}
const IDA = 440, POUSO = 480, ESPERA = 150
const NS = 'http://www.w3.org/2000/svg'
let voo = null

// Antes de sair da página inicial: onde está cada ponto, na tela
export function decolar(bloco) {
  const g = bloco.querySelector('.ms-graf'), rota = ROTAS[bloco.dataset.bloco]
  if (!rota || !g?.linha?.pontos || calmo() || !CSS.supports('d', 'path("M0 0")')) return null
  const r = g.getBoundingClientRect(), { pontos, w, h, bolas = 0 } = g.linha
  if (r.top < 0 || r.bottom > window.innerHeight) return null // gráfico cortado pela tela
  return { rota, bolas, datas: pontos.map(p => p[0]), pts: pontos.map(([, x, y]) => [r.left + x * r.width / w, r.top + y * r.height / h]) }
}

const tracado = pts => pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('')
const bolinhas = pts => pts.map(p => `M${p[0].toFixed(1)} ${p[1].toFixed(1)}h0`).join('')
// Leva a linha até `alvo`, com o relógio das outras animações da página. `linha` e
// `pontos` trazem as propriedades que mudam junto, em pares [de, até].
function andar(v, alvo, { linha, pontos }, tempos) {
  // interrompida no meio, parte de onde está
  const t = v.ida?.effect.getComputedTiming().progress
  if (t != null) v.pts = v.pts.map((p, i) => [0, 1].map(k => v.de[i][k] + (p[k] - v.de[i][k]) * t))
  const de = v.pts, op = { ...tempos, fill: 'both', easing: 'cubic-bezier(.6, .05, .2, 1)' }
  v.de = de; v.pts = alvo
  const forma = f => [de, alvo].map(q => `path("${f(q)}")`)
  v.ida = v.linha.animate({ d: forma(tracado), ...linha }, op)
  v.pontos?.animate({ d: forma(bolinhas), ...pontos }, op)
  return v.ida
}

// Com a tela de carregamento já no lugar
export function voar(v) {
  const vaga = document.querySelector('#conteudo .ms-osso'), app = document.querySelector('.ms-app')
  if (!v || !vaga) return
  pararVoo()
  vaga.setAttribute('data-viagem', '')
  const camada = document.createElement('div')
  camada.className = 'ms-chegada ms-viagem'
  camada.setAttribute('aria-hidden', 'true')
  camada.style.height = `${window.innerHeight}px`
  const svg = document.createElementNS(NS, 'svg'), novo = () => svg.appendChild(document.createElementNS(NS, 'path'))
  v.linha = novo()
  if (v.bolas) v.pontos = novo()
  camada.append(svg); app.append(camada)
  const zero = camada.getBoundingClientRect()
  v.pts = v.pts.map(([x, y]) => [x - zero.left, y - zero.top])
  // o cartão de espera ainda está subindo: conta com o lugar final dele
  const b = vaga.getBoundingClientRect(), { transform } = getComputedStyle(vaga), sobe = transform === 'none' ? 0 : new DOMMatrix(transform).m42
  const xs = v.pts.map(p => p[0]), ys = v.pts.map(p => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys)
  const ex = (b.width - 64) / (Math.max(...xs) - x0 || 1), ey = (b.height - 110) / (Math.max(...ys) - y0 || 1)
  const alvo = v.pts.map(([x, y]) => [b.left - zero.left + 32 + (x - x0) * ex, b.top - sobe - zero.top + 55 + (y - y0) * ey])
  voo = Object.assign(v, { camada, svg })
  // série em bolinhas: elas crescem com o desenho e um traço leve as une
  andar(v, alvo, { linha: { strokeWidth: ['3px', '3px'], opacity: v.bolas ? [0, .4] : [1, 1] }, pontos: { strokeWidth: [`${v.bolas * 2}px`, `${v.bolas * 3.2}px`] } }, { duration: IDA, delay: 70 })
    .finished.then(() => { if (voo === v && !v.pousando) v.pulso = svg.animate({ opacity: [1, .45] }, { duration: 900, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' }) }, () => {})
  // a página de espera saiu sem pouso (erro ou outra página): a linha vai junto
  v.vigia = setInterval(() => { if (!v.pousando && !vaga.isConnected) pararVoo() }, 150)
}

export function pararVoo() {
  if (!voo) return
  clearInterval(voo.vigia)
  voo.camada.remove()
  voo = null
}

const vertices = p => [...p.getAttribute('d').matchAll(/[ML]\s*(-?[\d.]+)[ ,](-?[\d.]+)/g)].map(m => [+m[1], +m[2]])
const visivel = p => p.getAttribute('fill') === 'none' && p.hasAttribute('stroke') && p.getAttribute('stroke') !== 'transparent' && !p.closest('defs, .ms-jan')
// Linhas do gráfico; realizado e projeção do mesmo grupo contam como uma só
function linhas(svg) {
  const grupos = new Map()
  svg.querySelectorAll('path').forEach(p => {
    if (!visivel(p)) return
    const g = p.closest('g[data-serie]') || p
    grupos.set(g, [...(grupos.get(g) || []), p])
  })
  return [...grupos.values()].map(ps => ({ p: ps[0], pts: ps.flatMap((p, i) => vertices(p).slice(i ? 1 : 0)) }))
}
// A curva do bloco e a do gráfico são a mesma, a menos da escala vertical?
function conferir(v, { pts }, datas) {
  const lugar = new Map(pts.slice(-datas.length).map((q, i, a) => [datas[datas.length - a.length + i], q]))
  const pares = v.datas.map((d, i) => [v.pts[i][1], lugar.get(d)]).filter(([, q]) => q)
  if (pares.length < Math.max(8, v.datas.length * .3)) return null
  const n = pares.length, mx = pares.reduce((s, [a]) => s + a, 0) / n, my = pares.reduce((s, [, q]) => s + q[1], 0) / n
  let xx = 0, xy = 0
  for (const [a, q] of pares) { xx += (a - mx) ** 2; xy += (a - mx) * (q[1] - my) }
  const k = xy / (xx || 1), erro = Math.max(...pares.map(([a, q]) => Math.abs(my + k * (a - mx) - q[1])))
  return k > 0 && erro < 2 ? { lugar, erro } : null
}

// Na chegada da página. Devolve algo com cara de animação (finish, finished), ou nada
export function pousar(svg) {
  const v = voo
  if (!v) return null
  v.pousando = true
  const achar = () => {
    if (svg?.closest('.card')?.dataset.cardId !== v.rota.card) return null
    const datas = v.rota.datas(window.__dashboardData || {})
    return linhas(svg).map(l => ({ ...l, ...conferir(v, l, datas) })).filter(l => l.lugar).sort((a, b) => a.erro - b.erro)[0]
  }
  let real
  try { real = achar() } catch (erro) { console.error(erro) }
  v.pulso?.pause()
  const nitidez = +getComputedStyle(v.svg).opacity
  v.pulso?.cancel()
  if (!real) {
    v.svg.animate({ opacity: [nitidez, 0] }, { duration: 220, fill: 'forwards' }).finished.finally(() => { if (voo === v) pararVoo() })
    return null
  }
  v.svg.animate({ opacity: [nitidez, 1] }, { duration: 200 })
  const m = svg.getScreenCTM(), zero = v.camada.getBoundingClientRect()
  const naTela = ([x, y]) => [m.a * x + m.e - zero.left, m.d * y + m.f - zero.top]
  // data fora da janela do gráfico: encolhe até o primeiro ponto que existe lá
  const alvo = v.datas.map(d => real.lugar.get(d)).map((q, i, a) => naTela(q || a.slice(i).find(Boolean) || a.findLast(Boolean)))
  const estilo = getComputedStyle(real.p), grossura = parseFloat(estilo.strokeWidth) * (real.p.getAttribute('vector-effect') ? 1 : Math.sqrt(m.a * m.d))
  for (const p of [v.linha, v.pontos]) if (p) p.style.stroke = estilo.stroke
  const pouso = andar(v, alvo, { linha: { strokeWidth: ['3px', `${grossura}px`], opacity: v.bolas ? [.4, 1] : [1, 1] }, pontos: { strokeWidth: [`${v.bolas * 3.2}px`, '0px'] } }, { duration: POUSO, delay: ESPERA })
  const finished = pouso.finished
    // fica no lugar até a linha de verdade terminar de se desenhar por baixo
    .then(() => Promise.race([
      Promise.allSettled(svg.getAnimations({ subtree: true }).filter(a => a.effect.getComputedTiming().endTime !== Infinity).map(a => a.finished)),
      new Promise(ok => setTimeout(ok, 1900)),
    ])).then(() => v.svg.animate({ opacity: [1, 0] }, { duration: 180, fill: 'forwards' }).finished).then(() => { if (voo === v) pararVoo() }, () => {})
  return { finished, finish: () => { pouso.finish(); v.pontos?.getAnimations().forEach(a => a.finish()) }, cancel: pararVoo }
}
