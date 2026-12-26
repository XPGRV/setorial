import React from 'react'
import { CHEIOS } from './icones-abas.jsx'

// Desenho de traço no fundo da faixa do topo. Cada aba usa a cena de QUAL; sem
// uma própria, vale a do setor. A cena se redesenha só quando muda.
const cada = (n, f) => Array.from({ length: n }, (_, i) => f(i))
const T = ({ d, i = 0, fraco, solto }) => <path d={d} pathLength={solto ? undefined : 1} className={`${solto ? 'is-solto' : ''}${fraco ? ' is-fraco' : ''}`} style={{ '--i': i }}/>
const Caminhao = ({ x, y = 37, k = 1.35 }) => <g className="is-peca" transform={`translate(${x} ${y}) scale(${k})`}><path d="M3 6h11v10H3zM14 10h4l3 3.5V16h-7M7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z"/></g>

const Bicho = ({ nome, x, y, k }) => <g className="is-peca is-bicho" transform={`translate(${x} ${y}) scale(${k})`}>{CHEIOS[nome][1].props.children}</g>

const CENAS = {
  // folhas de três em três e vagens penduradas, com os grãos à mostra
  soja: () => cada(13, i => {
    const x = 26 + i * 56, y = 25 + ((i * 5) % 4) * 1.5
    return <g key={i}>
      <T i={i} d={`M${x} 78V${y}`}/>
      <T i={i + 4} d={`M${x} ${y}c-6-3-6-9 0-13 6 4 6 10 0 13M${x} ${y + 3}c-4 3-12 2-15-5 7-4 13-1 15 5M${x} ${y + 3}c4 3 12 2 15-5-7-4-13-1-15 5`}/>
      {[-1, 1].map(l => { const b = y + (l > 0 ? 15 : 10)
        return <React.Fragment key={l}>
          <T i={i + 7} d={`M${x} ${b - 3}q${l * 6}-1 ${l * 8} 3c${l * 7} 4 ${l * 8} 15 ${l * 5} 22c${l * -7}-3 ${l * -10}-14 ${l * -5}-22`}/>
          <T fraco i={i + 10} d={[[9, 5], [10.5, 10.5], [11, 16]].map(([a, c]) => `M${x + l * a + 2} ${b + c}a2 2 0 1 0-.01.01`).join('')}/>
        </React.Fragment> })}
    </g>
  }),
  // capulhos abertos: três gomos sobre a casca em pontas
  algodao: () => cada(13, i => {
    const x = 22 + i * 56, y = 27 + (i % 3) * 3, l = 1
    const gomo = (a, b, r) => `M${a + r} ${b}a${r} ${r} 0 1 0-.01.01`
    const flor = (a, b) => gomo(a - 4.4, b, 4.6) + gomo(a + 4.4, b, 4.6) + gomo(a, b - 6, 4.6)
    const casca = (a, b) => `M${a} ${b + 10}q-9-1-11-9 6 0 8 4 1-3 3-4 2 1 3 4 2-4 8-4-2 8-11 9`
    const a2 = x + l * 15, b2 = y + 18
    return <g key={i}>
      <T i={i} d={`M${x} 78V${y + 10}M${x} ${y + 36}Q${a2} ${y + 36} ${a2} ${b2 + 10}`}/>
      <T i={i + 4} d={`M${x} ${y + 24}q${l * -5}-9 ${l * -16}-8 ${l * 1} 5 ${l * 5} 6 ${l * -3} 2 ${l * -3} 5 ${l * 9} 3 ${l * 14}-3`}/>
      <T i={i + 6} d={flor(x, y)}/><T i={i + 8} d={flor(a2, b2)}/>
      <T i={i + 9} d={casca(x, y) + casca(a2, b2)}/>
    </g>
  }),
  // pés altos, folhas em arco e espiga
  milho: () => cada(14, i => {
    const x = 24 + i * 52, y = 20 + ((i * 7) % 5) * 2, l = i % 2 ? 1 : -1
    return <g key={i}>
      <T i={i} d={`M${x} 78V${y}`}/>
      <T i={i + 3} d={`M${x} ${y + 2}l-5-9M${x} ${y + 2}V${y - 9}M${x} ${y + 2}l5-9`}/>
      <T i={i + 5} d={`M${x} ${y + 22}q${-l * 7}-15 ${-l * 21}-6 ${l * -1} 0 0 0 ${l * 13}-1 ${l * 21} 13M${x} ${y + 52}q${-l * 8}-16 ${-l * 22}-5 ${l * 14}-2 ${l * 22} 12`}/>
      <T i={i + 7} d={`M${x} ${y + 42}c${l * 1}-6 ${l * 4}-17 ${l * 10}-22 ${l * 5} 7 ${l * 1} 19-${l > 0 ? 10 : -10} 26`}/>
      <T fraco i={i + 10} d={`M${x + l * 5} ${y + 28}l${l * 6} 3M${x + l * 3.5} ${y + 33}l${l * 6} 3M${x + l * 10} ${y + 20}q${l * 1}-4 ${l * 4}-5`}/>
    </g>
  }),
  proteinas: () => <>
    <T fraco d="M0 46C90 18 170 22 262 42S430 14 540 26s140 18 180 10"/>
    <T i={3} d="M0 60C120 38 230 46 340 56s240-22 380-6"/>
    <T i={8} d="M556 57V41l17-12 17 12v16M567 57V46h12v11M590 56h30V42l-7-8h-32"/>
    {[[300, 27], [366, 33], [470, 30]].map(([x, y], i) => <Bicho key={i} nome="boi" x={x} y={y} k={.062}/>)}
    {cada(15, i => <T key={i} i={i + 4} d={`M${20 + i * 50} 80V${60 + (i % 2)}`}/>)}
    <T i={6} d="M0 66H720"/><T i={8} d="M0 73H720"/>
  </>,
  // aviários, silo de ração e galinhas
  frango: () => <>
    <T fraco d="M0 48C110 26 210 28 320 44S560 24 720 40"/>
    {[[40, 150], [226, 150], [540, 160]].map(([x, w], i) => <T key={i} i={i * 4} d={`M${x} 64V44l10-12h${w - 20}l10 12v20M${x} 44h${w}${cada(6, k => `M${x + 14 + k * 23} 50h12v7h-12z`).join('')}`}/>)}
    <T i={9} d="M500 64V36l10-9 10 9v28M500 36h20M500 46h20"/>
    <T i={5} d="M0 64H720"/>
    {[[396, 40, .046], [432, 45, .036], [464, 41, .044]].map(([x, y, k], i) => <Bicho key={i} nome="frango" x={x} y={y} k={k}/>)}
  </>,
  transportes: () => <>
    <T fraco d="M0 56L70 38l44 14 62-28 76 32 58-20 70 22 66-30 84 32 60-19 130 25"/>
    <T i={4} d="M0 65.500H720"/>
    <path className="is-solto is-tracejado" d="M0 72H720"/>
    <Caminhao x={250}/><Caminhao x={420}/><Caminhao x={575}/>
  </>,
  // armazém com silos e caminhões na estrada
  graos: () => <>
    {[330, 364, 398, 432, 600, 634, 668].map((x, i) => <T key={i} i={i * 2} d={`M${x} 65V38l15-9 15 9v27M${x} 38h30`}/>)}
    {[330, 364, 398, 432, 600, 634, 668].map((x, i) => <T key={i} fraco i={i * 2 + 5} d={`M${x} 47h30M${x} 56h30`}/>)}
    <T i={6} d="M345 29V24H474V65M474 24l12 6"/>
    <T i={4} d="M0 65.500H720"/>
    <path className="is-solto is-tracejado" d="M0 72H720"/>
    <Caminhao x={230}/><Caminhao x={505}/><Caminhao x={553}/>
  </>,
  rental: () => <>
    {[[6, 40, 30], [40, 26, 26], [70, 48, 40], [116, 18, 24], [144, 34, 34], [184, 44, 44], [234, 22, 28], [266, 38, 38], [310, 12, 24], [338, 30, 34], [378, 46, 40], [424, 20, 28], [456, 36, 36], [498, 28, 26], [528, 44, 44], [578, 16, 26], [608, 34, 36], [650, 26, 28], [684, 42, 34]]
      .map(([x, y0, w]) => [x, 24 + (y0 - 12) * .72, w]).map(([x, y, w], i) => <T key={i} i={i} fraco={i % 3 === 1} d={`M${x} 64V${y}h${w}V64${w < 30 ? `M${x + 7} ${y + 8}h${w - 14}M${x + 7} ${y + 15}h${w - 14}` : `M${x + 9} ${y + 8}v5M${x + w - 9} ${y + 8}v5`}`}/>)}
    <T i={5} d="M0 64H720"/><path className="is-solto is-tracejado" d="M0 71H720"/>
  </>,
  capitalgoods: () => <>
    {cada(5, i => { const x = 60 + i * 150
      return <T key={i} i={i * 3} d={`M${x - 17} 78L${x - 4} 8h8L${x + 17} 78M${x - 26} 20h52M${x - 20} 32h40M${x - 7} 24L${x + 9} 40M${x + 7} 24L${x - 9} 40M${x - 9} 40L${x + 13} 60M${x + 9} 40L${x - 13} 60`}/> })}
    {cada(6, i => { const x = -90 + i * 150
      return <React.Fragment key={i}><T fraco i={i * 3 + 2} d={`M${x + 26} 20Q${x + 75} 40 ${x + 124} 20M${x - 26} 20Q${x + 49} 44 ${x + 124} 20`}/><T fraco i={i * 3 + 3} d={`M${x + 20} 32Q${x + 75} 54 ${x + 130} 32`}/></React.Fragment> })}
  </>,
  // motores elétricos: carcaça com aletas, caixa de ligação e eixo
  motores: () => cada(6, i => {
    const x = 20 + i * 122, y = 18.5
    return <g key={i}>
      <T i={i * 3} d={`M${x + 12} ${y}h56q5 0 5 5v28q0 5-5 5h-56q-5 0-5-5V${y + 5}q0-5 5-5M${x + 7} ${y + 4}h-4q-6 0-6 7v16q0 7 6 7h4M${x + 73} ${y + 6}h7v26h-7M${x + 80} ${y + 15}h14v8h-14`}/>
      <T i={i * 3 + 4} d={`M${x + 28} ${y}v-6h22v6M${x + 14} ${y + 38}l-3 6h16l-2-6M${x + 54} ${y + 38}l-2 6h16l-3-6`}/>
      <T fraco i={i * 3 + 7} d={`M${x + 14} ${y + 8}h52M${x + 14} ${y + 15}h52M${x + 14} ${y + 23}h52M${x + 14} ${y + 30}h52`}/>
    </g>
  }),
  tupy: () => [[90, 62, 30, 12], [170, 26, 36, 14], [262, 66, 40, 16], [352, 22, 34, 14], [440, 58, 40, 16], [530, 18, 34, 14], [618, 60, 42, 16]].map(([x, y, r, n], i) => {
    const pts = cada(n * 4, k => { const a = (k + .5) / (n * 4) * Math.PI * 2, q = k % 4 < 2 ? r : r - 6
      return `${(x + Math.cos(a) * q).toFixed(1)} ${(y + Math.sin(a) * q).toFixed(1)}` })
    return <g key={i}><T i={i * 3} d={`M${pts.join('L')}Z`}/><T fraco i={i * 3 + 4} d={`M${x + r * .42} ${y}a${r * .42} ${r * .42} 0 1 0-.01.01`}/></g>
  }),
  software: () => [[10, 0, 24], [22, 90, -12], [34, 40, 22], [46, 150, -20], [58, 0, -18], [68, 110, -24]].map(([y, x, s], i) => {
    const a = x + 170 + i * 24, b = a + 170, m = Math.abs(s), y2 = y + s
    return <g key={i}><T i={i * 3} fraco={i % 2 === 1} d={`M${x} ${y}H${a}l${m} ${s}H${b}l${m} ${-s}H${720 - i * 22}`}/>
      <T i={i * 3 + 8} d={`M${x + 3} ${y}a3 3 0 1 0-.01.01M${b - 60} ${y2}a3 3 0 1 0-.01.01M${726 - i * 22} ${y}a3 3 0 1 0-.01.01`}/></g>
  }),
  macro: () => {
    const v = [52, 47, 50, 41, 44, 36, 39, 45, 40, 33, 35, 27, 31, 38, 34, 28, 30, 22, 26, 19, 23, 28, 21, 16, 18, 12]
    return <>
      <T fraco d="M0 20H720"/><T fraco i={2} d="M0 40H720"/><T fraco i={4} d="M0 60H720"/>
      {v.slice(1).map((y, i) => { const x = 24 + i * 28, a = Math.min(y, v[i]), h = Math.max(4, Math.abs(y - v[i]) + 3)
        return <T key={i} i={i} d={`M${x} ${a - 6}V${a}M${x} ${a + h}v7M${x - 5} ${a}h10v${h}h-10z`}/> })}
    </>
  },
}

const QUAL = { poultry_br: 'frango', poultry_us: 'frango', tupy: 'tupy', 'weg/eie': 'motores', 'transportes/graos': 'graos', 'agro/soja': 'soja', 'agro/algodao': 'algodao', 'agro/milho': 'milho' }
const NO_CHAO = /proteinas|frango|transportes|graos|rental/ // cenas que se apoiam na base da faixa

export function Cenario({ setor, dataset, tab }) {
  const nome = QUAL[`${dataset}/${tab}`] || QUAL[dataset] || setor
  return <span key={nome} className="ms-cenario" aria-hidden="true"><svg viewBox="0 0 720 74" preserveAspectRatio={`xMaxY${NO_CHAO.test(nome) ? 'Max' : 'Mid'} slice`}>{CENAS[nome]?.()}</svg></span>
}
