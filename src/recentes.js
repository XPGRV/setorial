// Séries semanais, mensais e trimestrais do site: o último dado de cada uma, quanto
// mudou e se é uma máxima ou mínima. Usado em "desde a sua última visita" (o resumo
// vem do servidor, api/resumo-home.js) e no trecho novo que se desenha nos gráficos.
// As diárias do Bloomberg ficam de fora: mudam todo dia.
const p2 = n => String(n).padStart(2, '0')
const ok = v => typeof v === 'number' && Number.isFinite(v)
const campo = c => r => r[c]
const somaBR = r => { let t = 0, tem = false; for (const k in r) if (k.startsWith('br_') && ok(r[k])) { t += r[k]; tem = true } return tem ? t : null }

// [cartão, aba, nome, de onde vem, valor, unidade, casas, opções]
//   ano: compara com o mesmo mês do ano anterior (séries com sazonalidade)
//   pp: a variação é em pontos percentuais; fator: escala do valor mostrado
const SERIES = {
  beef_br: [
    ['card-carne-me', 'precos', 'Carne bovina, exportação', 'beef', campo('beef_me_brl_kg'), 'R$/kg', 2],
    ['card-abates', 'abates', 'Abates de bovinos, SIDRA', 'abates', campo('total'), 'mil cabeças', 0, { fator: 1e-3, ano: true }],
    ['card-femeas', 'abates', 'Fêmeas no abate, Brasil', 'beef', campo('pct_femeas'), '%', 0, { pp: true, ano: true }],
  ],
  beef_us: [
    ['us-ciclo', null, 'Fêmeas no abate, EUA', 'beef_us', campo('pct_femeas'), '%', 1, { pp: true, ano: true }],
  ],
  poultry_br: [
    ['card-frango-me', 'precos', 'Frango, exportação', 'frango', campo('frango_me_brl_kg'), 'R$/kg', 2],
    ['card-abates-frango', 'abates', 'Abates de frango, SIDRA', 'frango', campo('abates_sidra'), 'mi cabeças', 0, { fator: 1e-6, ano: true }],
    ['card-chick-placed', 'abates', 'Pintos alojados, APINCO', 'frango', campo('chick_placed'), 'mil cabeças', 0, { ano: true }],
    ['card-ipca-processados', 'ipca', 'IPCA de processados', 'processados', campo('ipca_base100'), 'base 100', 1],
    ['card-growth-px', 'ipca', 'Processados, preço, Nielsen', 'processados', campo('growth_px_ind'), '%', 1, { pp: true }],
    ['card-growth-vol', 'ipca', 'Processados, volume, Nielsen', 'processados', campo('growth_vol_ind'), '%', 1, { pp: true }],
  ],
  poultry_us: [
    ['us-national-composite', 'precos', 'Frango EUA, National Composite', 'frango_us_monthly', campo('national_composite'), 'US¢/lb', 2],
    ['us-usda-price', 'precos', 'Frango EUA, preço USDA', 'frango_us_monthly', campo('usda_wholesale_price'), 'índice', 1],
    ['us-usda-feed', 'precos', 'Frango EUA, custo de ração USDA', 'frango_us_monthly', campo('usda_feed_cost'), 'índice', 1],
    ['us-plantel-matrizes', 'producao', 'Plantel de matrizes, EUA', 'frango_us_monthly', campo('plantel_matrizes'), 'mil cabeças', 0],
    ['us-produtividade-matrizes', 'producao', 'Produtividade das matrizes, EUA', 'frango_us_monthly', campo('produtividade_matrizes'), 'ovos/100 matrizes', 0, { ano: true }],
  ],
  weg: [
    ['card-weg-transformadores', 'transformadores', 'Preço de transformadores, PPI EUA', 'weg_transformadores', campo('value'), 'índice', 2],
    ['card-weg-transformadores-exportacoes', 'transformadores', 'Exportação de transformadores', 'weg_transformadores_exports', somaBR, 'US$ mi', 1, { fator: 1e-3, ano: true }],
    ['card-weg-eie-exportacoes', 'eie', 'Exportação de EIE', 'weg_eie_exports', somaBR, 'US$ mi', 1, { fator: 1e-3, ano: true }],
  ],
  rental: [
    ['card-rental-car-prices', 'precos', 'Preço de carro novo, IPCA', 'rental_car_prices', campo('new_price_index'), 'índice', 1],
    ['card-rental-car-prices', 'precos', 'Preço de carro usado, IPCA', 'rental_car_prices', campo('used_price_index'), 'índice', 1],
  ],
  transportes: [
    ['card-transport-freights', 'fretes', 'Frete Sorriso–Santos', 'transport_freights', campo('sorriso_santos'), 'R$/t', 0],
    ['card-transport-freights', 'fretes', 'Frete Rondonópolis–Santos', 'transport_freights', campo('rondonopolis_santos'), 'R$/t', 0],
    ['card-transport-soy-volume', 'graos', 'Exportação de soja', 'transport_grains', campo('soy_volume_kt'), 'mil t', 0, { ano: true }],
    ['card-transport-corn-volume', 'graos', 'Exportação de milho', 'transport_grains', campo('corn_volume_kt'), 'mil t', 0, { ano: true }],
  ],
  tupy: [
    ['card-tupy-net-orders', 'eua', 'Pedidos de caminhões, EUA', 'tupy_act', campo('net_orders'), 'unidades', 0, { ano: true }],
    ['card-tupy-builds', 'eua', 'Produção de caminhões, EUA', 'tupy_act', campo('builds'), 'unidades', 0, { ano: true }],
    ['card-tupy-backlog', 'eua', 'Carteira ÷ produção, EUA', 'tupy_act', campo('backlog_builds'), 'x', 1],
    ['card-tupy-inventory', 'eua', 'Estoque de caminhões, EUA', 'tupy_act', campo('inventory'), 'unidades', 0],
  ],
}
// Projeções por edição: a mesma pergunta feita na edição nova e na anterior
const EDICOES = {
  macro: [['card-macro-cdi', null, 'CDI projetado', 'selic_snapshots', '% a.a.', 2, { pp: true }]],
  beef_us: [['us-production', null, 'Carne bovina EUA, projeção USDA', 'production', 'mi lb', 0]],
  poultry_us: [['us-broiler-production', 'producao', 'Frango EUA, projeção USDA', 'broiler_production', 'mi lb', 0]],
}
export const DATASETS_RECENTES = [...new Set([...Object.keys(SERIES), ...Object.keys(EDICOES)])]

const pontosDe = (linhas, ler, fator = 1) => (linhas || [])
  .map(r => [r.day ? `${r.year}-${p2(r.month)}-${p2(r.day)}` : `${r.year}-${p2(r.month)}`, ler(r)])
  .filter(p => ok(p[1])).map(p => [p[0], p[1] * fator])
  .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))

const MESES = { jan: 1, fev: 2, feb: 2, mar: 3, abr: 4, apr: 4, mai: 5, may: 5, jun: 6, jul: 7, ago: 8, aug: 8, set: 9, sep: 9, out: 10, oct: 10, nov: 11, dez: 12, dec: 12 }
const dataEdicao = e => { const [m, a] = String(e).toLowerCase().split('-'); return MESES[m] && a ? `20${a.slice(-2)}-${p2(MESES[m])}` : null }

const dataCurta = r => `${['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'][r.month - 1]}/${String(r.year).slice(2)}`

const desvio = xs => { const m = xs.reduce((a, b) => a + b, 0) / xs.length; return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length) }

function resumir(P, o) {
  const passo = o.ano ? 12 : 1, i = P.length - 1
  const base = j => (o.ano ? P.find(p => p[0] === `${+P[j][0].slice(0, 4) - 1}${P[j][0].slice(4)}`) : P[j - 1])
  const mudou = j => { const b = base(j); return b && (o.pp ? P[j][1] - b[1] : b[1] ? (P[j][1] / b[1] - 1) * 100 : null) }
  const d = mudou(i), antes = []
  for (let j = i - 1; j >= Math.max(passo, i - 60); j--) { const m = mudou(j); if (ok(m)) antes.push(m) }
  const usual = antes.length > 11 ? desvio(antes) : 0
  // há quanto tempo o valor não era tão alto, ou tão baixo
  const v = P[i][1], semanal = P[i][0].length > 7, minimo = semanal ? 26 : 12
  const desde = fora => { let j = i - 1; while (j >= 0 && !fora(P[j][1])) j--; return i - j > minimo ? { n: i - j, data: j >= 0 ? P[j][0] : null } : null }
  const alta = desde(x => x >= v), baixa = desde(x => x <= v), marca = !baixa || (alta && alta.n >= baixa.n) ? alta : baixa
  return {
    data: P[i][0], v, d: ok(d) ? d : null, ref: base(i)?.[0] || null, usual,
    forca: ok(d) && usual ? Math.min(6, Math.abs(d) / usual) : 0,
    marca: marca && { alta: marca === alta, desde: marca.data },
  }
}

const SEM = {}
export function montarRecentes(ds, dados) {
  const itens = []
  for (const [card, tab, nome, chave, ler, un, dec, o = SEM] of SERIES[ds] || []) {
    const P = pontosDe(dados?.[chave], ler, o.fator)
    if (P.length > 24) itens.push({ id: `${card}|${nome}`, ds, tab, card, nome, un, dec, pp: !!o.pp, ...resumir(P, o) })
  }
  for (const [card, tab, nome, chave, un, dec, o = SEM] of EDICOES[ds] || []) {
    const { snapshots: E, bySnapshot } = dados?.[chave] || {}
    if (!(E?.length > 1)) continue
    const nova = bySnapshot[E.at(-1)], velha = bySnapshot[E.at(-2)], z = nova?.filter(r => ok(r.value)).at(-1)
    if (!z) continue
    if (o.pp) { // o mês mais distante que as duas edições projetam
      const em = r => velha?.find(x => x.year === r.year && x.month === r.month && ok(x.value)), n = nova.filter(r => ok(r.value) && em(r)).at(-1)
      if (n) { const d = n.value - em(n).value; itens.push({ id: `${card}|${nome}`, ds, tab, card, nome: `${nome} para ${dataCurta(n)}`, un, dec, pp: true, edicao: true, data: dataEdicao(E.at(-1)), ref: dataEdicao(E.at(-2)), v: n.value, d, forca: Math.min(6, Math.abs(d) / .15), marca: null }) }
      continue
    }
    // o ano mais distante que as duas edições projetam
    const total = (rs, ano) => { const a = (rs || []).filter(r => r.year === ano && ok(r.value)); return a.length === 4 ? a.reduce((t, r) => t + r.value, 0) : null }
    const ano = [z.year, z.year - 1].find(a => ok(total(nova, a)) && ok(total(velha, a)))
    if (!ano) continue
    const v = total(nova, ano), b = total(velha, ano), d = (v / b - 1) * 100
    itens.push({ id: `${card}|${nome}`, ds, tab, card, nome: `${nome} para ${ano}`, un, dec, pp: false, edicao: true,
      data: dataEdicao(E.at(-1)), ref: dataEdicao(E.at(-2)), v, d, usual: 0, forca: Math.min(6, Math.abs(d) / .5), marca: null })
  }
  return itens.filter(i => i.data).map(({ usual, ...i }) => ({ ...i, v: +i.v.toFixed(4), d: i.d == null ? null : +i.d.toFixed(3), forca: +i.forca.toFixed(2) }))
}

// Datas das séries de um cartão, para saber quantos pontos são novos nele
export function datasDoCartao(card, dados) {
  for (const ds in SERIES) for (const [c, , , chave, ler] of SERIES[ds]) if (c === card) return pontosDe(dados?.[chave], ler).map(p => p[0])
  return null
}
