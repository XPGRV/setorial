import { BarraPeriodo } from './barra-periodo.jsx'
import { ehCelular, rarear } from './tamanho-grafico.js'
import { Lapis, Notas, escalaContinua } from './notas-grafico.jsx'
import React from 'react'
import { Cursor, useAltura, useCursor } from './cursor.jsx'
import { useFadeOut, fmt, MARGEM, rotuloEixo } from './data-utils.jsx'

// ContinuousChart — série contínua (não sazonal) com controles simplificados

const MONTHS_PT_ABR = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];

function niceYTicks(dataMin, dataMax, count = 5) {
  const range = dataMax - dataMin || 1;
  const rough = range / (count - 1);
  const mag   = Math.pow(10, Math.floor(Math.log10(rough)));
  const norm  = rough / mag;
  const step  = norm < 1.5 ? mag : norm < 3.5 ? 2 * mag : norm < 7.5 ? 5 * mag : 10 * mag;
  const lo    = Math.floor(dataMin / step) * step;
  const hi    = Math.ceil(dataMax / step) * step;
  const ticks = [];
  for (let v = lo; v <= hi + step * 1e-9; v = Math.round((v + step) * 1e10) / 1e10) ticks.push(v);
  return { ticks, lo, hi };
}


// Média móvel de 12 meses — calculada a partir da série completa (antes de
// qualquer corte por range/zoom), assim a MM já vem pronta em qualquer janela
// visível. Anexa o valor em outKey; fica null enquanto não há 12 meses.
export function computeMM12(rows, field, outKey = 'mm12') {
  return rows.map((r, i) => {
    if (i < 11) return { ...r, [outKey]: null };
    let sum = 0;
    for (let j = i - 11; j <= i; j++) sum += rows[j][field] ?? 0;
    return { ...r, [outKey]: sum / 12 };
  });
}

export function computeMovingAverage(rows, field, windowSize, outKey = `mm${windowSize}`) {
  return rows.map((r, i) => {
    if (i < windowSize - 1) return { ...r, [outKey]: null };
    let sum = 0;
    for (let j = i - windowSize + 1; j <= i; j++) sum += rows[j][field] ?? 0;
    return { ...r, [outKey]: sum / windowSize };
  });
}

function filterByRangeYears(rows, field, rangeYears) {
  const valid = rows.filter(r => r[field] != null);
  if (!valid.length || rangeYears === 'all') return valid;
  const last = valid[valid.length - 1];
  const cutOrd = last.year * 12 + last.month - 1 - rangeYears * 12;
  return valid.filter(r => r.year * 12 + r.month - 1 > cutOrd);
}

function ContinuousChart({ rows, field, accent, unit = '', decimals = 1, height = 260, notas = null, events = [], showEvents = true, chartStyle = 'line', zeroBaseline = false, highlightZero = false, endPaddingMonths = 0, bottomPadding = 32, connectGaps = false, onZoom, onResetZoom, mmField = null, showMM = false, mmLabel = 'MM12M', mmColor = 'oklch(0.78 0.16 70)', seriesLabel = 'Valor', quarterMarkers = false, quarterMarkerField = null, quarterMarkerColor = 'oklch(0.68 0.22 25)', yMaxOverride = null, children }) {
  const cursor = useCursor();
  const reactId = React.useId().replace(/[^a-z0-9-]/gi, '');
  const svgRef = React.useRef(null);
  const setHovered = cursor.definir;
  const [svgW, setSvgW] = React.useState(760);
  const dragRef = React.useRef(null);
  const selRef = React.useRef(null);

  React.useLayoutEffect(() => {
    if (!svgRef.current) return;
    const initial = Math.floor(svgRef.current.getBoundingClientRect().width);
    if (initial > 0) setSvgW(initial);
    const obs = new ResizeObserver(([e]) => {
      const w = Math.floor(e.contentRect.width);
      if (w > 0) setSvgW(prev => Math.abs(w - prev) > 2 ? w : prev);
    });
    obs.observe(svgRef.current);
    return () => obs.disconnect();
  }, []);

  const { shouldRender: showAreaRender, isLeaving: areaLeaving } = useFadeOut(chartStyle === 'area', 450);
  const showMMLine = showMM && !!mmField;
  const { shouldRender: showMMRender, isLeaving: mmLeaving } = useFadeOut(showMMLine, 500);

  const W = svgW, H = useAltura(height, cursor);
  const padL = ehCelular() ? 8 : MARGEM.esq, padR = MARGEM.dir, padT = 14, padB = bottomPadding;
  const chartW = W - padL - padR;
  const chartH = H - padT - padB;

  const valid = React.useMemo(() => rows.filter(r => r[field] != null), [rows, field]);

  if (!valid.length) {
    return (
      <div style={{height, display:'flex', alignItems:'center', justifyContent:'center', color:'var(--fg-dim)', fontSize:13}}>
        Sem dados
      </div>
    );
  }

  const vals   = valid.map(r => r[field]);
  if (showMMRender) for (const r of valid) { if (r[mmField] != null) vals.push(r[mmField]); }
  const markerField = quarterMarkerField || mmField || field;
  if (quarterMarkers) for (const r of valid) { if (r[markerField] != null) vals.push(r[markerField]); }
  const minV   = Math.min(...vals);
  const maxV   = Math.max(...vals);
  const yTickInfo = niceYTicks(minV, yMaxOverride ?? maxV);
  const yMin = yTickInfo.lo;
  const yMax = yMaxOverride ?? yTickInfo.hi;
  const yTicks = yTickInfo.ticks.filter(v => v <= yMax + 1e-9);

  const firstOrd  = valid[0].year * 12 + valid[0].month - 1;
  const lastOrd   = valid[valid.length - 1].year * 12 + valid[valid.length - 1].month - 1;
  const domainLastOrd = lastOrd + endPaddingMonths;
  const totalMons = domainLastOrd - firstOrd || 1;

  const xOf = row => padL + ((row.year * 12 + row.month - 1 - firstOrd) / totalMons) * chartW;
  const yOf = v   => padT + chartH - ((v - yMin) / (yMax - yMin)) * chartH;
  const clampX = px => Math.max(padL, Math.min(padL + chartW, px));
  const ordAtX = px => firstOrd + ((clampX(px) - padL) / chartW) * totalMons;

  // X ticks: 3a/5a → a cada 6 meses; 10a/Todos → a cada 12 meses
  const xOf_ord = ord => padL + ((ord - firstOrd) / totalMons) * chartW;
  const stepMons = totalMons <= 72 ? 6 : 12;
  const xTicks = [];
  const tickStart = Math.ceil(firstOrd / stepMons) * stepMons;
  for (let ord = tickStart; ord <= lastOrd; ord += stepMons) {
    const yr = Math.floor(ord / 12);
    const mo = (ord % 12) + 1;
    const label = stepMons === 6
      ? `${MONTHS_PT_ABR[mo - 1]}/${String(yr).slice(-2)}`
      : String(yr);
    xTicks.push({ v: ord, x: xOf_ord(ord), label });
  }

  // Some sources are sparse monthly series. For those, connect valid points
  // like MultiContinuousChart instead of making isolated one-point fragments.
  const segments = connectGaps ? [valid] : (() => {
    const out = [];
    let seg = [valid[0]];
    for (let i = 1; i < valid.length; i++) {
      const gap = valid[i].year * 12 + valid[i].month - (valid[i-1].year * 12 + valid[i-1].month);
      if (gap > 2) { out.push(seg); seg = [valid[i]]; }
      else seg.push(valid[i]);
    }
    out.push(seg);
    return out;
  })();

  const linePath = segments
    .map(s => 'M' + s.map(r => `${xOf(r).toFixed(1)},${yOf(r[field]).toFixed(1)}`).join('L'))
    .join('');

  const mmValid = showMMRender ? valid.filter(r => r[mmField] != null) : [];
  const mmPath  = mmValid.length
    ? 'M' + mmValid.map(r => `${xOf(r).toFixed(1)},${yOf(r[mmField]).toFixed(1)}`).join('L')
    : '';

  const zeroY       = yOf(0);
  const zeroInChart = zeroY >= padT && zeroY <= padT + chartH;
  const baseY       = (zeroBaseline && zeroInChart) ? zeroY : padT + chartH;
  const areaPath    = segments.map(s => {
    const pts = s.map(r => `${xOf(r).toFixed(1)},${yOf(r[field]).toFixed(1)}`);
    const x0  = xOf(s[0]).toFixed(1);
    const xN  = xOf(s[s.length - 1]).toFixed(1);
    return `M${pts.join('L')}L${xN},${baseY.toFixed(1)}L${x0},${baseY.toFixed(1)}Z`;
  }).join(' ');

  // Hover + brush zoom
  const pxOf = e => {
    const rect = svgRef.current.getBoundingClientRect();
    return {
      px: (e.clientX - rect.left) * (W / rect.width),
      py: (e.clientY - rect.top) * (H / rect.height),
    };
  };
  const drawRect = (x0, x1) => {
    const el = selRef.current; if (!el) return;
    const x = Math.min(x0, x1), w = Math.abs(x1 - x0);
    el.setAttribute('x', x);
    el.setAttribute('width', w);
    el.style.visibility = w > 1 ? 'visible' : 'hidden';
  };
  const hideRect = () => { if (selRef.current) selRef.current.style.visibility = 'hidden'; };

  const onMouseMove = (e) => {
    if (!svgRef.current) return;
    const { px, py } = pxOf(e);
    if (dragRef.current != null) {
      drawRect(dragRef.current, clampX(px));
    }
    const ord = ordAtX(px);
    let best = null, bestD = Infinity;
    for (const r of valid) {
      const d = Math.abs(r.year * 12 + r.month - 1 - ord);
      if (d < bestD) { bestD = d; best = r; }
    }
    if (best) {
      setHovered(prev => prev && prev.row === best && Math.abs(prev.mouseY - py) < 16
        ? prev
        : { x: xOf(best), y: yOf(best[field]), row: best, mouseY: py });
    }
  };
  const onMouseDown = e => {
    if (e.button !== 0 || !onZoom || !svgRef.current) return;
    const { px } = pxOf(e);
    dragRef.current = clampX(px);
    drawRect(dragRef.current, dragRef.current);
  };
  const onMouseUp = e => {
    const start = dragRef.current;
    if (start == null) return;
    dragRef.current = null;
    hideRect();
    const end = clampX(pxOf(e).px);
    if (Math.abs(end - start) >= 6 && onZoom) {
      onZoom({ o0: ordAtX(Math.min(start, end)), o1: ordAtX(Math.max(start, end)) });
    }
  };
  const onMouseLeave = () => {
    dragRef.current = null;
    hideRect();
    setHovered(null);
  };

  // Visible events
  const visEvts = showEvents
    ? events.filter(ev => { const o = ev.year * 12 + ev.month - 1; return o >= firstOrd && o <= lastOrd; })
    : [];

  const fmt = v => v == null ? '—' : Number(v).toLocaleString('pt-BR', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  const clipId = `cc-clip-${field}-${reactId}`;
  const gradId = `cc-grad-${field}-${reactId}`;

  // Mês trimestral com marcador (bolinha vermelha) sob o cursor: usado para
  // destacar o MM3M como proxy da receita da WEG na legenda e no tooltip.
  const ehTrimestre = hovered => !!(hovered && quarterMarkers
    && [3, 6, 9, 12].includes(hovered.row.month)
    && hovered.row[markerField] != null);

  const escalaNotas = notas && escalaContinua({
    linhas: valid, foco: null, area: [padL, padT, W - padR, H - padB], W, H, un: unit, casas: decimals, fmt,
    campos: [{ key: field, label: seriesLabel, color: accent }, showMMLine && { key: mmField, label: mmLabel, color: mmColor }].filter(Boolean),
    t: r => r.year * 12 + r.month - 1, xDe: xOf_ord, tEm: ordAtX,
    y: yOf, valorEm: py => yMin + (1 - (py - padT) / chartH) * (yMax - yMin),
  });

  return (
    <div style={{position:'relative', animation:'rx-fade-in 0.5s ease-out'}}>
      <svg {...cursor.svg(true)} data-area={`${padL} ${padT} ${W - padR} ${H - padB}`} ref={svgRef} className="chart-svg" width="100%" height={H}
        style={{display:'block', overflow:'visible'}}
        onMouseDown={onMouseDown} onMouseMove={onMouseMove} onMouseUp={onMouseUp}
        onMouseLeave={onMouseLeave} onDoubleClick={() => onResetZoom && onResetZoom()}>
        <defs>
          <clipPath id={clipId}>
            <rect x={padL} y={padT - 1} width={chartW} height={chartH + 2}/>
          </clipPath>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%"   stopColor={accent} stopOpacity={0.22}/>
            <stop offset="100%" stopColor={accent} stopOpacity={0.01}/>
          </linearGradient>
        </defs>

        {/* Grid + Y labels */}
        {yTicks.map((v, i) => (
          <g key={i}>
            <line x1={padL} x2={W - padR} y1={yOf(v)} y2={yOf(v)} data-y={v}
              className="grid-line" style={{opacity: i === 0 ? 0 : 0.6}}
            />
            <text x={W - padR + 8} y={yOf(v)} data-y={v} className="tick-label" textAnchor="start" dominantBaseline="middle">
              {rotuloEixo(yTicks)(v)}
            </text>
          </g>
        ))}

        {/* Axis baseline */}
        <line x1={padL} x2={W - padR} y1={padT + chartH} y2={padT + chartH} stroke="var(--border)" strokeWidth={1}/>

        {/* Zero line highlight */}
        {highlightZero && zeroInChart && (
          <line x1={padL} x2={W - padR} y1={zeroY} y2={zeroY}
            stroke="var(--fg-dim)" strokeWidth={1.5} opacity={0.55}
            clipPath={`url(#${clipId})`}/>
        )}

        {/* X labels */}
        {(ehCelular() ? rarear(xTicks, chartW, 48) : xTicks).map((t, i) => (
          <g key={i}>
            <line x1={t.x} x2={t.x} data-x={t.v} y1={padT + chartH} y2={padT + chartH + 4} stroke="var(--fg-dim)" strokeWidth={0.5}/>
            <text x={t.x} data-x={t.v} y={padT + chartH + 14} textAnchor="middle" fontSize={12} fill="var(--fg-dim)">{t.label}</text>
          </g>
        ))}

        {/* Events */}
        {visEvts.map((ev, i) => {
          const ex = padL + ((ev.year * 12 + ev.month - 1 - firstOrd) / totalMons) * chartW;
          return (
            <line key={i} x1={ex} x2={ex} y1={padT} y2={padT + chartH}
              stroke="var(--fg-dim)" strokeWidth={0.8} strokeDasharray="3 2" opacity={0.45}
              clipPath={`url(#${clipId})`}/>
          );
        })}

        {/* Area */}
        {showAreaRender && (
          <path d={areaPath} fill={`url(#${gradId})`} clipPath={`url(#${clipId})`}
            className={`rx-area${areaLeaving ? ' rx-area-leaving' : ''}`}/>
        )}

        {/* Line */}
        {chartStyle !== 'bars' && (
          <path d={linePath} fill="none" stroke={accent} strokeWidth={2} strokeLinejoin="round"
            clipPath={`url(#${clipId})`}/>
        )}

        {/* Bars */}
        {chartStyle === 'bars' && (() => {
          const bw = Math.max(1, chartW / totalMons - 0.5);
          return valid.map((r, i) => {
            const bx = xOf(r) - bw / 2;
            const by = yOf(r[field]);
            return <rect key={i} x={bx} y={by} width={bw} height={(padT + chartH) - by}
              fill={accent} opacity={0.75} clipPath={`url(#${clipId})`}/>;
          });
        })()}

        {/* Média móvel 12 meses — tracejada. Reaproveita o par de classes
            rx-stat-mean/rx-stat-leaving (mesmo usado pela linha de média
            histórica em beef-us-tab/seasonal-chart/etc): reveal e retract
            via clip-path, então o dasharray nunca é tocado — entra e sai
            "desenhando" dos dois lados sem perder o padrão tracejado. */}
        {showMMRender && mmPath && (
          <g clipPath={`url(#${clipId})`}>
            <path d={mmPath} fill="none" stroke={mmColor} strokeWidth={2}
              strokeDasharray="7 5" strokeLinejoin="round" strokeLinecap="round"
              className={`rx-stat-mean${mmLeaving ? ' rx-stat-leaving' : ''}`}/>
          </g>
        )}

        {quarterMarkers && (
          <g clipPath={`url(#${clipId})`}>
            {valid.filter(r => [3, 6, 9, 12].includes(r.month) && r[markerField] != null).map(r => (
              <g key={`${r.year}-${r.month}`}>
                <circle cx={xOf(r)} cy={yOf(r[markerField])} r={8}
                  fill={quarterMarkerColor} fillOpacity="0.16"/>
                <circle cx={xOf(r)} cy={yOf(r[markerField])} r={4}
                  fill={quarterMarkerColor} stroke="var(--bg-panel)" strokeWidth="1.5"/>
              </g>
            ))}
          </g>
        )}

        <rect ref={selRef} x={padL} y={padT} width={0} height={chartH}
          fill="var(--accent)" fillOpacity="0.12" stroke="var(--accent)"
          strokeOpacity="0.5" strokeWidth="1" pointerEvents="none"
          style={{ visibility: 'hidden' }}/>

        {/* Hover crosshair */}
        {notas && <Notas graf={notas} escala={escalaNotas}/>}
        <g className="ms-cursor"><Cursor de={cursor}>{hovered => hovered && (
          <g>
            <line x1={hovered.x} x2={hovered.x} y1={padT} y2={padT + chartH}
              stroke="var(--fg)" strokeOpacity={0.2} strokeWidth={1}/>
            <circle cx={hovered.x} cy={hovered.y} r={4} fill="var(--bg-panel)"
              stroke={accent} strokeWidth={2} className="rx-no-anim"/>
          </g>
        )}</Cursor></g>
      </svg>
      {notas && <Lapis graf={notas} escala={escalaNotas}/>}

      {/* Tooltip — mesmo estilo do SeasonalChart */}
      <Cursor de={cursor}>{hovered => { const hoverIsQuarter = ehTrimestre(hovered); return hovered && (() => {
        const r = hovered.row;
        const TW = 170;
        const rawLeft = hovered.x > svgW * 0.65 ? hovered.x - TW - 16 : hovered.x + 16;
        const style = {
          left: Math.max(4, Math.min(svgW - TW - 4, rawLeft)),
          top: Math.max(10, Math.min(H - 120, hovered.mouseY - 40)),
        };
        return (
          <div className="hover-card" style={style}>
            <div className="hover-month">{MONTHS_PT_ABR[r.month - 1]}/{r.year}</div>
            <div className="hover-rows">
              <div className="hover-row">
                {mmField && <span className="hover-year" style={{color: accent}}>Total</span>}
                <span className="hover-val" data-v={r[field]}>{fmt(r[field])}<span className="hover-unit"> {unit}</span></span>
              </div>
              {showMMRender && r[mmField] != null && (
                <div className="hover-row hover-stat">
                  <span className="hover-year" style={{color: hoverIsQuarter ? quarterMarkerColor : mmColor}}>{mmLabel}</span>
                  <span className="hover-val" data-v={r[mmField]}>{fmt(r[mmField])}<span className="hover-unit"> {unit}</span></span>
                </div>
              )}
              {hoverIsQuarter && (
                <div className="hover-row" style={{ color: quarterMarkerColor, fontSize: '10px' }}>
                  ≈ proxy da média trimestral WEG
                </div>
              )}
            </div>
          </div>
        );
      })() }}</Cursor>

      {children}
      <Cursor de={cursor}>{hovered => { const hoverIsQuarter = ehTrimestre(hovered); return (
        <div className="ciclo-legend">
          <span className="legend-year" style={{padding:'2px 6px'}}>
            <span className="legend-line" style={{background: accent}}/>
            {seriesLabel}
          </span>
          {showMMRender && <span className="legend-year" style={{ padding: '2px 6px', ...(hoverIsQuarter && { color: quarterMarkerColor, fontWeight: 600 }) }}>
            <span className="legend-line" style={{background: hoverIsQuarter ? quarterMarkerColor : mmColor}}/>
            {mmLabel}
            {hoverIsQuarter && <span style={{ color: quarterMarkerColor }}> · ≈ proxy da média trimestral WEG</span>}
          </span>}
        </div>
      ) }}</Cursor>
    </div>
  );
}

// ── ContinuousCard ────────────────────────────────────────────────────────────
function ContinuousCard({ cardId, title, sub, accent, data, dataset, field, unit = '', decimals = 1, height = 260, events: eventsProp, footerNote, rebaseBase100 = false, enableZoom = false, enableMM = false, mmDefaultOn = false, seriesLabel = 'Valor', yMaxWhenAll = null }) {
  const [range, setRange]           = React.useState('5');
  const [chartStyle, setChartStyle] = React.useState('area');
  const [zoom, setZoom]             = React.useState(null);
  const [showMM, setShowMM]         = React.useState(mmDefaultOn);

  const eventsData = []; // eventos desativados neste gráfico
  // MM12M calculada sobre a série completa (antes do corte por range/zoom),
  // assim ela já vem pronta em qualquer janela. Não combinar com rebaseBase100
  // (a MM seria calculada sobre os valores brutos, não rebaseados).
  const allRows = React.useMemo(() => {
    const base = data[dataset] || [];
    return enableMM ? computeMM12(base, field, 'mm12') : base;
  }, [data, dataset, field, enableMM]);

  const ordOf = r => r.year * 12 + r.month - 1;
  const rangeNum = range === 'all' ? 'all' : parseInt(range);
  const filteredRows = React.useMemo(() => {
    if (zoom) return allRows.filter(r => r[field] != null && ordOf(r) >= zoom.o0 && ordOf(r) <= zoom.o1);
    return filterByRangeYears(allRows, field, rangeNum);
  }, [allRows, field, rangeNum, zoom]);
  const rows = React.useMemo(() => {
    if (!rebaseBase100) return filteredRows;
    const base = filteredRows.find(r => r[field] != null && r[field] !== 0)?.[field];
    if (base == null) return filteredRows;
    return filteredRows.map(r => ({
      ...r,
      [field]: r[field] == null ? null : (r[field] / base) * 100,
    }));
  }, [filteredRows, field, rebaseBase100]);

  const applyZoom = z => {
    if (!enableZoom) return;
    let count = 0;
    for (const r of allRows) {
      const o = ordOf(r);
      if (r[field] != null && o >= z.o0 && o <= z.o1) count++;
      if (count >= 2) break;
    }
    if (count >= 2) setZoom(z);
  };

  // Latest value header stats
  const lastRow  = rows[rows.length - 1] || null;
  const prevRow  = rows.length >= 2 ? rows[rows.length - 2] : null;
  const yoyRow   = lastRow ? [...rows].reverse().find(r => r.year === lastRow.year - 1 && r.month === lastRow.month) : null;
  const pct = (a, b) => (a == null || b == null || b === 0) ? null : (a - b) / Math.abs(b);
  const mom  = pct(lastRow?.[field], prevRow?.[field]);
  const yoy  = pct(lastRow?.[field], yoyRow?.[field]);
  const fmtPct = v => v == null ? '—' : (v >= 0 ? '+' : '') + (v * 100).toFixed(1).replace('.', ',') + '%';
  const fmtVal = v => v == null ? '—' : fmt(v, { decimals });

  return (
    <section className="card card-full" data-card-id={cardId}>
      <div className="card-head">
        <div>
          <div className="card-eyebrow">{sub}</div>
          <h3 className="card-title">{title}</h3>
          <div className="card-price">
            <span className="card-value">{fmtVal(lastRow?.[field])}</span>
            <span className="card-unit">{unit}</span>
            <span className={`card-delta ${mom == null ? '' : mom >= 0 ? 'is-up' : 'is-down'}`}>
              {fmtPct(mom)}<span className="card-delta-label"> MoM</span>
            </span>
            <span className={`card-delta ${yoy == null ? '' : yoy >= 0 ? 'is-up' : 'is-down'}`}>
              {fmtPct(yoy)}<span className="card-delta-label"> YoY</span>
            </span>
          </div>
        </div>

        {/* Controles simplificados — sem Média+Faixa, sem Barras, sem Eventos, sem seleção individual de anos */}
        <div className="card-controls">
          <div className="card-ctrl-row">
            <div className="year-seg">
              {[['3a',3],['5a',5],['10a',10],['Todos','all']].map(([label, val]) => (
                <button key={label}
                  className={`year-seg-btn ${!zoom && range === String(val) ? 'is-on' : ''}`}
                  onClick={() => { setZoom(null); setRange(String(val)); }}>
                  {label}
                </button>
              ))}
            </div>
            {zoom && (
              <button className="seg-btn weg-zoom-reset" onClick={() => setZoom(null)} title="Duplo-clique no gráfico também reseta">
                Reset zoom
              </button>
            )}
          </div>
          <div className="card-ctrl-row">
            <div className="seg">
              {[['line','Linha'],['area','Área']].map(([v, l]) => (
                <button key={v} className={`seg-btn ${chartStyle === v ? 'is-on' : ''}`}
                  onClick={() => setChartStyle(v)}>{l}</button>
              ))}
            </div>
            {enableMM && (
              <button className={`seg-btn weg-mm-toggle ${showMM ? 'is-on' : ''}`}
                onClick={() => setShowMM(v => !v)}
                title="Média móvel de 12 meses">MM12M</button>
            )}
          </div>
        </div>
      </div>

      <ContinuousChart
        rows={rows} field={field} accent={accent} notas={cardId}
        unit={unit} decimals={decimals} height={height}
        events={eventsData} showEvents={false}
        chartStyle={chartStyle}
        mmField={enableMM ? 'mm12' : null} showMM={enableMM && showMM} seriesLabel={seriesLabel}
        yMaxOverride={!zoom && range === 'all' ? yMaxWhenAll : null}
        onZoom={enableZoom ? applyZoom : undefined}
        onResetZoom={enableZoom ? () => setZoom(null) : undefined}
      >
      <BarraPeriodo linhas={allRows} vista={rows} campo={field} t={ordOf} ano={12}
        aoMudar={(a, b) => setZoom({ o0: Math.round(a), o1: Math.round(b) })} aoLimpar={() => setZoom(null)}/>
      </ContinuousChart>

      {footerNote && (
        <div style={{padding:'6px 0 4px', fontSize:11, color:'var(--fg-dim)', lineHeight:1.6}}>
          {footerNote}
        </div>
      )}
    </section>
  );
}



// ── MultiContinuousChart ──────────────────────────────────────────────────────
// Área de clique de uma série diária longa: não precisa de todos os pontos
const ralear = d => {
  const p = d.split(/(?=[ML])/)
  if (p.length < 1200) return d
  const k = Math.ceil(p.length / 500)
  return p.filter((q, i) => q[0] === 'M' || i % k === 0 || i === p.length - 1 || p[i + 1][0] === 'M').join('')
}

function MultiContinuousChart({ rows, fields, unit = '', decimals = 2, height = 260, chartId = 'mc', chartStyle = 'line', pinnedSeries, setPinnedSeries, highlightZero = false, zeroBaseline = false, domainStart = null, showDots = false, monthlyTicks = false, hiddenSeries = [], drawIn = true, onZoom = null, onResetZoom = null, notas = null }) {
  const cursor = useCursor();
  const svgRef = React.useRef(null);
  const setHovered = cursor.definir;
  const [svgW, setSvgW] = React.useState(760);
  const dragRef = React.useRef(null); // px inicial do arraste do brush (ou null)
  const selRef  = React.useRef(null); // <rect> da seleção, atualizado imperativamente
  const { shouldRender: showLabels, isLeaving: labelsLeaving } = useFadeOut(!!pinnedSeries, 150);
  const lastPinnedRef = React.useRef(pinnedSeries);
  if (pinnedSeries) lastPinnedRef.current = pinnedSeries;

  React.useLayoutEffect(() => {
    if (!svgRef.current) return;
    const initial = Math.floor(svgRef.current.getBoundingClientRect().width);
    if (initial > 0) setSvgW(initial);
    const obs = new ResizeObserver(([e]) => {
      const w = Math.floor(e.contentRect.width);
      if (w > 0) setSvgW(prev => Math.abs(w - prev) > 2 ? w : prev);
    });
    obs.observe(svgRef.current);
    return () => obs.disconnect();
  }, []);

  const W = svgW, H = useAltura(height, cursor);
  const padL = ehCelular() ? 8 : MARGEM.esq, padR = MARGEM.dir, padT = 14, padB = 32;
  const chartW = W - padL - padR;
  const chartH = H - padT - padB;

  const desenhos = React.useRef({}); // desenho pronto de cada série, enquanto a escala não muda
  const campos = fields.map(f => f.key).join();
  const valid = React.useMemo(
    () => rows.filter(r => fields.some(f => r[f.key] != null)),
    [rows, campos]
  );
  const allVals = React.useMemo(
    () => valid.flatMap(r => fields.map(f => r[f.key]).filter(v => v != null)),
    [valid, campos]
  );

  if (!valid.length || !allVals.length) {
    return (
      <div style={{height, display:'flex', alignItems:'center', justifyContent:'center', color:'var(--fg-dim)', fontSize:13}}>
        Sem dados
      </div>
    );
  }

  const minV = Math.min(...allVals);
  const maxV = Math.max(...allVals);
  // Curvas com marcadores grandes ganham folga, para a primeira e a última forma saírem inteiras
  const folga = showDots && fields.some(f => f.marker) ? 14 : 0;
  const folgaY = folga ? (maxV - minV) * 0.04 : 0;
  const { ticks: yTicks, lo: yMin, hi: yMax } = niceYTicks(minV - folgaY, maxV + folgaY);
  const x0 = padL + folga, larg = chartW - 2 * folga;

  const tOf = row => row.year + (row.month - 1) / 12 + ((row.day || 1) - 1) / 365.25;
  // domainStart estende o eixo X p/ antes do 1º ponto da série — usado p/
  // alinhar visualmente cards empilhados cujas séries começam em datas diferentes.
  const startRow = domainStart && tOf(domainStart) < tOf(valid[0]) ? domainStart : valid[0];
  const firstT = tOf(startRow);
  const lastT = tOf(valid[valid.length - 1]);
  const totalT = lastT - firstT || 1;
  const firstOrd  = startRow.year * 12 + startRow.month - 1;
  const lastOrd   = valid[valid.length - 1].year * 12 + valid[valid.length - 1].month - 1;

  const xOf     = row => x0 + ((tOf(row) - firstT) / totalT) * larg;
  const yOf     = v   => padT + chartH - ((v - yMin) / (yMax - yMin)) * chartH;
  const xOf_ord = ord => {
    const yr = Math.floor(ord / 12);
    const mo = (ord % 12) + 1;
    return x0 + ((yr + (mo - 1) / 12 - firstT) / totalT) * larg;
  };

  // Séries escondidas (ex: toggle "linhas passadas") ficam montadas com
  // opacity 0 — a transição de opacidade dos elementos faz o fade in/out.
  const isHidden    = key => hiddenSeries.includes(key);
  const lineOpacity = key => isHidden(key) ? 0 : pinnedSeries ? (pinnedSeries === key ? 1 : 0.15) : 1;
  const lineWidth   = key => pinnedSeries === key ? 2.5 : 2;

  // Baseline da área: no modo zeroBaseline (séries que oscilam entre + e −,
  // ex: desconto) a área fecha na linha do zero — mesmo conceito do gráfico
  // Poultry/Beef, que ancora área e fade na linha de referência.
  const zeroY       = yOf(0);
  const zeroInChart = zeroY >= padT && zeroY <= padT + chartH;
  const useZeroBase = zeroBaseline && zeroInChart;
  const areaBaseY   = useZeroBase ? zeroY : padT + chartH;
  const zeroPct     = ((zeroY - padT) / chartH * 100).toFixed(1);

  const spanMons = Math.max(1, Math.round(totalT * 12));
  const stepMons = spanMons <= 72 ? 6 : 12;
  const xTicks = [];
  if (monthlyTicks) {
    // Um tick por mês presente nos dados (curvas de futuros: cada contrato)
    const seen = new Set();
    for (const r of valid) {
      const key = `${r.year}-${r.month}`;
      if (seen.has(key)) continue;
      seen.add(key);
      // Contratos em meses seguidos: sem espaço para os dois nomes, fica o primeiro
      if (xTicks.length && xOf(r) - xTicks.at(-1).x < 42) continue;
      xTicks.push({ v: r.year * 12 + r.month - 1, x: xOf(r), label: `${MONTHS_PT_ABR[r.month - 1]}/${String(r.year).slice(-2)}` });
    }
  } else {
    const tickStart = Math.ceil(firstOrd / stepMons) * stepMons;
    for (let ord = tickStart; ord <= lastOrd; ord += stepMons) {
      const yr = Math.floor(ord / 12);
      const mo = (ord % 12) + 1;
      const label = stepMons === 6
        ? `${MONTHS_PT_ABR[mo - 1]}/${String(yr).slice(-2)}`
        : String(yr);
      const x = xOf_ord(ord);
      // Janela pode começar no meio do mês (zoom/range) — o tick do início
      // daquele mês cairia antes do eixo e vazaria pra fora do gráfico
      if (x < padL - 1 || x > padL + chartW + 1) continue;
      xTicks.push({ v: ord, x, label });
    }
  }

  // Séries diárias têm milhares de pontos: o desenho é montado uma vez por escala,
  // e não a cada movimento do mouse
  const escala = [chartW, chartH, padL, yMin, yMax, firstT, lastT, areaBaseY].join();
  if (desenhos.current.valid !== valid || desenhos.current.escala !== escala) desenhos.current = { valid, escala, series: {} };
  const desenho = key => desenhos.current.series[key] ||= (() => {
    let linha = '', inPath = false, x0 = null, x1 = null;
    for (const r of valid) {
      const v = r[key];
      if (v == null) { inPath = false; continue; }
      x1 = xOf(r).toFixed(1);
      if (x0 === null) x0 = x1;
      linha += (inPath ? 'L' : 'M') + x1 + ',' + yOf(v).toFixed(1); inPath = true;
    }
    if (!linha) return { linha, area: '', alvo: '' };
    const base = areaBaseY.toFixed(1);
    return { linha, area: `M${linha.slice(1).replace(/M/g, 'L')}L${x1},${base}L${x0},${base}Z`, alvo: ralear(linha) };
  })();

  // ── Brush zoom (mesmo mecanismo do WegPeersChart) ──────────────────────────
  const clampX = px => Math.max(padL, Math.min(padL + chartW, px));
  const tAtPx  = px => firstT + ((clampX(px) - x0) / larg) * totalT;
  // Atualiza o retângulo direto no DOM — sem setState, sem re-render, zero lag.
  const drawRect = (x0, x1) => {
    const el = selRef.current; if (!el) return;
    const x = Math.min(x0, x1), w = Math.abs(x1 - x0);
    el.setAttribute('x', x);
    el.setAttribute('width', w);
    el.style.visibility = w > 1 ? 'visible' : 'hidden';
  };
  const hideRect = () => { if (selRef.current) selRef.current.style.visibility = 'hidden'; };

  // O arraste é rastreado em listeners de window: sair do svg (tooltip na
  // frente, borda direita, soltar fora do card) não cancela mais o brush.
  const onMouseDown = e => {
    if (e.button !== 0 || !onZoom || !svgRef.current) return;
    e.preventDefault(); // evita seleção de texto durante o arraste
    const rect0 = svgRef.current.getBoundingClientRect();
    dragRef.current = clampX(e.clientX - rect0.left);
    drawRect(dragRef.current, dragRef.current);
    const move = ev => {
      if (!ev.isTrusted || dragRef.current == null || !svgRef.current) return;
      const rect = svgRef.current.getBoundingClientRect();
      drawRect(dragRef.current, clampX(ev.clientX - rect.left));
    };
    const up = ev => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
      const start = dragRef.current;
      if (start == null || !svgRef.current) return;
      dragRef.current = null;
      hideRect();
      const rect = svgRef.current.getBoundingClientRect();
      const end = clampX(ev.clientX - rect.left);
      // Só dá zoom se o arraste for significativo (evita conflito com clique simples)
      if (Math.abs(end - start) >= 6) {
        onZoom({ t0: tAtPx(Math.min(start, end)), t1: tAtPx(Math.max(start, end)) });
      }
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  };

  const onMouseMove = e => {
    if (!svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const px = (e.clientX - rect.left - x0) / larg;
    const t = firstT + px * totalT;
    let best = null, bestD = Infinity;
    for (const r of valid) {
      const d = Math.abs(tOf(r) - t);
      if (d < bestD) { bestD = d; best = r; }
    }
    if (best) {
      const my = e.clientY - rect.top;
      setHovered(prev => prev && prev.row === best && Math.abs(prev.mouseY - my) < 16
        ? prev
        : { x: xOf(best), row: best, mouseY: my });
    }
  };

  const onMouseLeave = () => setHovered(null);

  const toggle = key => setPinnedSeries(p => p === key ? null : key);

  const fmt    = v  => v == null ? '—' : Number(v).toFixed(decimals).replace('.', ',');
  const fmtDate = r => r?.day
    ? `${String(r.day).padStart(2, '0')}/${MONTHS_PT_ABR[r.month - 1]}/${String(r.year).slice(-2)}`
    : `${MONTHS_PT_ABR[r.month - 1]}/${r.year}`;
  const clipId = `mcc-clip-${chartId}`;
  const escalaNotas = notas && escalaContinua({
    linhas: valid, campos: fields.filter(f => !isHidden(f.key)), foco: pinnedSeries || null, t: tOf,
    area: [padL, padT, W - padR, H - padB], W, H, un: unit, casas: decimals, fmt,
    xDe: t => x0 + ((t - firstT) / totalT) * larg, tEm: px => firstT + ((px - x0) / larg) * totalT,
    y: yOf, valorEm: py => yMin + (1 - (py - padT) / chartH) * (yMax - yMin),
  });

  const visFields = (pinnedSeries ? fields.filter(f => f.key === pinnedSeries) : fields)
    .filter(f => !isHidden(f.key));

  // drawIn: classe chart-svg traz as animações de entrada padrão (rx-draw nas
  // linhas sólidas, fade em dots/textos/grid). Ao trocar o período, a linha se
  // ajusta em vez de ser redesenhada (interacao.js).

  return (
    <div style={{position:'relative', animation:'rx-fade-in 0.5s ease-out'}}>
      <svg {...cursor.svg(true)} data-area={`${padL} ${padT} ${W - padR} ${H - padB}`} ref={svgRef} className={drawIn ? 'chart-svg' : undefined}
        width="100%" height={H} style={{display:'block', overflow:'visible'}}
        onMouseDown={onMouseDown} onMouseMove={onMouseMove} onMouseLeave={onMouseLeave}
        onDoubleClick={() => onResetZoom && onResetZoom()}>
        <defs>
          <clipPath id={clipId}>
            <rect x={padL} y={padT - 1} width={chartW} height={chartH + 2}/>
          </clipPath>
          {fields.map(f => useZeroBase ? (
            // 3 stops: opaco nos extremos, transparente na linha do zero —
            // o fade irradia da referência (igual ao Poultry/Beef)
            <linearGradient key={f.key} id={`mcc-grad-${chartId}-${f.key}`} x1="0" x2="0"
              y1={padT} y2={padT + chartH} gradientUnits="userSpaceOnUse">
              <stop offset="0%"          stopColor={f.color} stopOpacity={0.28}/>
              <stop offset={`${zeroPct}%`} stopColor={f.color} stopOpacity={0}/>
              <stop offset="100%"        stopColor={f.color} stopOpacity={0.28}/>
            </linearGradient>
          ) : (
            <linearGradient key={f.key} id={`mcc-grad-${chartId}-${f.key}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%"   stopColor={f.color} stopOpacity={0.25}/>
              <stop offset="100%" stopColor={f.color} stopOpacity={0.01}/>
            </linearGradient>
          ))}
        </defs>

        {yTicks.map((v, i) => (
          <g key={i}>
            <line x1={padL} x2={W - padR} y1={yOf(v)} y2={yOf(v)} data-y={v}
              className="grid-line" style={{opacity: i === 0 ? 0 : 0.6}}/>
            <text x={W - padR + 8} y={yOf(v)} data-y={v} className="tick-label" textAnchor="start" dominantBaseline="middle">
              {rotuloEixo(yTicks)(v)}
            </text>
          </g>
        ))}

        <line x1={padL} x2={W - padR} y1={padT + chartH} y2={padT + chartH} stroke="var(--border)" strokeWidth={1}/>

        {/* Linha do zero em destaque (séries que oscilam entre + e −) */}
        {highlightZero && yMin < 0 && yMax > 0 && (
          <line x1={padL} x2={W - padR} y1={yOf(0)} y2={yOf(0)} data-y={0}
            stroke="var(--fg-dim)" strokeWidth={1.5} opacity={0.55}
            clipPath={`url(#${clipId})`}/>
        )}

        {(ehCelular() ? rarear(xTicks, chartW, 48) : xTicks).map((t, i) => (
          <g key={i}>
            <line x1={t.x} x2={t.x} data-x={t.v} y1={padT + chartH} y2={padT + chartH + 4} stroke="var(--fg-dim)" strokeWidth={0.5}/>
            <text x={t.x} data-x={t.v} y={padT + chartH + 14} textAnchor="middle" fontSize={12} fill="var(--fg-dim)">{t.label}</text>
          </g>
        ))}

        {fields.map(f => {
          const { linha: linePath, area: areaPath, alvo } = desenho(f.key);
          if (!linePath) return null;
          const isPinned = pinnedSeries === f.key;
          return (
            <g key={f.key} style={{pointerEvents: isHidden(f.key) ? 'none' : undefined}}>
              {chartStyle === 'area' && (
                <path d={areaPath} fill={`url(#mcc-grad-${chartId}-${f.key})`}
                  fillOpacity={isHidden(f.key) ? 0 : pinnedSeries && !isPinned ? 0 : 1}
                  style={{transition:'stroke-opacity 0.4s ease, fill-opacity 0.4s ease, stroke-width 0.4s ease'}}
                  clipPath={`url(#${clipId})`}/>
              )}
              {/* Entrada (drawIn): a linha sólida se desenha via rx-draw (CSS do
                  chart-svg); as pontilhadas usam rx-dashed-line — reveal por
                  clip-path que preserva o padrão, igual às tracejadas do sazonal */}
              <path d={linePath} fill="none" stroke={f.color}
                className={drawIn && f.dash ? 'rx-dashed-line' : undefined}
                strokeWidth={lineWidth(f.key)} strokeLinejoin="round"
                strokeDasharray={f.dash || undefined} strokeLinecap="round"
                strokeOpacity={lineOpacity(f.key)}
                style={{transition:'stroke-opacity 0.4s ease, fill-opacity 0.4s ease, stroke-width 0.4s ease',
                  // com falhas na série, o traço começaria em cada pedaço: entra por recorte
                  ...(drawIn && !f.dash && linePath.lastIndexOf('M') > 0 && {animation: 'bm-line-draw 1.2s cubic-bezier(0.4, 0, 0.2, 1) backwards'})}}
                clipPath={`url(#${clipId})`}/>
              {/* transparent hit area */}
              <path d={alvo} fill="none" stroke="transparent" strokeWidth={12}
                style={{cursor:'pointer'}} clipPath={`url(#${clipId})`}
                onClick={() => toggle(f.key)}/>
              {/* Markers em cada observação (curvas de futuros: cada contrato).
                  Forma por série via f.marker: circle (padrão) | square | triangle */}
              {showDots && valid.map((r, i) => {
                if (r[f.key] == null) return null;
                const cx = xOf(r), cy = yOf(r[f.key]);
                const s = f.marker ? 6.4 : 3.2; // raio (dobro quando a série define forma)
                const mProps = {
                  fill: f.color, stroke: 'var(--bg-panel)', strokeWidth: 1,
                  fillOpacity: lineOpacity(f.key), strokeOpacity: lineOpacity(f.key),
                  style: {transition:'stroke-opacity 0.4s ease, fill-opacity 0.4s ease', cursor:'pointer'},
                  clipPath: `url(#${clipId})`,
                  onClick: () => toggle(f.key),
                };
                if (f.marker === 'square') {
                  const a = s * 0.9;
                  return <rect key={i} x={cx - a} y={cy - a} width={a * 2} height={a * 2} {...mProps}/>;
                }
                if (f.marker === 'triangle') {
                  return <polygon key={i}
                    points={`${cx},${cy - s * 1.1} ${cx - s},${cy + s * 0.8} ${cx + s},${cy + s * 0.8}`}
                    {...mProps}/>;
                }
                return <circle key={i} cx={cx} cy={cy} r={s} {...mProps}/>;
              })}
            </g>
          );
        })}

        {/* Data labels for pinned series */}
        {showLabels && (() => {
          const f = fields.find(ff => ff.key === lastPinnedRef.current);
          if (!f) return null;
          const MIN_GAP = 34;
          const lastIdx = valid.length - 1;
          const lastX = valid.length ? xOf(valid[lastIdx]) : -Infinity;
          let lastLabelX = -Infinity;
          return (
            <g key={`${f.key}${unit}`} className={`rx-rotulos${labelsLeaving ? ' rx-rotulos-leaving' : ''}`}>
              {valid.map((r, i) => {
                const v = r[f.key];
                if (v == null) return null;
                const cx = xOf(r), cy = yOf(v);
                const isLast = i === lastIdx;
                // O último ponto sempre aparece; os intermediários pulam se
                // colarem no rótulo anterior OU no rótulo final.
                if (!isLast && (cx - lastLabelX < MIN_GAP || lastX - cx < MIN_GAP)) return null;
                lastLabelX = cx;
                const above     = cy - padT > 20;
                const nearLeft  = cx < padL + 20;
                const nearRight = cx > W - padR - 20;
                const anchor    = nearLeft ? 'start' : nearRight ? 'end' : 'middle';
                const lx        = nearLeft ? padL + 2 : nearRight ? W - padR - 3 : cx;
                return (
                  <g key={i}>
                    <circle cx={cx} cy={cy} r={3} fill={f.color} opacity={0.9} clipPath={`url(#${clipId})`}/>
                    <text x={lx} y={above ? cy - 7 : cy + 13} textAnchor={anchor}
                      style={{fontFamily:'var(--font-mono)', fontSize:10, fill:f.color, fontWeight:500, letterSpacing:'0.02em'}}>
                      {fmt(v)}
                    </text>
                  </g>
                );
              })}
            </g>
          );
        })()}

        {/* Retângulo de seleção do brush (zoom) — posicionado imperativamente via ref */}
        <rect ref={selRef} className="rx-no-anim" x={padL} y={padT} width={0} height={chartH}
          fill="var(--accent)" fillOpacity="0.12" stroke="var(--accent)" strokeOpacity="0.5"
          strokeWidth="1" pointerEvents="none" style={{ visibility: 'hidden' }}/>

        {notas && <Notas graf={notas} escala={escalaNotas}/>}

        {/* Hover crosshair + dots */}
        <g className="ms-cursor"><Cursor de={cursor}>{hovered => hovered && (
          <g>
            <line x1={hovered.x} x2={hovered.x} y1={padT} y2={padT + chartH}
              stroke="var(--fg)" strokeOpacity={0.2} strokeWidth={1}/>
            {fields.map(f => {
              const v = hovered.row[f.key];
              if (v == null || isHidden(f.key)) return null;
              const isPinned = pinnedSeries === f.key;
              const dimmed   = pinnedSeries && !isPinned;
              return (
                <circle key={f.key} cx={hovered.x} cy={yOf(v)}
                  r={isPinned ? 6 : dimmed ? 3 : 4}
                  fill="var(--bg-panel)" stroke={f.color}
                  strokeWidth={isPinned ? 3 : dimmed ? 1.2 : 2}
                  className="rx-no-anim"
                  style={{cursor:'pointer'}}
                  onClick={() => toggle(f.key)}/>
              );
            })}
          </g>
        )}</Cursor></g>
      </svg>

      {notas && <Lapis graf={notas} escala={escalaNotas}/>}

      <Cursor de={cursor}>{hovered => hovered && (() => {
        const r = hovered.row;
        const TW = 200;
        const rawLeft = hovered.x > svgW * 0.65 ? hovered.x - TW - 16 : hovered.x + 16;
        return (
          <div className="hover-card" style={{
            left: Math.max(4, Math.min(svgW - TW - 4, rawLeft)),
            top: Math.max(10, Math.min(H - 120, hovered.mouseY - 40)),
          }}>
            <div className="hover-month">{fmtDate(r)}</div>
            <div className="hover-rows">
              {visFields.map(f => (
                <div key={f.key} className="hover-row">
                  <span className="hover-year" style={{color: f.color}}>{f.label}</span>
                  <span className="hover-val" data-v={r[f.key]}>{fmt(r[f.key])}<span className="hover-unit"> {unit}</span></span>
                </div>
              ))}
            </div>
          </div>
        );
      })()}</Cursor>
    </div>
  );
}

// ── MultiContinuousCard ───────────────────────────────────────────────────────
function MultiContinuousCard({ cardId, title, sub, rows, fields, unit = '', decimals = 2, height = 360, defaultRange = '5', beforeChart = null, headerExtra = null, highlightZero = false, zeroBaseline = false, domainStart = null, showLegend = true, enableZoom = false, guarda = null }) {
 // guarda: escolhas lembradas por quem troca este cartão por outra visão
  const [range, setRange]             = React.useState(guarda?.range || defaultRange);
  const [chartStyle, setChartStyle]   = React.useState(guarda?.estilo || 'area');
  if (guarda) { guarda.range = range; guarda.estilo = chartStyle; }
  const [pinnedSeries, setPinnedSeries] = React.useState(null);
  const [zoom, setZoom]               = React.useState(null); // { t0, t1 } | null — brush zoom
  const rangeNum = range === 'all' ? 'all' : parseInt(range);

  const tOfRow = row => row.year + (row.month - 1) / 12 + ((row.day || 1) - 1) / 365.25;

  const filteredRows = React.useMemo(() => {
    if (!rows.length) return rows;
    if (zoom) return rows.filter(r => { const t = tOfRow(r); return t >= zoom.t0 && t <= zoom.t1; });
    if (rangeNum === 'all') return rows;
    const cutT = tOfRow(rows[rows.length - 1]) - rangeNum;
    return rows.filter(r => tOfRow(r) > cutT);
  }, [rows, rangeNum, zoom]);

  // Aplica o zoom só se houver pelo menos 2 pontos na janela (evita zoom vazio).
  const applyZoom = z => {
    let cnt = 0;
    for (const r of rows) {
      const t = tOfRow(r);
      if (t >= z.t0 && t <= z.t1 && fields.some(f => r[f.key] != null)) cnt++;
      if (cnt >= 2) break;
    }
    if (cnt >= 2) setZoom(z);
  };

  const lastRow = filteredRows[filteredRows.length - 1] || null;
  const fmt = v => v == null ? '—' : Number(v).toFixed(decimals).replace('.', ',');
  // Bolsas fecham em feriados diferentes: na série diária vale a última cotação de até 10 dias
  const ultimo = key => {
    if (lastRow?.[key] != null || !lastRow?.day) return lastRow?.[key];
    for (let i = filteredRows.length - 2; i >= 0 && tOfRow(lastRow) - tOfRow(filteredRows[i]) < 10 / 365.25; i--)
      if (filteredRows[i][key] != null) return filteredRows[i][key];
    return null;
  };

  return (
    <section className="card card-full" data-card-id={cardId}>
      <div className="card-head">
        <div>
          <div className="card-eyebrow">{sub}</div>
          <h3 className="card-title">{title}</h3>
          <div className="card-price" style={{flexWrap:'wrap', gap:'8px 20px'}}>
            {fields.map(f => (
              <span key={f.key} style={{display:'inline-flex', alignItems:'center', gap:4}}>
                <span style={{width:8, height:8, borderRadius:'50%', background:f.color,
                  display:'inline-block', flexShrink:0}}/>
                <span className="card-value" style={{color: f.color}}>{fmt(ultimo(f.key))}</span>
                <span className="card-unit">{unit}</span>
                <span style={{fontSize:11, color:'var(--fg-dim)', marginLeft:2}}>{f.label}</span>
              </span>
            ))}
          </div>
        </div>

        <div className="card-controls">
          <div className="card-ctrl-row">
            <div className="year-seg">
              {[['3a',3],['5a',5],['10a',10],['Todos','all']].map(([label, val]) => (
                <button key={label}
                  className={`year-seg-btn ${!zoom && range === String(val) ? 'is-on' : ''}`}
                  onClick={() => { setZoom(null); setRange(String(val)); }}>
                  {label}
                </button>
              ))}
            </div>
            {zoom && (
              <button className="seg-btn weg-zoom-reset" onClick={() => setZoom(null)}
                title="Duplo-clique no gráfico também reseta">
                ⤢ Reset zoom
              </button>
            )}
          </div>
          <div className="card-ctrl-row">
            <div className="seg">
              {[['line','Linha'],['area','Área']].map(([v, l]) => (
                <button key={v} className={`seg-btn ${chartStyle === v ? 'is-on' : ''}`}
                  onClick={() => setChartStyle(v)}>{l}</button>
              ))}
            </div>
            {headerExtra}
          </div>
        </div>
      </div>

      {beforeChart?.({ pinnedSeries, setPinnedSeries, fields, lastRow })}

      <MultiContinuousChart
        rows={filteredRows}
        fields={fields}
        unit={unit}
        decimals={decimals}
        height={height}
        chartId={cardId}
        chartStyle={chartStyle}
        pinnedSeries={pinnedSeries}
        setPinnedSeries={setPinnedSeries}
        highlightZero={highlightZero}
        zeroBaseline={zeroBaseline}
        domainStart={rangeNum === 'all' && !zoom ? domainStart : null}
        onZoom={enableZoom ? applyZoom : null}
        onResetZoom={enableZoom ? () => setZoom(null) : null}
        notas={cardId}
      />
      <BarraPeriodo linhas={rows} vista={filteredRows} campo={fields[0].key} t={tOfRow}
        aoMudar={(t0, t1) => setZoom({ t0, t1 })} aoLimpar={() => setZoom(null)}/>

      {showLegend && (
        <div className="ciclo-legend" style={{marginTop: 8}}>
          {fields.map(f => (
            <span key={f.key} className="legend-year"
              style={{
                userSelect:'none', padding:'2px 6px', cursor:'pointer',
                opacity: pinnedSeries && pinnedSeries !== f.key ? 0.3 : 1,
                outline: pinnedSeries === f.key ? `1px solid ${f.color}` : 'none',
                borderRadius: 4,
              }}
              onClick={() => setPinnedSeries(p => p === f.key ? null : f.key)}>
              <span className="legend-line" style={{background: f.color}}/>
              {f.label}
            </span>
          ))}
        </div>
      )}
    </section>
  );
}

export { ContinuousCard, ContinuousChart, MultiContinuousCard, MultiContinuousChart };
