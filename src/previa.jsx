import React from 'react'
import { createPortal } from 'react-dom'
import { calmo } from './grafico.jsx'
import { DATASETS, FOLHAS, nomeSetor } from './setores.js'
import { MES, dataBR, num, ultimo, variacao } from './home-calculos.js'

// Prévia do menu: o número principal da aba, sem sair da página.
// Usa os mesmos resumos da página inicial.

// ── Resumos já buscados, compartilhados com a página inicial ─────────────────
const VALE = 5 * 60e3
const cofre = new Map() // dataset → { em, series }
const pedidos = new Map()
const ouvintes = new Set()
const avisar = () => ouvintes.forEach(f => f())

export function guardarResumo(ds, series) { cofre.set(ds, { em: Date.now(), series }); avisar() }

function pedirResumo(ds) {
  const g = cofre.get(ds)
  if (pedidos.has(ds) || (g && Date.now() - g.em < (g.erro ? 10e3 : VALE))) return
  pedidos.set(ds, fetch(`/api/resumo-home?dataset=${ds}`, { cache: 'no-store', signal: AbortSignal.timeout(30000) })
    .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json() })
    .then(j => guardarResumo(ds, j.series))
    .catch(() => { if (!cofre.get(ds)?.series) cofre.set(ds, { em: Date.now(), erro: true }) })
    .finally(() => { pedidos.delete(ds); avisar() }))
}

// ── Qual número representa cada aba: [principal, complementos] ───────────────
const PREVIAS = {
  'beef_us/': ['edgebeef'],
  'beef_br/precos': ['carne', 'boi'],
  'beef_br/abates': ['abates', 'exportacao'],
  'poultry_br/precos': ['frango'],
  'poultry_br/abates': ['abates_frango'],
  'poultry_br/ipca': ['ipca', 'porco'],
  'poultry_us/precos': ['proxy'],
  'poultry_us/producao': ['producao'],
  'rental/precos': ['novo', 'usado'],
  'rental/peers': ['localiza', 'movida', 'vamos'],
  'weg/transformadores': ['trafo'],
  'weg/eie': ['eie'],
  'weg/peers': ['weg'],
  'tupy/eua': ['pedidos', 'van'],
  'transportes/fretes': ['frete'],
  'transportes/graos': ['graos_soja', 'graos_milho'],
  'agro/soja': ['soja'],
  'agro/algodao': ['algodao'],
  'agro/milho': ['milho'],
  'software/peers': ['totvs'],
  'macro/': ['selic'],
}
export const chavePrevia = f => {
  const k = `${f.ds}/${f.tab || ''}`
  return PREVIAS[k] ? k : undefined
}

// A Selic vem com projeções e outro formato: aqui entra só o que já aconteceu
const comum = (nome, s) => (nome !== 'selic' ? s : {
  nome: 'Selic, média mensal', un: '% ao ano', dec: 2, freq: 'm', taxa: true,
  pontos: s.pontos.filter(p => !p.proj).map(p => [`${p.ano}-${String(p.mes).padStart(2, '0')}`, p.v]),
})

const L = 226, A = 50
function Linha({ pontos }) {
  const vs = pontos.map(p => p[1]), a = Math.min(...vs), b = Math.max(...vs)
  const x = i => 2 + i / (vs.length - 1 || 1) * (L - 8), y = v => A - 5 - (v - a) / ((b - a) || 1) * (A - 11)
  const d = vs.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('')
  return (
    <svg viewBox={`0 0 ${L} ${A}`} width={L} height={A} aria-hidden="true">
      <path className="area" d={`${d}L${x(vs.length - 1)} ${A}L2 ${A}z`}/>
      <path className={`traco${calmo() ? '' : ' d-traco'}`} pathLength="1" d={d}/>
      <circle cx={x(vs.length - 1)} cy={y(vs.at(-1))} r="3.2"/>
    </svg>
  )
}

function Mudanca({ s, janela }) {
  const r = variacao(s, janela)
  if (!r) return null
  const partida = s.pontos.find(p => p[0] === r.base)[1]
  if (partida < 0) { // porcentagem sobre base negativa engana (margem do EdgeBeef): mostra a diferença
    const dif = ultimo(s)[1] - partida
    r.direcao = Math.sign(dif)
    r.texto = `${dif > 0 ? '+' : dif < 0 ? '−' : ''}${num(Math.abs(dif), s.dec)} ${s.un}`
  }
  const seta = r.direcao > 0 ? 'M5 1 9.5 9h-9z' : r.direcao < 0 ? 'M5 9 .5 1h9z' : 'M0 4h10v2.5H0z'
  return <span className="ms-vari"><svg viewBox="0 0 10 10"><path d={seta}/></svg>{r.texto}<em>{r.rotulo}</em></span>
}

const JANELA = { d: 'dia', s: 'semana', m: 'ano' }
const RECORTE = { d: 260, s: 53, m: 25 } // cerca de 1 ano; nas mensais, 2
const quando = s => (s.freq === 'm' ? dataBR(ultimo(s)[0]) : dataBR(ultimo(s)[0]).slice(0, 5))

function Conteudo({ chave }) {
  const [ds] = chave.split('/')
  const guardado = cofre.get(ds)
  const folha = FOLHAS.find(f => f.ds === ds && (f.tab || '') === chave.split('/')[1])
  const sozinha = FOLHAS.filter(f => f.setor === folha.setor).length === 1
  const titulo = sozinha ? nomeSetor(folha.setor) : folha.grupo ? `${folha.grupo} · ${folha.nome}` : folha.nome
  const series = PREVIAS[chave].map(n => guardado?.series?.[n] && comum(n, guardado.series[n])).filter(s => s?.pontos.length)
  const [s, ...outras] = series
  if (!s) {
    const esperando = !guardado
    return <><p className="ms-previa-titulo">{titulo}</p>
      {esperando ? <div className="ms-previa-osso"><i/><i/></div> : <p className="ms-previa-pe">Não foi possível carregar a prévia.</p>}</>
  }
  const pontos = s.pontos.slice(-RECORTE[s.freq])
  return (
    <>
      <p className="ms-previa-titulo">{titulo}</p>
      <p className="ms-previa-nome">{s.nome}</p>
      <p className="ms-previa-valor">{num(ultimo(s)[1], s.dec)}<small>{s.un} · {quando(s)}</small></p>
      {!s.taxa && <p className="ms-previa-vari"><Mudanca s={s} janela={JANELA[s.freq]}/>{s.freq !== 'm' && <Mudanca s={s} janela="ano"/>}</p>}
      <Linha pontos={pontos}/>
      <p className="ms-previa-pe">Desde {pontos[0][0].length > 7 ? `${MES[+pontos[0][0].slice(5, 7) - 1]}/${pontos[0][0].slice(2, 4)}` : dataBR(pontos[0][0])}</p>
      {outras.map(o => <p className="ms-previa-mais" key={o.nome}><span>{o.nome}</span><b>{num(ultimo(o)[1], o.dec)}<small>{o.un} · {quando(o)}</small></b></p>)}
    </>
  )
}

const ESPERA = 320 // parar no item, e não só passar por ele

export function Previa({ menu }) {
  const [vez, setVez] = React.useState(null) // { chave, setor, el }
  const [saindo, setSaindo] = React.useState(false)
  const [, redesenhar] = React.useReducer(n => n + 1, 0)
  const caixa = React.useRef(null)

  React.useEffect(() => { ouvintes.add(redesenhar); return () => ouvintes.delete(redesenhar) }, [])

  React.useEffect(() => {
    const nav = menu.current
    let abrir = 0, fechar = 0, tirar = 0, alvo = null, aberta = false, clicado = null
    const mostrar = el => {
      clearTimeout(fechar); clearTimeout(tirar)
      if (!el.isConnected || el.hasAttribute('aria-current')) return
      aberta = true
      setSaindo(false)
      setVez({ chave: el.dataset.previa, setor: el.closest('[data-setor]')?.dataset.setor, el })
    }
    const esconder = () => {
      clearTimeout(abrir); clearTimeout(fechar)
      alvo = null
      if (!aberta) return
      aberta = false
      setSaindo(true)
      tirar = setTimeout(() => setVez(null), 130)
    }
    const mirar = (el, espera) => {
      if (el !== clicado) clicado = null
      if (el && el === alvo) { clearTimeout(fechar); return }
      clearTimeout(abrir)
      if (!el || el === clicado || el.hasAttribute('aria-current')) { alvo = null; clearTimeout(fechar); fechar = setTimeout(esconder, 90); return }
      alvo = el
      clearTimeout(fechar)
      pedirResumo(el.dataset.previa.split('/')[0])
      abrir = setTimeout(() => mostrar(el), aberta ? 50 : espera)
    }
    let adianta = 0
    const passar = e => {
      if (e.pointerType !== 'mouse') return
      const setor = e.target.closest('.ms-item[data-setor]')?.dataset.setor
      clearTimeout(adianta)
      // parou no setor: já busca as planilhas dele, para a prévia abrir pronta
      if (setor) adianta = setTimeout(() => new Set(FOLHAS.filter(f => f.setor === setor && chavePrevia(f)).map(f => f.ds)).forEach(pedirResumo), 140)
      mirar(e.target.closest('[data-previa]'), ESPERA)
    }
    const foco = e => { if (e.target.matches(':focus-visible')) mirar(e.target.closest('[data-previa]'), ESPERA) }
    const tecla = e => { if (e.key === 'Escape') esconder() }
    const sair = () => { clearTimeout(adianta); clicado = null; esconder() }
    const clicar = e => { clicado = e.target.closest('[data-previa]'); esconder() }
    nav.addEventListener('pointerover', passar)
    nav.addEventListener('pointerleave', sair)
    nav.addEventListener('focusin', foco)
    nav.addEventListener('focusout', esconder)
    nav.addEventListener('click', clicar)
    nav.addEventListener('scroll', esconder, { passive: true })
    document.addEventListener('keydown', tecla)
    return () => {
      sair(); clearTimeout(tirar)
      nav.removeEventListener('pointerover', passar)
      nav.removeEventListener('pointerleave', sair)
      nav.removeEventListener('focusin', foco)
      nav.removeEventListener('focusout', esconder)
      nav.removeEventListener('click', clicar)
      nav.removeEventListener('scroll', esconder)
      document.removeEventListener('keydown', tecla)
    }
  }, [menu])

  // ao lado do menu (ou do painel, no menu só de ícones), na altura do item
  React.useLayoutEffect(() => {
    if (!vez) return
    const b = vez.el.getBoundingClientRect(), lado = (vez.el.closest('[data-flutua]') || menu.current).getBoundingClientRect()
    const h = caixa.current.offsetHeight
    const topo = Math.max(10, Math.min(window.innerHeight - h - 10, b.top + b.height / 2 - 44))
    caixa.current.style.transform = `translate(${Math.round(lado.right + 2)}px, ${Math.round(topo)}px)`
  })

  if (!vez) return null
  return createPortal(
    <div className="ms-previa" ref={caixa} data-setor={vez.setor} data-saindo={saindo ? '' : undefined} aria-hidden="true">
      <div className="ms-previa-caixa"><div key={vez.chave} className="ms-previa-dentro"><Conteudo chave={vez.chave}/></div></div>
    </div>, document.body)
}

if (import.meta.env.DEV) {
  const semPrevia = FOLHAS.filter(f => !f.emBreve && DATASETS.includes(f.ds) && !chavePrevia(f))
  if (semPrevia.length) console.warn('Abas sem prévia no menu:', semPrevia.map(f => `${f.ds}/${f.tab || ''}`))
}
