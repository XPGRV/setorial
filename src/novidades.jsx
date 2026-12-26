import React from 'react'
import { Icone } from './casca.jsx'
import { calmo } from './grafico.jsx'
import { Luz } from './efeitos.jsx'
import { useEsteira } from './esteira.js'
import { dataBR, num } from './home-calculos.js'
import { rotaDe, setorDe } from './setores.js'
import { abrirVisita, ehNovo } from './visita.js'

// "Desde a sua última visita": o que entrou de novo nas séries semanais, mensais e
// trimestrais, do movimento mais fora do comum para o menos.
const CABEM = 4 // à vista sem rolar; com mais que isso, oferece ver todas

const sinal = v => (v > 0 ? '+' : v < 0 ? '−' : '')
function Mudanca({ i }) {
  if (i.d == null) return null
  const dec = i.pp && i.dec > 1 ? 2 : 1, r = +i.d.toFixed(dec)
  const seta = r > 0 ? 'M5 1 9.5 9h-9z' : r < 0 ? 'M5 9 .5 1h9z' : 'M0 4h10v2.5H0z'
  return (
    <span className="ms-vari">
      <svg viewBox="0 0 10 10" role="img" aria-label={r > 0 ? 'alta' : r < 0 ? 'queda' : 'estável'}><path d={seta}/></svg>
      {sinal(r)}{num(Math.abs(r), dec)}{i.pp ? ' p.p.' : '%'}<em>vs {dataBR(i.ref).replace(/\/\d{4}$/, '')}</em>
    </span>
  )
}
const marcaDe = ({ marca }) => marca && (marca.desde ? `${marca.alta ? 'Maior' : 'Menor'} desde ${dataBR(marca.desde.slice(0, 7))}` : marca.alta ? 'Máxima da série' : 'Mínima da série')
const quando = i => (i.edicao ? `edição ${dataBR(i.data)}` : i.data.length > 7 ? dataBR(i.data).slice(0, 5) : dataBR(i.data))

const diaDe = ms => { const d = new Date(ms); return `${d.getDate()} de ${['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'][d.getMonth()]}` }

function Cartao({ i, irPara, copia }) {
  const destino = { dataset: i.ds, tab: i.tab, cardId: i.card }, m = marcaDe(i)
  return (
    <a data-setor={setorDe(i.ds)} href={rotaDe(destino)} draggable={false} tabIndex={copia ? -1 : undefined}
      onClick={e => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); irPara(destino) }}>
      <Luz plana/>
      <span className="ms-novas-nome"><span className="ms-selo"><Icone nome={setorDe(i.ds)}/></span><span>{i.nome}</span></span>
      <span className="ms-novas-valor">{num(i.v, i.dec)}<small>{i.un} · {quando(i)}</small></span>
      <span className="ms-novas-pe"><Mudanca i={i}/>{m && <span className="ms-novas-marca">{m}</span>}</span>
    </a>
  )
}

// Os cartões em esteira; "Ver todas" abre a grade
function Lista({ ordem, tudo, irPara, trocar }) {
  const [ref, modo, copias, fotografar] = useEsteira(ordem.length, tudo)
  trocar.current = fotografar
  return (
    <ul className="ms-novas-lista" ref={ref} data-modo={modo}>
      {Array.from({ length: copias }, (_, c) => ordem.map((i, k) => (
        <li key={`${c}/${i.id}`} data-id={i.id} style={{ '--i': Math.min(k, 8) }} aria-hidden={c ? true : undefined}><Cartao i={i} irPara={irPara} copia={c > 0}/></li>
      )))}
    </ul>
  )
}

export function Novidades({ itens, pronto, irPara }) {
  const trocar = React.useRef(null)
  const [{ base, baseEm }] = React.useState(abrirVisita)
  const [verTudo, setVerTudo] = React.useState(false)
  const [aberto, setAberto] = React.useState(false)
  // chega depois dos blocos: abre espaço aos poucos, em vez de empurrar a página
  const caixa = React.useRef(null)
  const vazio = !pronto || !itens.length
  React.useLayoutEffect(() => {
    if (vazio || calmo()) return
    const h = caixa.current.offsetHeight
    caixa.current.animate([{ height: 0, marginBottom: 0, overflow: 'clip', overflowClipMargin: '0px' }, { height: `${h}px`, marginBottom: '22px', overflow: 'clip', overflowClipMargin: '0px' }], { duration: 460, easing: 'cubic-bezier(.3, .05, .12, 1)' })
  }, [vazio])
  if (vazio) return null
  const novos = base ? itens.filter(i => ehNovo(i, base)) : []
  // primeira visita: não há com o que comparar, então mostra os mais recentes
  const lista = (novos.length ? novos : [...itens].sort((a, b) => (a.data.slice(0, 7) < b.data.slice(0, 7) ? 1 : a.data.slice(0, 7) > b.data.slice(0, 7) ? -1 : b.forca - a.forca)).slice(0, 8))
  const ordem = novos.length ? [...lista].sort((a, b) => b.forca - a.forca) : lista
  const titulo = novos.length ? 'Desde a sua última visita' : base ? 'Nada novo desde a sua última visita' : 'Dados mais recentes'
  const sub = novos.length ? `${novos.length} ${novos.length === 1 ? 'série atualizada' : 'séries atualizadas'} desde ${diaDe(baseEm)}, sem contar as diárias`
    : base ? `Nenhuma série semanal ou mensal mudou desde ${diaDe(baseEm)}` : 'Séries semanais e mensais. Na próxima visita, só o que for novo'
  const fechado = base && !novos.length && !aberto
  return (
    <section ref={caixa} className="ms-novas" aria-labelledby="ms-novas-t" data-fechado={fechado || undefined}>
      <div className="ms-novas-topo">
        <h2 id="ms-novas-t">{titulo}</h2><p>{sub}</p>
        {base && !novos.length && <button type="button" onClick={() => setAberto(a => !a)} aria-expanded={aberto}>{aberto ? 'Esconder' : 'Ver os mais recentes'}</button>}
        {!fechado && ordem.length > CABEM && <button type="button" onClick={() => { trocar.current?.(); setVerTudo(v => !v) }}>{verTudo ? 'Ver menos' : `Ver todas (${ordem.length})`}</button>}
      </div>
      {!fechado && <Lista ordem={ordem} tudo={verTudo} irPara={irPara} trocar={trocar}/>}
    </section>
  )
}
