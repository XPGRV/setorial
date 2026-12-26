import { BarraPeriodo } from './barra-periodo.jsx'
import { ehCelular, rarear } from './tamanho-grafico.js'
import React from 'react'
import { Lapis, Notas, escalaContinua } from './notas-grafico.jsx'
import { Cursor, useCheio, useCursor } from './cursor.jsx'
import { WegPeersChart } from './weg-tab.jsx'
import { fmt, MARGEM, rotuloEixo } from './data-utils.jsx'

const MONTHS = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez']
const BLUE = '#4387d9'
const RED = '#dc4d43'
const GRAY = '#90979d'

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))
const pathFor = (rows, field, x, y) => {
  let d = '', pen = false
  rows.forEach((row, i) => {
    const value = row[field]
    if (value == null) { pen = false; return }
    d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(value).toFixed(1)}`
    pen = true
  })
  return d
}

function RentalPriceChart({ rows, mode, notas = null }) {
  const cursor = useCursor(), setHover = cursor.definir, setMouseY = cursor.definirY
  const isMom = mode === 'mom'
  const cheia = useCheio(cursor)
  const [W, H] = cheia ? [cheia.largura, cheia.altura] : ehCelular() ? [520, 440] : [1100, 390]
  const pad = { l: isMom ? MARGEM.esq : MARGEM.dupla, r: MARGEM.dir, t: 24, b: 48 }
  const innerW = W - pad.l - pad.r, innerH = H - pad.t - pad.b
  const newField = isMom ? 'new_price_mom' : 'new_price_index'
  const usedField = isMom ? 'used_price_mom' : 'used_price_index'
  const priceValues = rows.flatMap(r => [r[newField], r[usedField]]).filter(Number.isFinite)
  const spreadValues = rows.map(r => r.used_new_spread).filter(Number.isFinite)
  // %MoM: passo redondo que passa pelo zero, para o rótulo dizer o valor exato
  const momLo = Math.min(...priceValues, 0), momHi = Math.max(...priceValues, 0)
  const passo = [.005, .01, .02, .05, .1, .2].find(p => (momHi - momLo) / p <= 7) || .5
  const priceMin = isMom ? Math.floor(momLo / passo - 1e-9) * passo : Math.floor(Math.min(...priceValues, 0) / 20) * 20
  const priceMax = isMom ? Math.ceil(momHi / passo + 1e-9) * passo : 5 * ([10, 20, 30, 40, 50, 60, 80].find(p => 5 * p >= Math.max(...priceValues)) || Math.ceil(Math.max(...priceValues) / 500) * 100)
  const spreadMin = Math.floor(Math.min(...spreadValues) * 20) / 20
  const spreadMax = 0
  const x = i => pad.l + (rows.length <= 1 ? 0 : i / (rows.length - 1)) * innerW
  const yPrice = v => pad.t + (priceMax - v) / (priceMax - priceMin || 1) * innerH
  const ySpread = v => pad.t + (spreadMax - v) / (spreadMax - spreadMin || 1) * innerH
  const priceTicks = isMom ? Array.from({ length: Math.round((priceMax - priceMin) / passo) + 1 }, (_, i) => Math.round((priceMin / passo + i)) * passo) : Array.from({ length: 6 }, (_, i) => priceMin + (priceMax - priceMin) * i / 5)
  const spreadTicks = Array.from({ length: 6 }, (_, i) => spreadMin + (spreadMax - spreadMin) * i / 5)
  const yearTicks = rows.map((r, i) => ({ ...r, i })).filter(r => r.month === 1 && (rows.length < 150 || r.year % 2 === 0))
  const spreadPath = pathFor(rows, 'used_new_spread', x, ySpread)
  const zeroY = ySpread(0)
  const areaPath = !isMom && spreadPath ? `${spreadPath}L${x(rows.length - 1)},${zeroY}L${x(0)},${zeroY}Z` : ''

  const onMove = e => {
    const box = e.currentTarget.getBoundingClientRect()
    const px = (e.clientX - box.left) / box.width * W
    const py = (e.clientY - box.top) / box.height * H
    setHover(clamp(Math.round((px - pad.l) / innerW * (rows.length - 1)), 0, rows.length - 1))
    setMouseY(current => Math.abs(current - py) < 12 ? current : py)
  }

  const ord0 = rows.length ? rows[0].year * 12 + rows[0].month : 0
  const preco = { casas: isMom ? 3 : 1, mult: isMom ? 100 : 1, fmt: v => fmt(v * (isMom ? 100 : 1), { decimals: 1 }) + (isMom ? '%' : ''), y: yPrice, valorEm: py => priceMax - (py - pad.t) / innerH * (priceMax - priceMin) }
  const escalaNotas = notas && escalaContinua({
    linhas: rows, foco: null, area: [pad.l, pad.t, W - pad.r, H - pad.b], W, H, fixo: true,
    campos: [{ key: newField, label: 'Novo', color: BLUE }, { key: usedField, label: 'Usado', color: RED }, !isMom && { key: 'used_new_spread', label: 'Spread', color: GRAY, eixo: 1 }].filter(Boolean),
    t: r => r.year * 12 + r.month, xDe: t => x(t - ord0), tEm: px => ord0 + (px - pad.l) / innerW * (rows.length - 1),
    eixos: isMom ? [{ ...preco, un: '%MoM' }] : [
      { ...preco, un: 'Base 100', lado: 'e' },
      { chave: 'spread', un: '%', casas: 3, mult: 100, fmt: v => fmt(v * 100, { decimals: 1 }) + '%', y: ySpread, valorEm: py => spreadMax - (py - pad.t) / innerH * (spreadMax - spreadMin) },
    ],
  })

  return <div className="rental-chart-wrap">
    <svg {...cursor.svg(rows.length > 0)} data-area={`${pad.l} ${pad.t} ${W - pad.r} ${H - pad.b}`} className="chart-svg rental-chart" viewBox={`0 0 ${W} ${H}`} role="img"
      aria-label="Preço de automóveis novos e usados e spread usado sobre novo"
      onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
      {priceTicks.map((v, i) => {
        const yy = yPrice(v)
        return <g key={v}><line x1={pad.l} x2={W-pad.r} y1={yy} y2={yy} data-y={v} className="rental-grid"/><text data-y={v} x={isMom ? W-pad.r+8 : pad.l-8} y={yy+4} textAnchor={isMom ? 'start' : 'end'} className="rental-axis">{isMom ? rotuloEixo(priceTicks.map(t => t*100), '%')(v*100) : rotuloEixo(priceTicks)(v)}</text>{!isMom && <text data-y={spreadTicks[i]} data-eixo="d" x={W-pad.r+8} y={yy+4} className="rental-axis">{rotuloEixo(spreadTicks.map(t => Math.round(t*100)), '%')(Math.round(spreadTicks[i]*100))}</text>}</g>
      })}
      <line x1={pad.l} x2={W-pad.r} y1={H-pad.b} y2={H-pad.b} className="rental-axis-line"/>
      {(ehCelular() ? rarear(yearTicks, innerW, 44) : yearTicks).map(r => <g key={`${r.year}-${r.i}`}>
        <line x1={x(r.i)} x2={x(r.i)} y1={H-pad.b} y2={H-pad.b+5} data-x={r.year} className="rental-axis-line"/>
        <text x={x(r.i)} data-x={r.year} y={H-18} textAnchor="middle" className="rental-axis">{String(r.year).slice(-2)}</text>
      </g>)}
      {!isMom && <path data-eixo="d" d={areaPath} fill="color-mix(in srgb, var(--fg-dim) 14%, transparent)"/>}
      {!isMom && <path data-eixo="d" d={spreadPath} fill="none" stroke={GRAY} strokeWidth="1.5"/>}
      {isMom && <line x1={pad.l} x2={W-pad.r} y1={yPrice(0)} y2={yPrice(0)} className="rental-zero-line"/>}
      <path d={pathFor(rows, newField, x, yPrice)} fill="none" stroke={BLUE} strokeWidth="2.5"/>
      <path d={pathFor(rows, usedField, x, yPrice)} fill="none" stroke={RED} strokeWidth="2.5"/>
      {notas && <Notas graf={notas} escala={escalaNotas}/>}
      <g className="ms-cursor"><Cursor de={cursor}>{(hover, mouseY) => rows[hover] && <>
        <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={H-pad.b} className="rental-crosshair"/>
        {rows[hover][newField] != null && <circle cx={x(hover)} cy={yPrice(rows[hover][newField])} r="4" fill={BLUE}/>}
        {rows[hover][usedField] != null && <circle cx={x(hover)} cy={yPrice(rows[hover][usedField])} r="4" fill={RED}/>}
      </>}</Cursor></g>
    </svg>
    {notas && <Lapis graf={notas} escala={escalaNotas}/>}
    <Cursor de={cursor}>{(hover, mouseY) => rows[hover] && (() => {
      const row = rows[hover]
      const xPos = x(hover)
      const isRight = xPos > W * .68
      return <div className="hover-card" style={{
        left: `${(xPos / W * 100).toFixed(1)}%`,
        top: Math.max(10, Math.min(H - 150, mouseY - 40)),
        transform: isRight ? 'translateX(calc(-100% - 16px))' : 'translateX(16px)',
      }}>
        <div className="hover-month">{MONTHS[row.month-1]}/{row.year}</div>
        <div className="hover-rows">
          <div className="hover-row"><span className="hover-year" style={{color:BLUE}}>Novo</span><span className="hover-val" data-v={row[newField] == null ? undefined : row[newField] * (isMom ? 100 : 1)}>{row[newField] == null ? '—' : `${fmt(row[newField] * (isMom ? 100 : 1),{decimals:1})}${isMom ? '%' : ''}`}</span></div>
          <div className="hover-row"><span className="hover-year" style={{color:RED}}>Usado ajustado</span><span className="hover-val" data-v={row[usedField] == null ? undefined : row[usedField] * (isMom ? 100 : 1)}>{row[usedField] == null ? '—' : `${fmt(row[usedField] * (isMom ? 100 : 1),{decimals:1})}${isMom ? '%' : ''}`}</span></div>
          {!isMom && <div className="hover-row"><span className="hover-year" style={{color:GRAY}}>Spread</span><span className="hover-val" data-v={row.used_new_spread == null ? undefined : row.used_new_spread * 100}>{row.used_new_spread == null ? '—' : `${fmt(row.used_new_spread*100,{decimals:1})}%`}</span></div>}
        </div>
      </div>
    })()}</Cursor>
  </div>
}

function RentalCarPrices({ data }) {
  const rows = data.rental_car_prices || []
  const [range, setRange] = React.useState('Todos')
  const [mode, setMode] = React.useState('base100')
  if (!rows.length) return <main className="main"><section className="card card-full"><div className="card-head"><div><div className="card-eyebrow">Carros</div><h3 className="card-title">Preços e Spreads</h3><div className="rental-empty">Atualize a planilha CarRental.xlsm para visualizar o gráfico.</div></div></div></section></main>
  const latest = rows.at(-1)
  const latestMom = [...rows].reverse().find(row => row.new_price_mom != null || row.used_price_mom != null)
  const displayRow = mode === 'mom' ? (latestMom || latest) : latest
  const displayValue = value => value == null ? '—' : fmt(value * (mode === 'mom' ? 100 : 1), {decimals:1}) + (mode === 'mom' ? '%' : '')
  const yearsByRange = { '3a': 3, '5a': 5, '10a': 10 }
  const visibleRows = range === 'Todos'
    ? rows
    : rows.filter(row => row.year >= latest.year - yearsByRange[range] + 1)
  return <main className="main">
    <section className="card card-full" data-card-id="card-rental-car-prices">
      <div className="card-head">
        <div>
          <div className="card-eyebrow">Cálculo Próprio · IPCA Mensal</div>
          <h3 className="card-title">Preços e Spreads</h3>
          <div className="rental-latest">
            <span className="rental-latest-item" style={{color:BLUE}}><b>{displayValue(mode === 'mom' ? displayRow.new_price_mom : displayRow.new_price_index)}</b><small>Novo</small></span>
            <span className="rental-latest-item" style={{color:RED}}><b>{displayValue(mode === 'mom' ? displayRow.used_price_mom : displayRow.used_price_index)}</b><small>Usado</small></span>
            <span className="card-unit">{mode === 'mom' ? '%MoM' : 'Base 100'}</span>
            <span className="card-date">{MONTHS[displayRow.month-1]}/{String(displayRow.year).slice(-2)}</span>
          </div>
        </div>
        <div className="card-controls">
          <div className="card-ctrl-row"><div className="year-seg">
            {['3a','5a','10a','Todos'].map(option => <button key={option} className={`year-seg-btn ${range === option ? 'is-on' : ''}`} onClick={() => setRange(option)}>{option}</button>)}
          </div></div>
          <div className="card-ctrl-row"><div className="seg">
            <button className={`seg-btn ${mode === 'base100' ? 'is-on' : ''}`} onClick={() => setMode('base100')}>Base 100</button>
            <button className={`seg-btn ${mode === 'mom' ? 'is-on' : ''}`} onClick={() => setMode('mom')}>%MoM</button>
          </div></div>
        </div>
      </div>
      <RentalPriceChart rows={visibleRows} mode={mode} notas="card-rental-car-prices"/>
      <div className="ciclo-legend">
        <span className="legend-year" style={{padding:'2px 6px'}}><span className="legend-line" style={{background:BLUE}}/>Automóvel novo</span>
        <span className="legend-year" style={{padding:'2px 6px'}}><span className="legend-line" style={{background:RED}}/>Automóvel usado ajustado</span>
        {mode === 'base100' && <span className="legend-year" style={{padding:'2px 6px'}}><span className="legend-line" style={{background:GRAY}}/>Spread usado / novo</span>}
      </div>
    </section>
  </main>
}

const RENTAL_PEERS = [
  { key: 'localiza', label: 'Localiza', color: 'rgb(120 222 31)' },
  { key: 'movida',   label: 'Movida',   color: 'rgb(255 80 0)' },
  { key: 'vamos',    label: 'Vamos',    color: 'rgb(33 64 154)' },
]

const ChevronDown = () => <svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{opacity:.5,marginLeft:4}}><path d="M2 4l4 4 4-4"/></svg>

function PeerDropdown({ label, children }) {
  const [open, setOpen] = React.useState(false)
  const ref = React.useRef(null)
  React.useEffect(() => {
    if (!open) return
    const close = e => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])
  return <div className="weg-dd" ref={ref}>
    <button className={`weg-dd-btn ${open ? 'is-open' : ''}`} onClick={() => setOpen(v => !v)}><span>{label}</span><ChevronDown/></button>
    {open && <div className="weg-dd-panel" style={{width:190}}>{children}</div>}
  </div>
}

const PEER_METRICS = {
  price: {
    suffix: '', rebase: true, cardId: 'card-rental-peers', chartId: 'rental-price',
    title: 'Peers · Comparação de Preço', eyebrow: 'Bloomberg · Preço das ações · Base 100 (início da janela)',
  },
  pe: {
    suffix: '_pe', rebase: false, cardId: 'card-rental-peers-pe', chartId: 'rental-pe',
    title: 'Peers · Comparação de P/E', eyebrow: 'Bloomberg · Múltiplo Preço/Lucro (P/E) Forward 12M',
  },
}

function RentalPeersCard({ data, metric }) {
  const config = PEER_METRICS[metric]
  const allRows = data.rental_peers || []
  const [range, setRange] = React.useState('5')
  const [chartStyle, setChartStyle] = React.useState('line')
  const [selected, setSelected] = React.useState(() => new Set(RENTAL_PEERS.map(p => p.key)))
  const [pinnedKey, setPinnedKey] = React.useState(null)
  const [zoom, setZoom] = React.useState(null)
  const tOf = r => r.year + (r.month - 1) / 12 + (r.day - .5) / 365.25

  const filtered = React.useMemo(() => {
    if (!allRows.length) return []
    if (zoom) return allRows.filter(r => { const t = tOf(r); return t >= zoom.t0 && t <= zoom.t1 })
    if (range === 'all') return allRows
    const last = allRows.at(-1)
    const cutOrd = last.year * 12 + last.month - Number(range) * 12
    return allRows.filter(r => r.year * 12 + r.month > cutOrd)
  }, [allRows, range, zoom])

  const rows = React.useMemo(() => {
    const firsts = {}
    return filtered.map(r => {
      const out = { year:r.year, month:r.month, day:r.day }
      for (const peer of RENTAL_PEERS) {
        const value = r[peer.key + config.suffix]
        if (value == null) continue
        if (config.rebase) {
          if (firsts[peer.key] == null && value !== 0) firsts[peer.key] = value
          if (firsts[peer.key] != null) out[peer.key] = value / firsts[peer.key] * 100
        } else out[peer.key] = value
      }
      return out
    })
  }, [filtered, config])

  const peers = RENTAL_PEERS.filter(p => selected.has(p.key))
  const togglePeer = key => setSelected(current => {
    const next = new Set(current)
    next.has(key) ? next.delete(key) : next.add(key)
    return next
  })
  const applyZoom = next => {
    const count = allRows.filter(r => { const t=tOf(r); return t>=next.t0 && t<=next.t1 }).length
    if (count >= 2) setZoom(next)
  }

  return <section className="card card-full" data-card-id={config.cardId}>
    <div className="card-head">
      <div><div className="card-eyebrow">{config.eyebrow}</div><h3 className="card-title">{config.title}</h3></div>
      <div className="card-controls">
        <div className="card-ctrl-row">
          <div className="year-seg">{[['3a','3'],['5a','5'],['10a','10'],['Todos','all']].map(([label,value]) => <button key={value} className={`year-seg-btn ${!zoom && range===value ? 'is-on' : ''}`} onClick={() => {setZoom(null);setRange(value)}}>{label}</button>)}</div>
          {zoom && <button className="seg-btn weg-zoom-reset" onClick={() => setZoom(null)}>Reset zoom</button>}
          <div className="seg">{[['line','Linha'],['area','Área']].map(([value,label]) => <button key={value} className={`seg-btn ${chartStyle===value ? 'is-on' : ''}`} onClick={() => setChartStyle(value)}>{label}</button>)}</div>
        </div>
        <div className="card-ctrl-row">
          <PeerDropdown label={`Empresas (${peers.length})`}>{RENTAL_PEERS.map(peer => <label key={peer.key} className="weg-dd-check"><input type="checkbox" checked={selected.has(peer.key)} onChange={() => togglePeer(peer.key)}/><span className="weg-dd-dot" style={{background:peer.color}}/><span>{peer.label}</span></label>)}</PeerDropdown>
        </div>
      </div>
    </div>
    <WegPeersChart marcas rows={rows} peers={peers} chartStyle={chartStyle} pinnedKey={pinnedKey} setPinnedKey={setPinnedKey} chartId={config.chartId} decimals={1} notas={config.cardId} unidade={config.rebase ? 'Base 100' : 'x'} onZoom={applyZoom} onResetZoom={() => setZoom(null)}>
    <BarraPeriodo linhas={allRows} vista={filtered} campo={(peers[0]?.key || 'localiza') + config.suffix} t={tOf}
      aoMudar={(t0, t1) => setZoom({ t0, t1 })} aoLimpar={() => setZoom(null)}/>
    </WegPeersChart>
  </section>
}

function RentalPeers({ data }) {
  if (!(data.rental_peers || []).length) return <main className="main"><section className="card card-full"><div className="card-head"><div><div className="card-eyebrow">Rental · Peers</div><h3 className="card-title">Sem dados de peers</h3><div className="rental-empty">Atualize a planilha CarRental.xlsm para carregar Localiza, Movida e Vamos.</div></div></div></section></main>
  return <main className="main"><RentalPeersCard data={data} metric="price"/><RentalPeersCard data={data} metric="pe"/></main>
}

export function RentalTab({ data, tab }) {
  return tab === 'peers' ? <RentalPeers data={data}/> : <RentalCarPrices data={data}/>
}
