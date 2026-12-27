import React from 'react'

// Anotações nos gráficos: o que está guardado e o que está aberto na tela.
// O desenho, a barrinha do lápis e a edição ficam em notas-grafico.jsx.
//
// Uma anotação se prende à data e ao valor, nunca à posição na tela:
//   h      { valor, un, rotulo }         nível; só vale na unidade em que foi criado
//   v      { data, ano?, rotulo }        data; no sazonal, sem `ano` vale para todos
//   texto  { data, serie, texto, dx, dy } presa a um ponto da série; dx e dy são a
//                                         distância da caixa, em fração do gráfico
//   regua  { de, ate, serie? }           os valores são lidos de novo a cada desenho;
//                                         dx e dy, se o quadro foi mudado de lugar
// `data` é AAAA-MM-DD no gráfico contínuo e MM-DD no sazonal, em que `serie` é o ano.
// `graf` é o nome do gráfico: o do cartão e, quando ele troca de visão ou de série,
// também qual delas. Mudar um nome esconde as anotações já feitas nele.
// Tudo fica só neste navegador.

export const CORES = [['tinta', 'Neutra'], ['vermelho', 'Vermelha'], ['ambar', 'Âmbar'], ['azul', 'Azul'], ['verde', 'Verde']]
export const TEXTO_MAX = 160, ROTULO_MAX = 40

const CHAVE = 'ms-notas'
const DATA = /^(\d{4}-)?(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/
const texto = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '')
const num = v => typeof v === 'number' && Number.isFinite(v)
// Só entra o que tem a forma certa: serve para a leitura e para uma cópia restaurada
function limpar(n) {
  if (!n || typeof n !== 'object' || typeof n.id !== 'string' || typeof n.graf !== 'string') return null
  const base = { id: n.id.slice(0, 60), graf: n.graf.slice(0, 80), tipo: n.tipo, cor: CORES.some(([c]) => c === n.cor) ? n.cor : 'tinta' }
  if (n.tipo === 'h') return num(n.valor) ? { ...base, valor: n.valor, un: texto(n.un, 30), rotulo: texto(n.rotulo, ROTULO_MAX) } : null
  if (n.tipo === 'v') return DATA.test(n.data) ? { ...base, data: n.data, ano: n.ano ? String(n.ano).slice(0, 4) : null, rotulo: texto(n.rotulo, ROTULO_MAX) } : null
  if (n.tipo === 'texto') return DATA.test(n.data) && n.serie ? { ...base, data: n.data, serie: String(n.serie).slice(0, 60), texto: texto(n.texto, TEXTO_MAX), dx: num(n.dx) ? n.dx : .04, dy: num(n.dy) ? n.dy : -.2 } : null
  if (n.tipo === 'regua') return DATA.test(n.de) && DATA.test(n.ate) ? { ...base, de: n.de, ate: n.ate, serie: n.serie ? String(n.serie).slice(0, 60) : null, dx: num(n.dx) ? n.dx : null, dy: num(n.dy) ? n.dy : 0 } : null
  return null
}
function ler() {
  try {
    const v = JSON.parse(localStorage.getItem(CHAVE) || '{}')
    return { notas: (Array.isArray(v.notas) ? v.notas : []).map(limpar).filter(Boolean), ocultos: (Array.isArray(v.ocultos) ? v.ocultos : []).filter(x => typeof x === 'string') }
  } catch { return { notas: [], ocultos: [] } }
}

// ── Estado ───────────────────────────────────────────────────────────────────
// graf: cartão com a barrinha aberta; ferramenta: h, v, texto ou nenhuma;
// escolhida: a anotação aberta para edição; digitar: com o cursor já no campo
let estado = { ...ler(), graf: null, ferramenta: null, escolhida: null, digitar: false, erro: false }
const ouvintes = new Set()
const por = novo => { estado = { ...estado, ...novo }; ouvintes.forEach(f => f()) }
export const trocou = () => por({})
export const ouvirNotas = f => { ouvintes.add(f); return () => ouvintes.delete(f) }
export const verNotas = () => estado
export const useNotas = () => React.useSyncExternalStore(ouvirNotas, verNotas)

export function salvar() {
  const dado = JSON.stringify({ versao: 1, notas: estado.notas, ocultos: estado.ocultos })
  let erro = false
  try { localStorage.setItem(CHAVE, dado) } catch {
    // Sem espaço: o maior ocupante é a cópia dos dados para uso sem rede, que se refaz
    // sozinha na próxima abertura. As anotações não se refazem.
    try { localStorage.removeItem('dashboard_data'); localStorage.setItem(CHAVE, dado) } catch { erro = true }
  }
  if (erro !== estado.erro) por({ erro })
}
// outra janela do site
window.addEventListener('storage', e => { if (e.key === CHAVE) por(ler()) })

// Mudanças com o mesmo `grupo` (digitar, arrastar) são desfeitas de uma vez
let passado = [], grupoAtual = null
function mudar(notas, { grupo = null, guardar = true } = {}) {
  if (!grupo || grupo !== grupoAtual) passado = [...passado.slice(-49), estado.notas]
  grupoAtual = grupo
  por({ notas })
  if (guardar) salvar()
}
export const podeDesfazer = () => passado.length > 0
export function desfazer() {
  if (!passado.length) return
  const notas = passado.at(-1)
  passado = passado.slice(0, -1)
  grupoAtual = null
  por({ notas, escolhida: null, ferramenta: null })
  salvar()
}

let conta = 0
export function criar(nota) {
  const id = `${Date.now().toString(36)}${(conta++).toString(36)}`
  const n = limpar({ cor: 'tinta', ...nota, id })
  if (!n) return null
  mudar([...estado.notas, n], { grupo: `ed-${id}` })
  // quem acabou de anotar quer ver o que fez
  if (estado.ocultos.includes(n.graf)) alternarOcultas(n.graf)
  return id
}
export const alterar = (id, novo, op) => mudar(estado.notas.map(n => (n.id === id ? { ...n, ...novo } : n)), { grupo: `ed-${id}`, ...op })
export function apagar(id) {
  mudar(estado.notas.filter(n => n.id !== id))
  if (estado.escolhida === id) por({ escolhida: null })
}
export const apagarTodas = graf => { por({ escolhida: null }); mudar(estado.notas.filter(n => n.graf !== graf)) }

export function escolher(id, digitar = false) {
  const antes = estado.escolhida
  if (antes === id && digitar === estado.digitar) return
  if (antes === id) { por({ digitar }); return }
  // uma caixa de texto que ficou vazia não tem o que mostrar
  const vazia = antes && estado.notas.find(n => n.id === antes && n.tipo === 'texto' && !n.texto.trim())
  por({ escolhida: id, digitar, ferramenta: id ? null : estado.ferramenta })
  if (vazia) {
    // nada foi escrito: também não sobra nada para desfazer
    if (grupoAtual === `ed-${antes}` && passado.length) { const era = passado.at(-1); passado = passado.slice(0, -1); por({ notas: era }); salvar() } else mudar(estado.notas.filter(n => n.id !== antes))
  }
  grupoAtual = null
}
export const usarFerramenta = f => { escolher(null); por({ ferramenta: f }) }
export function abrirLapis(graf) {
  if (estado.graf !== graf) { passado = []; grupoAtual = null }
  escolher(null)
  por({ graf, ferramenta: null })
}
// com `so`, fecha apenas se o aberto for este gráfico
export const fecharLapis = so => { if (!estado.graf || (so && so !== estado.graf)) return; escolher(null); por({ graf: null, ferramenta: null }) }
export function alternarOcultas(graf) {
  const some = !estado.ocultos.includes(graf)
  if (some) escolher(null)
  por({ ocultos: some ? [...estado.ocultos, graf] : estado.ocultos.filter(g => g !== graf), ferramenta: some ? null : estado.ferramenta })
  salvar()
}

// ── Cópia em arquivo ─────────────────────────────────────────────────────────
export function baixarCopia() {
  const dado = new Blob([JSON.stringify({ tipo: 'anotacoes-dashboard-setorial', versao: 1, notas: estado.notas }, null, 1)], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(dado)
  a.download = `anotacoes-${new Date().toLocaleDateString('sv')}.json`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 4000)
}
// Junta as da cópia com as que já existem; devolve quantas entraram, ou null se o
// arquivo não é uma cópia de anotações
export function restaurarCopia(conteudo) {
  let v
  try { v = JSON.parse(conteudo) } catch { return null }
  if (v?.tipo !== 'anotacoes-dashboard-setorial' || !Array.isArray(v.notas)) return null
  const tem = new Set(estado.notas.map(n => n.id))
  const novas = v.notas.map(limpar).filter(n => n && !tem.has(n.id) && tem.add(n.id))
  if (novas.length) mudar([...estado.notas, ...novas])
  return novas.length
}

// ── Datas ────────────────────────────────────────────────────────────────────
const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
export const ANTES = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334]
const dois = n => String(n).padStart(2, '0')
export const isoDe = r => `${r.year}-${dois(r.month)}-${dois(r.day || 1)}`
const partes = d => d.split('-').map(Number)
export const deIso = d => { const [year, month, day] = partes(d); return { year, month, day } }
export const doyDe = d => { const [m, x] = partes(d).slice(-2); return ANTES[m - 1] + x }
export const deDoy = doy => { let m = 11; while (m && doy <= ANTES[m]) m--; return `${dois(m + 1)}-${dois(doy - ANTES[m])}` }
export function escreverData(d, comDia = true) {
  const p = partes(d), [m, x] = p.slice(-2), ano = p.length > 2 ? `/${dois(p[0] % 100)}` : ''
  return `${comDia ? `${dois(x)}/` : ''}${MES[m - 1]}${ano}`
}
// "12 dias", "8 meses", "2 anos e 3 meses"
export function duracao(de, ate) {
  const q = (n, um, varios) => `${n} ${n === 1 ? um : varios}`
  const dias = de.length > 5 ? Math.round((Date.parse(ate) - Date.parse(de)) / 864e5) : doyDe(ate) - doyDe(de)
  if (dias < 45) return q(dias, 'dia', 'dias')
  const meses = Math.round(dias / 30.44)
  if (meses < 24) return q(meses, 'mês', 'meses')
  const a = Math.floor(meses / 12), m = meses % 12
  return q(a, 'ano', 'anos') + (m ? ` e ${q(m, 'mês', 'meses')}` : '')
}
