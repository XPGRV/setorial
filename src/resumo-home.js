// Resumo da página inicial: recorta de cada dataset só o que a Home mostra.
// Roda no servidor (api/resumo-home.js), para o navegador não baixar as bases.
const p2 = n => String(n).padStart(2, '0')
const util = (y, m, d) => ![0, 6].includes(new Date(Date.UTC(y, m - 1, d)).getUTCDay())
const ok = v => typeof v === 'number' && Number.isFinite(v)
const arred = v => +v.toFixed(4)

// Fins de semana repetem a sexta nas planilhas e não contam como pregão.
const diaria = (linhas, campo, dias) => (linhas || [])
  .filter(r => ok(r[campo]) && util(r.year, r.month, r.day))
  .map(r => [`${r.year}-${p2(r.month)}-${p2(r.day)}`, arred(r[campo])])
  .slice(-dias)

const semanal = (linhas, campo, n) => (linhas || [])
  .filter(r => ok(r[campo]))
  .map(r => [`${r.year}-${p2(r.month)}-${p2(r.day)}`, arred(r[campo])])
  .slice(-n)

// Série semanal que a planilha repete em todos os dias: fica só a sexta-feira.
const sextas = (linhas, campo, n) => semanal((linhas || [])
  .filter(r => new Date(Date.UTC(r.year, r.month - 1, r.day)).getUTCDay() === 5), campo, n)

const mensal = (linhas, campo, desde, fator = 1) => (linhas || [])
  .filter(r => ok(r[campo]) && r.year >= desde)
  .map(r => [`${r.year}-${p2(r.month)}`, arred(r[campo] * fator)])

function mediasMensais(linhas, campo, desde) {
  const soma = {}
  for (const r of linhas || []) {
    if (!ok(r[campo]) || r.year < desde || !util(r.year, r.month, r.day)) continue
    const c = ((soma[r.year] ??= Array.from({ length: 12 }, () => [0, 0]))[r.month - 1])
    c[0] += r[campo]; c[1]++
  }
  return Object.fromEntries(Object.entries(soma)
    .map(([y, ms]) => [y, ms.map(([s, n]) => (n ? arred(s / n) : null))]))
}

const DEZ_ANOS = linhas => ((linhas || []).at(-1)?.year || new Date().getFullYear()) - 9
const PREGOES = 280 // pouco mais de um ano: cobre a variação em 12 meses

// Exportações de EIE: soma dos produtos de todo o Brasil, em US$ milhões
const somaBrasil = linhas => (linhas || []).map(r => {
  const vs = Object.entries(r).filter(([k, v]) => k.startsWith('br_') && ok(v)).map(([, v]) => v)
  return { year: r.year, month: r.month, total: vs.length ? vs.reduce((a, b) => a + b, 0) / 1000 : null }
})
const RECENTE = 37 // três anos: a linha da prévia e a variação em 12 meses
const recente = (linhas, campo, fator) => mensal(linhas, campo, 0, fator).slice(-RECENTE)

const RESUMOS = {
  beef_br: d => ({
    boi: { nome: 'Boi gordo', un: 'R$/@', dec: 2, freq: 'd', pontos: diaria(d.boi_gordo_daily, 'value', PREGOES),
      meses: mediasMensais(d.boi_gordo_daily, 'value', DEZ_ANOS(d.boi_gordo_daily)) },
    carne: { nome: 'Carne bovina, mercado interno', un: 'R$/kg', dec: 2, freq: 'd', pontos: diaria(d.carne_mi_daily, 'value', PREGOES),
      meses: mediasMensais(d.carne_mi_daily, 'value', DEZ_ANOS(d.carne_mi_daily)) },
    exportacao: { nome: 'Exportação de carne bovina', un: 'mil t', dec: 1, freq: 'm', pontos: mensal(d.secex, 'vol_bovina_br', DEZ_ANOS(d.secex)) },
    abates: { nome: 'Abates totais', un: 'mil cabeças', dec: 0, freq: 'm', pontos: mensal(d.abates, 'total', DEZ_ANOS(d.abates), 1 / 1000) },
  }),
  poultry_br: d => ({
    frango: { nome: 'Frango', un: 'R$/kg', dec: 2, freq: 'd', pontos: diaria(d.frango_mi_daily, 'value', PREGOES) },
    porco: { nome: 'Porco', un: 'R$/kg', dec: 2, freq: 'd', pontos: diaria(d.porco_mi_daily, 'value', PREGOES) },
    abates_frango: { nome: 'Abates de frango', un: 'mi cabeças', dec: 1, freq: 'm', pontos: recente(d.frango, 'abates_sidra', 1e-6) },
    ipca: { nome: 'IPCA processados', un: 'base 100', dec: 1, freq: 'm', pontos: recente(d.processados, 'ipca_base100') },
  }),
  agro: d => ({
    soja: { nome: 'Soja Paranaguá', un: 'R$/sc', dec: 2, freq: 'd', pontos: diaria(d.agro_soy_daily, 'paranagua_brl_sc', PREGOES) },
    milho: { nome: 'Milho Campinas', un: 'R$/sc', dec: 2, freq: 'd', pontos: diaria(d.agro_corn_daily, 'campinas_brl_sc', PREGOES) },
    algodao: { nome: 'Algodão CBOT', un: 'US¢/lb', dec: 2, freq: 'd', pontos: diaria(d.agro_cotton_daily, 'cbot_usd', PREGOES) },
  }),
  transportes: d => ({
    frete: { nome: 'Frete Sorriso–Santos', un: 'R$/t', dec: 2, freq: 's', pontos: semanal(d.transport_freights, 'sorriso_santos', 60) },
    graos_soja: { nome: 'Exportação de soja', un: 'mil t', dec: 0, freq: 'm', pontos: recente(d.transport_grains, 'soy_volume_kt') },
    graos_milho: { nome: 'Exportação de milho', un: 'mil t', dec: 0, freq: 'm', pontos: recente(d.transport_grains, 'corn_volume_kt') },
  }),
  rental: d => ({
    ...Object.fromEntries([['localiza', 'Localiza'], ['movida', 'Movida'], ['vamos', 'Vamos']]
      .map(([k, nome]) => [k, { nome, un: 'R$', dec: 2, freq: 'd', pontos: diaria(d.rental_peers, k, PREGOES) }])),
    novo: { nome: 'Carro novo', un: 'base 100', dec: 1, freq: 'm', pontos: recente(d.rental_car_prices, 'new_price_index') },
    usado: { nome: 'Carro usado', un: 'base 100', dec: 1, freq: 'm', pontos: recente(d.rental_car_prices, 'used_price_index') },
  }),
  software: d => ({
    totvs: { nome: 'TOTVS', un: 'R$', dec: 2, freq: 'd', pontos: diaria(d.software_peers, 'totvs', PREGOES) },
  }),
  weg: d => ({
    weg: { nome: 'WEG', un: 'US$', dec: 2, freq: 'd', pontos: diaria(d.weg_peers, 'weg', PREGOES) },
    trafo: { nome: 'Transformadores, PPI EUA', un: 'índice', dec: 1, freq: 'm', pontos: mensal(d.weg_transformadores, 'value', 0).slice(-24) },
    eie: { nome: 'Exportações EIE, Brasil', un: 'US$ mi', dec: 1, freq: 'm', pontos: recente(somaBrasil(d.weg_eie_exports), 'total') },
  }),
  tupy: d => ({
    van: { nome: 'Frete bruto van EUA', un: 'US$/milha', dec: 2, freq: 's', pontos: sextas(d.tupy_freight_weekly, 'van_spot', 60) },
    pedidos: { nome: 'Net orders, Classe 8', un: 'caminhões', dec: 0, freq: 'm', pontos: recente(d.tupy_act, 'net_orders') },
  }),
  // só na prévia do menu; a página inicial não usa
  beef_us: d => ({
    edgebeef: { nome: 'EdgeBeef', un: 'US$/cwt', dec: 1, freq: 'd', pontos: diaria(d.edgebeef_daily, 'value', PREGOES) },
  }),
  poultry_us: d => ({
    proxy: { nome: 'Frango EUA, Proxy XPG', un: 'US$/kg', dec: 2, freq: 'd', pontos: diaria(d.frango_us_daily, 'proxy', PREGOES) },
    producao: { nome: 'Produção de frango', un: 'mil t', dec: 0, freq: 'm', pontos: recente(d.frango_us_monthly, 'producao') },
  }),
  macro: d => {
    const s = d.selic_snapshots
    const foto = s?.snapshots?.at(-1)
    const linhas = (s?.bySnapshot?.[foto] || []).filter(r => ok(r.value))
    const real = linhas.filter(r => !r.isForecast).at(-1)
    if (!real) return {}
    return { selic: { foto, pontos: linhas
      .filter(r => r.year >= real.year - 1 && r.year <= real.year + 1)
      .map(r => ({ ano: r.year, mes: r.month, v: arred(r.value), proj: !!r.isForecast })) } }
  },
}

export const DATASETS_RESUMO = Object.keys(RESUMOS)
export const DATASETS_HOME = DATASETS_RESUMO.filter(ds => ds !== 'beef_us' && ds !== 'poultry_us')

export function montarResumo(dataset, dados) {
  const series = RESUMOS[dataset]?.(dados || {}) || {}
  // Série sem pontos não vai: a Home mostra "sem dados" no bloco, não um zero.
  return Object.fromEntries(Object.entries(series).filter(([, s]) => s.pontos?.length))
}
