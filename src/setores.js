import { LOGOS } from './logos.js'

// Mapa único de setores e abas: alimenta menu, barra do celular, trilha e rotas.
// Item com `ds` abre uma aba; item com `itens` é um grupo recolhível. `ic`: ícone (icones-abas.jsx).
export const SETORES = [
  { id: 'proteinas', nome: 'Proteínas', itens: [
    { ds: 'beef_us', nome: 'Beef US', ic: 'boi' },
    { nome: 'Beef BR', ic: 'boi', itens: [
      { ds: 'beef_br', tab: 'precos', nome: 'Preços & Spreads', ic: 'preco' },
      { ds: 'beef_br', tab: 'abates', nome: 'Produção', ic: 'producao' },
    ] },
    { nome: 'Poultry BR', ic: 'frango', itens: [
      { ds: 'poultry_br', tab: 'precos', nome: 'Preços & Spreads', ic: 'preco' },
      { ds: 'poultry_br', tab: 'abates', nome: 'Produção', ic: 'producao' },
      { ds: 'poultry_br', tab: 'ipca', nome: 'Processados', ic: 'processados' },
    ] },
    { nome: 'Poultry US', ic: 'frango', itens: [
      { ds: 'poultry_us', tab: 'precos', nome: 'Preços & Spreads', ic: 'preco' },
      { ds: 'poultry_us', tab: 'producao', nome: 'Produção', ic: 'producao' },
    ] },
  ] },
  { id: 'rental', nome: 'Rental', itens: [
    { nome: 'Carros', ic: 'carro', itens: [{ ds: 'rental', tab: 'precos', nome: 'Preços e Spreads', ic: 'preco' }] },
    { nome: 'Pesados', ic: 'caminhao', emBreve: true },
    { ds: 'rental', tab: 'peers', nome: 'Peers', ic: 'peers' },
  ] },
  { id: 'capitalgoods', nome: 'Capital Goods', itens: [
    { nome: 'WEG', ic: 'weg', itens: [
      { ds: 'weg', tab: 'transformadores', nome: 'Transformadores', ic: 'raio' },
      { ds: 'weg', tab: 'eie', nome: 'EIE', ic: 'motor' },
      { ds: 'weg', tab: 'peers', nome: 'Peers', ic: 'peers' },
    ] },
    { ds: 'embraer', nome: 'Embraer', ic: 'embraer', emBreve: true },
    { ds: 'marcopolo', nome: 'Marcopolo', ic: 'marcopolo', emBreve: true },
    { nome: 'Tupy', ic: 'tupy', itens: [{ ds: 'tupy', tab: 'eua', nome: 'EUA' }] },
  ] },
  { id: 'transportes', nome: 'Transportes', itens: [
    { ds: 'transportes', tab: 'fretes', nome: 'Fretes', ic: 'caminhao' },
    { ds: 'transportes', tab: 'graos', nome: 'Grãos', ic: 'graos' },
  ] },
  { id: 'agro', nome: 'Agro', itens: [
    { ds: 'agro', tab: 'soja', nome: 'Soja', ic: 'soja' },
    { ds: 'agro', tab: 'algodao', nome: 'Algodão', ic: 'algodao' },
    { ds: 'agro', tab: 'milho', nome: 'Milho', ic: 'milho' },
  ] },
  { id: 'software', nome: 'Software', itens: [{ ds: 'software', tab: 'peers', nome: 'Peers', ic: 'peers' }] },
  { id: 'macro', nome: 'Macro', itens: [{ ds: 'macro', nome: 'Macro' }] },
]

// Faixa do topo: `cor` de fundo (um degrau acima do --ancora do setor, em mosaico.css) e `tom` do ícone e do nome da aba. `aba`: ícone na aba do
// navegador. As empresas com página própria têm as delas em logos.js.
const MARCAS = {
  proteinas:    { cor: 'var(--proteinas-f)', tom: '#ffc9d1', aba: '#d6264a' },
  rental:       { cor: 'var(--rental-f)', tom: '#bdeff3', aba: '#0b818d' },
  capitalgoods: { cor: 'var(--capital-f)', tom: '#cfe1ff', aba: '#1769e0' },
  transportes:  { cor: 'var(--transportes-f)', tom: '#ffd9b0', aba: '#d96c0a' },
  agro:         { cor: 'var(--agro-f)', tom: '#bff0d3', aba: '#14804a' },
  software:     { cor: 'var(--software-f)', tom: '#f3ccff', aba: '#a530bd' },
  macro:        { cor: 'var(--macro-f)', tom: '#d8d4ff', aba: '#4a3fd8' },
}
export const marcaDe = (setor, dataset) => (LOGOS[dataset]?.cor ? { aba: LOGOS[dataset].cor, ...LOGOS[dataset] } : MARCAS[setor])

// Todas as abas em lista plana, com o setor e o grupo a que pertencem.
export const FOLHAS = SETORES.flatMap(s => s.itens.flatMap(i =>
  i.itens ? i.itens.map(f => ({ ...f, grupo: i.nome, setor: s.id }))
          : i.ds ? [{ ...i, setor: s.id }] : []))

export const setorDe = ds => FOLHAS.find(f => f.ds === ds)?.setor || 'proteinas'
export const nomeSetor = id => SETORES.find(s => s.id === id)?.nome || ''
export const DATASETS = [...new Set(FOLHAS.map(f => f.ds))]

// Aba realmente exibida: se `tab` não existe no dataset, vale a primeira dele.
export function folhaAtual(ds, tab) {
  const doDataset = FOLHAS.filter(f => f.ds === ds)
  return doDataset.find(f => f.tab === tab) || doDataset[0]
}

export function rotaDe({ ds, dataset = ds, tab }) {
  const q = new URLSearchParams({ dataset })
  if (tab) q.set('aba', tab)
  return `/${setorDe(dataset)}?${q}`
}

// A cor da página vem do setor (ver mosaico.css).
export function aplicarSetor(id) {
  document.documentElement.dataset.setor = id
}

// Gráfico a destacar depois que a página abrir. Sem cartão, limpa o pedido
// anterior, para uma busca antiga não rolar a próxima página.
const CHAVE_DESTINO = 'dashboard-search-destination'
export function guardarDestino(destino) {
  try {
    if (destino?.cardId) sessionStorage.setItem(CHAVE_DESTINO, JSON.stringify(destino))
    else sessionStorage.removeItem(CHAVE_DESTINO)
  } catch {}
}
export function retirarDestino(setor) {
  try {
    const d = JSON.parse(sessionStorage.getItem(CHAVE_DESTINO) || 'null')
    if (!d || setorDe(d.dataset) !== setor) return null
    sessionStorage.removeItem(CHAVE_DESTINO)
    return d
  } catch { return null }
}
