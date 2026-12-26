import { deDoy, escreverData, isoDe } from './notas.js'
import { tabelaDasNotas } from './notas-grafico.jsx'

// "Ver números": o que o gráfico mostra, em tabela, pronto para colar no Excel.
//
// Os valores vêm dos dados do gráfico, sem arredondar; a tela mostra com as casas de
// costume e a cópia leva o número inteiro. Quase todos os gráficos já entregam os
// dados às anotações (escalaContinua e escalaAnual, em notas-grafico.jsx). Os outros
// deixam a sua em `cursor.tabela`, no mesmo formato:
//   { cabeca: 'Data', colunas: [{ nome, un, casas }], linhas: [{ rotulo, copia, valores }] }

const NA_TELA = 600 // linhas; a cópia leva todas

const doCursor = new Map() // id do svg → função
export const registrarTabela = (cursor, fn) => {
  for (const id of doCursor.keys()) if (id !== cursor.id && !document.querySelector(`svg[data-graf="${id}"]`)) doCursor.delete(id) // gráficos que já saíram
  doCursor.set(cursor.id, fn)
}

const fontes = card => [...card.querySelectorAll('svg[data-graf]')].map(s => tabelaDasNotas(s) || doCursor.get(s.dataset.graf)).filter(Boolean)
export const temTabela = card => fontes(card).length > 0

// ── Dos dados do gráfico à tabela ────────────────────────────────────────────
const colunaDe = (e, s) => {
  const a = e.eixos[s.eixo || 0], mult = a.mult || 1
  return { nome: s.nome, un: a.un, mult, casas: Math.max(0, (a.casas ?? 2) - Math.round(Math.log10(mult))) }
}
const dataInteira = d => { const [a, m, x] = d.split('-'); return `${x}/${m}/${a}` }

// Contínuo: uma linha por data, da mais nova para a mais antiga
export function tabelaContinua(e, linhas, porTexto) {
  return {
    cabeca: 'Data', colunas: e.series.map(s => colunaDe(e, s)),
    linhas: linhas.filter(r => e.series.some(s => r[s.id] != null)).map(r => {
      const iso = isoDe(r), nome = e.dataTxt(iso)
      return { rotulo: e.comDia ? dataInteira(iso) : nome, copia: porTexto ? nome : dataInteira(iso), valores: e.series.map(s => r[s.id]) }
    }).reverse(),
  }
}
// Sazonal: com um dado por mês (ou bimestre, trimestre), os anos ficam em colunas.
// Com dados diários os dias não coincidem entre os anos: vira uma lista de datas
export function tabelaAnual(e, porAno, extras = []) {
  const anos = [...e.series].reverse(), base = colunaDe(e, e.series[0] || {})
  const pontos = anos.flatMap(s => (porAno[s.id] || []).map(p => ({ ...p, ano: s.id }))), diario = !e.grade && (pontos.some(p => p.dia) || new Set(pontos.map(p => p.doy)).size > 12)
  if (diario) {
    const iso = p => (p.dia ? isoDe({ year: p.ano, month: p.mes, day: p.dia }) : `${p.ano}-${deDoy(p.doy)}`)
    return {
      cabeca: 'Data', colunas: [{ ...base, nome: 'Valor' }],
      linhas: pontos.map(p => ({ d: iso(p), v: p.value })).sort((a, b) => (a.d < b.d ? 1 : a.d > b.d ? -1 : 0)).map(({ d, v }) => ({ rotulo: dataInteira(d), copia: dataInteira(d), valores: [v] })),
    }
  }
  const quando = e.grade || [...new Set(pontos.map(p => p.doy))].sort((a, b) => a - b).map(doy => ({ doy, nome: escreverData(deDoy(doy), false) }))
  const em = (lista, doy) => lista?.find(p => p.doy === doy)?.value
  const colunas = [...extras.map(x => ({ nome: x.nome, pontos: x.pontos, depois: x.depois })), ...anos.map(s => ({ nome: e.nomeAno?.(s.id) || s.nome, pontos: porAno[s.id], id: s.id }))]
  // a revisão anterior vem logo depois do ano dela
  const ordem = colunas.filter(c => c.id).flatMap(c => [c, ...colunas.filter(x => x.depois === c.id)])
  return {
    cabeca: 'Período', colunas: ordem.map(c => ({ ...base, nome: c.nome })),
    linhas: quando.map(g => ({ rotulo: g.nome, copia: g.nome, valores: ordem.map(c => em(c.pontos, g.doy)) })).filter(l => l.valores.some(v => v != null)),
  }
}

// ── Janela ───────────────────────────────────────────────────────────────────
const novo = (tag, classe, texto) => {
  const el = document.createElement(tag)
  if (classe) el.className = classe
  if (texto != null) el.textContent = texto
  return el
}
const vazio = v => v == null || !Number.isFinite(+v)
const naTela = (v, c) => (vazio(v) ? '–' : (v * (c.mult || 1)).toLocaleString('pt-BR', { minimumFractionDigits: c.casas, maximumFractionDigits: c.casas }))
// número inteiro com vírgula, como o Excel em português espera
const naCopia = (v, c) => (vazio(v) ? '' : String(+(v * (c.mult || 1)).toPrecision(12)).replace('.', ','))
const comUnidade = (c, unica) => (c.un && !unica ? `${c.nome} (${c.un})` : c.nome)
const paraExcel = t => [[t.cabeca, ...t.colunas.map(c => comUnidade(c))], ...t.linhas.map(l => [l.copia, ...l.valores.map((v, i) => naCopia(v, t.colunas[i]))])]
  .map(l => l.map(x => String(x).replace(/[\t\r\n]+/g, ' ')).join('\t')).join('\r\n')

function montar(t) {
  const caixa = novo('div', 'ms-tabela-rola'), tab = novo('table'), topo = tab.createTHead().insertRow(), corpo = tab.createTBody()
  caixa.tabIndex = 0
  const unica = new Set(t.colunas.map(c => c.un)).size === 1
  ;[t.cabeca, ...t.colunas.map(c => comUnidade(c, unica))].forEach(n => { const th = novo('th', '', n); th.scope = 'col'; topo.append(th) })
  t.linhas.slice(0, NA_TELA).forEach(l => {
    const tr = corpo.insertRow(), th = novo('th', '', l.rotulo)
    th.scope = 'row'
    tr.append(th)
    l.valores.forEach((v, i) => tr.append(novo('td', '', naTela(v, t.colunas[i]))))
  })
  caixa.append(tab)
  return caixa
}

export function abrirNumeros(card) {
  const tabelas = fontes(card).map(f => f()).filter(t => t?.linhas.length)
  if (!tabelas.length) return
  const app = document.querySelector('.ms-app'), d = novo('dialog', 'ms-tabela')
  const nome = [...(card.querySelector('.card-title')?.childNodes || [])].filter(n => n.nodeType === 3).map(n => n.data).join('').trim() || card.querySelector('.card-title')?.textContent.trim() || 'Gráfico'
  d.setAttribute('aria-label', `Números: ${nome}`)
  const topo = novo('header'), titulo = novo('div'), copiar = novo('button', 'ms-tabela-copiar', 'Copiar'), sair = novo('button', 'ms-fechar', '')
  const n = tabelas.reduce((a, t) => a + t.linhas.length, 0), uns = [...new Set(tabelas.flatMap(t => t.colunas.map(c => c.un)))]
  const cont = n > NA_TELA ? `${n.toLocaleString('pt-BR')} linhas; aqui aparecem as ${NA_TELA} mais recentes e a cópia leva todas` : `${n} ${n === 1 ? 'linha' : 'linhas'}`
  titulo.append(novo('h2', '', nome), novo('p', '', [uns.length === 1 && uns[0], cont].filter(Boolean).join(' · ')))
  copiar.type = sair.type = 'button'
  sair.setAttribute('aria-label', 'Fechar')
  sair.innerHTML = '<svg class="ms-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>'
  topo.append(titulo, copiar, sair)
  d.append(topo, ...tabelas.map(montar))
  copiar.onclick = async () => {
    try { await navigator.clipboard.writeText(tabelas.map(paraExcel).join('\r\n\r\n')); copiar.textContent = 'Copiado' } catch { copiar.textContent = 'Não deu para copiar' }
    copiar.setAttribute('data-feito', '')
    setTimeout(() => { copiar.textContent = 'Copiar'; copiar.removeAttribute('data-feito') }, 1800)
  }
  const fechar = () => { if (!d.isConnected) return; d.close(); d.remove(); card.querySelector('.ms-acoes [data-acao=copiar]')?.focus({ preventScroll: true }) }
  sair.onclick = fechar
  d.onclick = e => { if (e.target === d) fechar() }
  d.onkeydown = e => e.stopPropagation() // com o gráfico em tela cheia, o Esc fecha só a tabela
  d.onclose = fechar
  document.querySelectorAll('dialog.ms-tabela').forEach(x => x.remove())
  app.append(d)
  d.showModal()
  copiar.focus({ preventScroll: true })
}
