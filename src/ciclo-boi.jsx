import { ehCelular, rarear } from './tamanho-grafico.js'
import React from 'react'
import { Lapis, Notas, escalaContinua } from './notas-grafico.jsx'
import { Cursor, useCursor, useTamanho } from './cursor.jsx'
import { MONTHS_PT, useFadeOut, MARGEM, rotuloEixo } from './data-utils.jsx'

// Ciclo do Boi — série temporal contínua: %Fêmeas no abate + MM12

const CicloDoBoi = ({ data, accent, events = [], showEvents = true, notas = null }) => {
  const cursor = useCursor();
  const { W, H } = useTamanho(260, cursor);
  const padL = MARGEM.esq, padR = MARGEM.dir, padT = 20, padB = 40;
  const chartW = W - padL - padR;
  const chartH = H - padT - padB;

  const points = React.useMemo(() => {
    return (data.beef || [])
      .filter(r => r.pct_femeas != null)
      .sort((a, b) => a.year !== b.year ? a.year - b.year : a.month - b.month)
      .map(r => ({ year: r.year, month: r.month, t: r.year + (r.month - 1) / 12, v: r.pct_femeas }));
  }, [data]);

  const mm12 = React.useMemo(() => {
    return points.map((p, i) => {
      if (i < 11) return null;
      const avg = points.slice(i - 11, i + 1).reduce((s, x) => s + x.v, 0) / 12;
      return { ...p, mm: avg };
    }).filter(Boolean);
  }, [points]);

  const setHover = cursor.definir;

  if (!points.length) return null;

  const tMin = points[0].t;
  const tMax = points[points.length - 1].t;
  const vAll = points.map(p => p.v);
  const vMin = Math.floor(Math.min(...vAll) / 5) * 5 - 2;
  const vMax = Math.ceil(Math.max(...vAll) / 5) * 5 + 2;

  const xs = (t) => padL + ((t - tMin) / (tMax - tMin)) * chartW;
  const ys = (v) => padT + (1 - (v - vMin) / (vMax - vMin)) * chartH;

  const rawPath = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${xs(p.t).toFixed(1)},${ys(p.v).toFixed(1)}`).join(' ');
  const mmPath  = mm12.map((p, i)   => `${i === 0 ? 'M' : 'L'}${xs(p.t).toFixed(1)},${ys(p.mm).toFixed(1)}`).join(' ');

  const yTicks = [];
  for (let v = Math.ceil(vMin / 5) * 5; v <= vMax; v += 5) yTicks.push(v);

  const xTicks = [];
  for (let yr = Math.ceil(tMin); yr <= Math.floor(tMax); yr++) {
    if (yr % 2 === 0) xTicks.push(yr);
  }

  const setMouseY = cursor.definirY;

  const onMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) * (W / rect.width);
    const py = (e.clientY - rect.top) * (H / rect.height);
    const t = tMin + ((px - padL) / chartW) * (tMax - tMin);
    let best = null, bestDist = Infinity;
    for (const p of points) {
      const d = Math.abs(p.t - t);
      if (d < bestDist) { bestDist = d; best = p; }
    }
    setHover(best);
    setMouseY(prev => Math.abs(prev - py) < 16 ? prev : py);
  };

  const latestMM = mm12[mm12.length - 1];
  const latest   = points[points.length - 1];

  const rawColor = 'var(--serie-bruta)';
  const EVENT_COLOR = 'var(--evento)';
  const { shouldRender: showEventsRender, isLeaving: eventsLeaving } = useFadeOut(showEvents, 400);
  const acharEvento = hover => hover && showEvents
    ? events.find(ev => { const evT = ev.year + (ev.month - 1) / 12; return Math.abs(hover.t - evT) < 0.09; })
    : null;

  const escalaNotas = notas && escalaContinua({
    linhas: points.map((p, i) => ({ ...p, mm: mm12[i - 11]?.mm })), campos: [{ key: 'v', label: '%Fêmeas', color: rawColor, fmt: v => v.toFixed(0) }, { key: 'mm', label: 'MM12', color: accent }], foco: null,
    area: [padL, padT, W - padR, H - padB], W, H, fixo: true, un: '%', casas: 1, fmt: v => v.toFixed(1).replace('.', ','),
    t: r => r.year + (r.month - 1) / 12, xDe: xs, tEm: px => tMin + ((px - padL) / chartW) * (tMax - tMin),
    y: ys, valorEm: py => vMin + (1 - (py - padT) / chartH) * (vMax - vMin),
  });

  return (
    <div className="chart-wrap">
      <svg {...cursor.svg(true)} data-area={`${padL} ${padT} ${W - padR} ${H - padB}`} viewBox={`0 0 ${W} ${H}`} className="chart-svg" preserveAspectRatio="xMidYMid meet"
        onMouseMove={onMove} onMouseLeave={() => setHover(null)}>

        {yTicks.map(t => (
          <g key={t}>
            <line x1={padL} x2={W - padR} y1={ys(t)} y2={ys(t)} data-y={t} className="grid-line"/>
            <text x={W - padR + 8} y={ys(t)} data-y={t} className="tick-label" textAnchor="start" dominantBaseline="middle">{rotuloEixo(yTicks, '%')(t)}</text>
          </g>
        ))}

        {(ehCelular() ? rarear(xTicks, chartW, 56) : xTicks).map(yr => (
          <g key={yr}>
            <text x={xs(yr)} data-x={yr} y={H - padB + 14} className="tick-label" textAnchor="middle">{yr}</text>
          </g>
        ))}

        {/* Raw mensal — fino, azulado */}
        <path d={rawPath} fill="none" stroke={rawColor} strokeWidth="1" strokeOpacity="0.5" strokeLinejoin="round"/>

        {/* MM12 — grosso, accent */}
        <path d={mmPath} fill="none" stroke={accent} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round"/>

        {/* Ponto + label do último MM12 */}
        {latestMM && (
          <g>
            <circle cx={xs(latestMM.t)} cy={ys(latestMM.mm)} r={5} fill={accent}/>
            {/* acima do ponto mais alto da linha no trecho que o texto ocupa */}
            <text x={xs(latestMM.t)} y={Math.min(...mm12.filter(p => xs(p.t) > xs(latestMM.t) - 90).map(p => ys(p.mm))) - 11}
              textAnchor="end" fill={accent}
              style={{fontFamily:'var(--font-mono)', fontSize:12, fontWeight:600, stroke:'var(--bg-panel)', strokeWidth:4, paintOrder:'stroke'}}>
              MM12 {latestMM.mm.toFixed(1).replace('.', ',')}%
            </text>
          </g>
        )}

        {/* Hover */}
        {notas && <Notas graf={notas} escala={escalaNotas}/>}
        <g className="ms-cursor"><Cursor de={cursor}>{(hover, mouseY) => hover && (
          <g>
            <line x1={xs(hover.t)} x2={xs(hover.t)} y1={padT} y2={H - padB}
              stroke="var(--fg)" strokeOpacity="0.15" strokeWidth="1"/>
            <circle cx={xs(hover.t)} cy={ys(hover.v)} r={4}
              fill="var(--bg)" stroke={rawColor} strokeWidth="1.5"/>
            {mm12.find(p => p.year === hover.year && p.month === hover.month) && (() => {
              const mm = mm12.find(p => p.year === hover.year && p.month === hover.month);
              return <circle cx={xs(mm.t)} cy={ys(mm.mm)} r={4} fill="var(--bg)" stroke={accent} strokeWidth="2"/>;
            })()}
          </g>
        )}</Cursor></g>

        <line x1={padL} x2={W - padR} y1={H - padB} y2={H - padB} className="axis-line"/>
        <line x1={padL} x2={padL} y1={padT} y2={H - padB} className="axis-line"/>

        {/* Event markers — after axis lines so dots sit on top */}
        <Cursor de={cursor}>{hover => { const nearEvent = acharEvento(hover); return showEventsRender && events.map((ev, i) => {
          const evT = ev.year + (ev.month - 1) / 12;
          if (evT < tMin || evT > tMax) return null;
          const cx = xs(evT);
          const isNear = nearEvent === ev;
          const nearRight = cx > W - padR - 90;
          const nearLeft  = cx < padL + 90;
          const anchor = nearRight ? 'end' : nearLeft ? 'start' : 'middle';
          const lx = nearRight ? cx - 8 : nearLeft ? cx + 8 : cx;
          return (
            <g key={i} className={eventsLeaving ? 'rx-events-leaving' : ''}>
              <circle cx={cx} cy={H-padB} r={isNear ? 5 : 3}
                fill={isNear ? 'var(--bg)' : EVENT_COLOR}
                stroke={EVENT_COLOR} strokeWidth={1.5} strokeOpacity={isNear ? 1 : 0.7}/>
              <line className="rx-event-beam" x1={cx} x2={cx} y1={padT} y2={H-padB}
                stroke={EVENT_COLOR} strokeOpacity={isNear ? 0.5 : 0.15}
                strokeWidth={1} strokeDasharray="3 3"/>
              {isNear && (
                <text x={lx} y={H-padB+28} textAnchor={anchor}
                  style={{fontSize:9.5, fill:EVENT_COLOR, fontWeight:600, fontFamily:'var(--font-mono)'}}>
                  {ev.label}
                </text>
              )}
            </g>
          );
        }) }}</Cursor>
      </svg>
      {notas && <Lapis graf={notas} escala={escalaNotas}/>}

      <Cursor de={cursor}>{(hover, mouseY) => { const nearEvent = acharEvento(hover); return hover && (() => {
        const xPos = xs(hover.t);
        const isRightSide = xPos > chartW * 0.75;
        const style = {
          left: `${(xPos / W * 100).toFixed(1)}%`,
          top: Math.max(10, Math.min(H - 120, mouseY - 40)),
          transform: isRightSide ? 'translateX(calc(-100% - 16px))' : 'translateX(16px)',
        };
        return (
          <div className="hover-card" style={style}>
            <div className="hover-month">{MONTHS_PT[hover.month - 1]}/{hover.year}</div>
            <div className="hover-rows">
              <div className="hover-row">
                <span className="hover-year" style={{color: rawColor}}>%Fêmeas</span>
                <span className="hover-val" data-v={hover.v}>{hover.v.toFixed(0)}<span className="hover-unit"> %</span></span>
              </div>
              {(() => {
                const mm = mm12.find(p => p.year === hover.year && p.month === hover.month);
                if (!mm) return null;
                return (
                  <div className="hover-row">
                    <span className="hover-year" style={{color: accent}}>MM12</span>
                    <span className="hover-val" data-v={mm.mm}>{mm.mm.toFixed(1).replace('.', ',')}<span className="hover-unit"> %</span></span>
                  </div>
                );
              })()}
            </div>
            {nearEvent && (
              <div className="hover-events">
                <div className="hover-event">
                  <span className="hover-event-year">{nearEvent.year}</span>
                  {nearEvent.label}
                </div>
              </div>
            )}
          </div>
        );
      })() }}</Cursor>

      <div className="ciclo-legend">
        <span className="legend-year" style={{userSelect:'none', padding:'2px 6px'}}>
          <span className="legend-line" style={{background: rawColor, opacity: 0.7}}/>
          %Abate Fêmeas (mensal)
        </span>
        <span className="legend-year" style={{userSelect:'none', padding:'2px 6px'}}>
          <span className="legend-line" style={{background: accent}}/>
          MM12
        </span>
      </div>
    </div>
  );
};

export { CicloDoBoi };
