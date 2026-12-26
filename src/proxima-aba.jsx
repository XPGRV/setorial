import React from 'react'
import { FOLHAS, marcaDe, nomeSetor, rotaDe } from './setores.js'
import { DESENHOS } from './desenhos.jsx'

// Cartão no fim da página que leva à aba seguinte, na ordem do menu
const ABERTAS = FOLHAS.filter(f => !f.emBreve)
export function ProximaAba({ folha, irPara }) {
  const i = ABERTAS.findIndex(f => f.ds === folha.ds && f.tab === folha.tab)
  if (i < 0) return null
  const p = ABERTAS[(i + 1) % ABERTAS.length], marca = marcaDe(p.setor, p.ds)
  return (
    <a className="ms-proxima" href={rotaDe(p)} data-setor={p.setor} style={{ '--marca': marca.cor, '--marca-tom': marca.tom }}
      onClick={e => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); irPara({ dataset: p.ds, tab: p.tab }) }}>
      <svg className="ms-ic" viewBox="0 0 24 24" aria-hidden="true">{DESENHOS[p.setor]}</svg>
      <span><small>{p.setor === folha.setor ? 'Próxima aba' : `Próximo setor: ${nomeSetor(p.setor)}`}</small><b>{p.grupo ? `${p.grupo}, ${p.nome}` : p.nome}</b></span>
      <svg className="ms-ic ir" viewBox="0 0 24 24" aria-hidden="true">{DESENHOS.ir}</svg>
    </a>
  )
}
