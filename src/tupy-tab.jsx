import React from 'react'
import { MONTHS_PT, fmt, fmtCompact, useFadeOut } from './data-utils.jsx'
import { SeasonalChart } from './seasonal-chart.jsx'
import { ChartControls } from './price-card.jsx'

// Aba Tupy (Capital Goods) — dados da planilha Caminhões.xlsm.
// A Tupy vende blocos e cabeçotes para motores de caminhões pesados; o ciclo
// de pedidos de caminhões Classe 8 nos EUA (ACT Research) antecipa a demanda.

const { useState, useMemo } = React;

// Ano corrente em verde, padrão dos gráficos sazonais da dashboard.
const TUPY_CHART_ACCENT = 'oklch(0.82 0.18 155)';
const BAR_COLOR         = 'oklch(0.58 0.12 262)';   // azul Tupy, clareado p/ o tema escuro
const BAR_COLOR_HOVER   = 'oklch(0.70 0.14 262)';
const AVG_ALL_COLOR     = 'oklch(0.74 0.14 55)';
const AVG_RECENT_COLOR  = 'oklch(0.76 0.12 215)';
const RECENT_FROM       = 2010;

// ── Eventos do ciclo de caminhões ─────────────────────────────────────────────
// Texto-base: slide de Net Orders da apresentação de Tupy. `from`/`to` são anos
// do gráfico anual; EPA marca a entrada em vigor de cada norma de emissões.
const EVENT_STYLE = {
  epa:    { color: 'oklch(0.80 0.15 85)',  label: 'Norma de emissões' },
  up:     { color: 'oklch(0.80 0.17 135)', label: 'Frete alto',  arrow: '↑' },
  down:   { color: 'oklch(0.66 0.13 160)', label: 'Frete baixo', arrow: '↓' },
  crisis: { color: 'oklch(0.66 0.21 25)',  label: 'Crise' },
};

const NET_ORDERS_EVENTS = [
  { type: 'crisis', from: 1990, to: 1991, label: 'Guerra do Golfo',
    desc: 'Recessão nos EUA e alta do petróleo com a Guerra do Golfo derrubam fretes e pedidos.' },
  { type: 'down', from: 1995, to: 1996, label: 'Frete Baixo',
    desc: 'Excesso de capacidade depois do pico de compras de 1994: fretes caem e frotistas cortam pedidos.' },
  { type: 'up', from: 1997, to: 1999, label: 'Frete Alto',
    desc: 'Economia americana forte e fretes em alta: frotistas ampliam a frota e os pedidos sobem.' },
  { type: 'crisis', from: 2000, to: 2001, label: 'Dot-Com',
    desc: 'Estouro da bolha e recessão; excesso de caminhões usados no mercado derruba a compra de novos.' },
  { type: 'epa', year: 2004, label: 'EPA 2004',
    desc: 'Nova norma de emissões da EPA encarece o motor: frotistas antecipam compras antes da vigência e reduzem logo depois.' },
  { type: 'up', from: 2004, to: 2006, label: 'Frete Alto',
    desc: 'Economia aquecida e fretes altos, somados à pré-compra antes da norma EPA 2007.' },
  { type: 'epa', year: 2007, label: 'EPA 2007',
    desc: 'Exigência de filtro de particulado (DPF) e diesel de baixo enxofre: forte pré-compra em 2005–06 e queda abrupta em 2007.' },
  { type: 'crisis', from: 2007, to: 2009, label: 'Crise Global',
    desc: 'Ressaca da pré-compra da EPA 2007 seguida pela crise financeira de 2008–09.' },
  { type: 'epa', year: 2010, label: 'EPA 2010',
    desc: 'Exigência de SCR/ARLA para redução de NOx; a pré-compra ficou limitada pela crise de 2009.' },
  { type: 'up', from: 2014, to: 2014, label: 'Frete Alto',
    desc: 'Recuperação de volumes e capacidade apertada elevam os fretes; frotistas voltam a encomendar.' },
  { type: 'down', from: 2016, to: 2016, label: 'Frete Baixo',
    desc: 'Excesso de capacidade após o ciclo de 2014–15 e frete spot fraco: pedidos recuam.' },
  { type: 'up', from: 2018, to: 2018, label: 'Frete Alto',
    desc: 'Economia forte e o mandato do ELD (registro eletrônico de jornada, dez/17) reduzindo a capacidade efetiva: recorde de pedidos.' },
  { type: 'crisis', from: 2019, to: 2020, label: 'COVID',
    desc: 'Desaceleração em 2019 após o recorde de 2018, seguida pelo choque da pandemia no 1S20.' },
  { type: 'up', from: 2020, to: 2021, label: 'Frete Alto',
    desc: 'Boom do consumo de bens pós-pandemia leva o frete spot a recordes; pedidos fortes, com a produção travada por falta de componentes.' },
  { type: 'down', from: 2022, to: 2024, label: 'Frete Baixo',
    desc: '"Freight recession": excesso de capacidade e frete spot em queda; pedidos sustentados por grandes frotas e reposição.' },
  { type: 'epa', year: 2027, label: 'EPA 2027',
    desc: 'Próxima norma de NOx da EPA, para caminhões modelo 2027. Pode antecipar compras em 2025–26.' },
];

// Eventos mensais, para o modo sazonal (aparecem como pontos nas linhas).
const NET_ORDERS_MONTH_EVENTS = [
  { year: 2017, month: 12, label: 'Mandato do ELD entra em vigor' },
  { year: 2020, month: 3,  label: 'COVID-19 — lockdowns nos EUA' },
];

const eventLabel = ev => {
  const s = EVENT_STYLE[ev.type];
  if (ev.type === 'epa') return ev.label;
  return s.arrow ? `${s.arrow} ${ev.label}` : ev.label;
};
const eventSpan = ev => ev.type === 'epa'
  ? String(ev.year)
  : ev.from === ev.to ? String(ev.from) : `${ev.from}–${String(ev.to).slice(-2)}`;

// ── Gráfico anual (barras) ───────────────────────────────────────────────────
function niceStep(range, target = 5) {
  const raw = range / target;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const n = raw / mag;
  return (n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10) * mag;
}

function AnnualBarsChart({ annual, events, showEvents, showAvgs, avgAll, avgRecent, completeTo, unit }) {
  const W = 1000, H = 290;
  const padL = 14, padR = 64, padT = 26, padB = 30;
  const chartW = W - padL - padR;
  const chartH = H - padT - padB;

  const first = annual[0]?.year ?? 0;
  const n = annual.length;
  const slotW = chartW / Math.max(n, 1);
  const barW = Math.max(2, slotW * 0.5);
  const xSlot = yr => padL + (yr - first) * slotW;          // borda esquerda do ano
  const xMid  = yr => xSlot(yr) + slotW / 2;

  const maxVal = Math.max(...annual.map(a => a.value), 1);
  const step = niceStep(maxVal * 1.3);
  const yMax = Math.ceil((maxVal * 1.3) / step) * step;
  const y = v => padT + (1 - v / yMax) * chartH;
  const ticks = [];
  for (let v = 0; v <= yMax + step * 0.01; v += step) ticks.push(v);

  const byYear = useMemo(() => Object.fromEntries(annual.map(a => [a.year, a])), [annual]);
  const lastYear = annual[n - 1]?.year;

  const [hover, setHover] = useState(null);       // ano sob o mouse
  const [mouseY, setMouseY] = useState(0);
  const [hoverEvent, setHoverEvent] = useState(null);

  const onMove = e => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) * (W / rect.width);
    const py = (e.clientY - rect.top) * (H / rect.height);
    const idx = Math.floor((px - padL) / slotW);
    setHover(idx >= 0 && idx < n ? first + idx : null);
    setMouseY(prev => Math.abs(prev - py) < 16 ? prev : py);
  };

  const { shouldRender: eventsRender, isLeaving: eventsLeaving } = useFadeOut(showEvents, 300);
  const { shouldRender: avgsRender, isLeaving: avgsLeaving } = useFadeOut(showAvgs, 300);

  // Colchetes dos eventos de período: acima da maior barra do intervalo; se o
  // rótulo bater em outro já posicionado, sobe até achar espaço livre.
  const ranges = useMemo(() => {
    const placed = [];
    return events.filter(ev => ev.type !== 'epa' && ev.to >= first && ev.from <= lastYear).map(ev => {
      const from = Math.max(ev.from, first), to = Math.min(ev.to, lastYear);
      let top = 0;
      for (let yr = from; yr <= to; yr++) top = Math.max(top, byYear[yr]?.value ?? 0);
      const x1 = xSlot(from) + 2, x2 = xSlot(to) + slotW - 2;
      const text = eventLabel(ev);
      const textW = text.length * 5.3;
      const cx = (x1 + x2) / 2;
      const by = y(top) - 6;                                   // colchete
      // Se passar por cima de uma barra vizinha, o contorno (halo) mantém o texto legível.
      const l = cx - textW / 2 - 3, r = cx + textW / 2 + 3;
      let ly = by - 5;                                         // base do texto
      const box = () => ({ l, r, t: ly - 10, b: ly + 3 });
      const hit = b => placed.some(p => b.l < p.r && b.r > p.l && b.t < p.b && b.b > p.t);
      let guard = 0;
      while (hit(box()) && guard++ < 30) ly -= 3;
      ly = Math.max(ly, padT + 10);
      placed.push(box(), { l: x1, r: x2, t: by - 1, b: by + 6 });
      return { ev, from, to, x1, x2, cx, by, ly, text };
    });
  }, [events, first, lastYear, byYear, yMax, slotW]);

  const epas = events.filter(ev => ev.type === 'epa' && ev.year >= first && ev.year <= lastYear + 1);

  const hovered = hover != null ? byYear[hover] : null;
  const hoverEvents = hover != null && showEvents
    ? events.filter(ev => ev.type === 'epa' ? ev.year === hover : hover >= ev.from && hover <= ev.to)
    : [];
  const highlight = hoverEvent && hoverEvent.type !== 'epa'
    ? yr => yr >= hoverEvent.from && yr <= hoverEvent.to
    : null;

  const fmtUn = v => fmt(v, { decimals: 0 });
  const hoverX = hover != null ? xMid(hover) : 0;
  const cardStyle = {
    left: `${(hoverX / W * 100).toFixed(1)}%`,
    top: Math.max(10, Math.min(H - 180, mouseY - 40)),
    transform: hoverX > W * 0.62 ? 'translateX(calc(-100% - 16px))' : 'translateX(16px)',
    whiteSpace: 'normal',
    width: hoverEvents.length ? 290 : undefined,
  };

  return (
    <div className="chart-wrap">
      <svg viewBox={`0 0 ${W} ${H}`} className="chart-svg" preserveAspectRatio="xMidYMid meet"
        onMouseMove={onMove} onMouseLeave={() => { setHover(null); setHoverEvent(null); }}>
        <defs>
          <pattern id="tupy-ytd-hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="5" height="5" fill={BAR_COLOR} opacity="0.25"/>
            <line x1="0" y1="0" x2="0" y2="5" stroke={BAR_COLOR} strokeWidth="2.2"/>
          </pattern>
        </defs>

        <g className="grid">
          {ticks.map(t => (
            <g key={t}>
              <line x1={padL} x2={W - padR} y1={y(t)} y2={y(t)} className="grid-line"/>
              <text x={W - padR + 6} y={y(t)} className="tick-label" textAnchor="start" dominantBaseline="middle">
                {fmtCompact(t, { decimals: 0, big: true })}
              </text>
            </g>
          ))}
        </g>

        {/* Barras */}
        <g>
          {annual.map((a, i) => {
            const partial = a.months < 12;
            const isHover = hover === a.year;
            const dim = highlight && !highlight(a.year);
            return (
              <rect key={a.year}
                x={xMid(a.year) - barW / 2} y={y(a.value)}
                width={barW} height={y(0) - y(a.value)}
                fill={partial ? 'url(#tupy-ytd-hatch)' : isHover ? BAR_COLOR_HOVER : BAR_COLOR}
                stroke={partial ? BAR_COLOR : 'none'} strokeWidth={partial ? 1 : 0}
                opacity={dim ? 0.3 : 1} rx={1}
                className="rx-bar" style={{ animationDelay: `${i * 0.012}s`, transition: 'opacity .2s' }}
              />
            );
          })}
        </g>

        {/* Médias */}
        {avgsRender && (
          <g className={avgsLeaving ? 'rx-events-leaving' : ''} style={{ animation: 'rx-fade-in .3s ease-out' }}>
            {avgAll != null && (<>
              <line x1={padL} x2={W - padR} y1={y(avgAll)} y2={y(avgAll)} stroke={AVG_ALL_COLOR} strokeWidth="1.2" strokeDasharray="6 4"/>
              <text x={padL + 4} y={y(avgAll) + 11} style={{ fontFamily: 'var(--font-mono)', fontSize: 8.5, fill: AVG_ALL_COLOR, fontWeight: 500 }}>
                Média {first}–{completeTo} · {fmtCompact(avgAll, { big: true })}
              </text>
            </>)}
            {avgRecent != null && (<>
              <line x1={padL} x2={W - padR} y1={y(avgRecent)} y2={y(avgRecent)} stroke={AVG_RECENT_COLOR} strokeWidth="1.2" strokeDasharray="6 4"/>
              <text x={padL + 4} y={y(avgRecent) - 4} style={{ fontFamily: 'var(--font-mono)', fontSize: 8.5, fill: AVG_RECENT_COLOR, fontWeight: 500 }}>
                Média {RECENT_FROM}+ · {fmtCompact(avgRecent, { big: true })}
              </text>
            </>)}
          </g>
        )}

        {/* Eventos */}
        {eventsRender && (
          <g className={eventsLeaving ? 'rx-events-leaving' : ''} style={{ animation: 'rx-fade-in .35s ease-out' }}>
            {epas.map(ev => {
              const x = Math.min(xSlot(ev.year), W - padR);
              const atEdge = ev.year > lastYear;
              const c = EVENT_STYLE.epa.color;
              const on = hoverEvent === ev || hover === ev.year;
              return (
                <g key={ev.label} onMouseEnter={() => setHoverEvent(ev)} onMouseLeave={() => setHoverEvent(null)} style={{ cursor: 'help' }}>
                  <line x1={x} x2={x} y1={padT - 10} y2={y(0)} stroke={c} strokeWidth={on ? 1.8 : 1.2} strokeDasharray="5 4" opacity={0.85}/>
                  <text x={atEdge ? x - 4 : x - 4} y={padT - 13} textAnchor="end"
                    style={{ fontFamily: 'var(--font-mono)', fontSize: 9, fill: c, fontWeight: 600, letterSpacing: '0.02em' }}>
                    {atEdge ? `› ${ev.label}` : ev.label}
                  </text>
                  <rect x={x - 6} y={padT - 28} width={12} height={y(0) - padT + 28} fill="transparent"/>
                </g>
              );
            })}
            {ranges.map((r, i) => {
              const c = EVENT_STYLE[r.ev.type].color;
              const on = hoverEvent === r.ev;
              return (
                <g key={i} onMouseEnter={() => setHoverEvent(r.ev)} onMouseLeave={() => setHoverEvent(null)} style={{ cursor: 'help' }}>
                  <path d={`M${r.x1},${r.by + 5} V${r.by} H${r.x2} V${r.by + 5}`} fill="none" stroke={c} strokeWidth={on ? 1.8 : 1.1}/>
                  {r.ly < r.by - 8 && (
                    <line x1={r.cx} x2={r.cx} y1={r.by} y2={r.ly + 3} stroke={c} strokeWidth={1} strokeDasharray="2 2" opacity={0.8}/>
                  )}
                  <text x={r.cx} y={r.ly} textAnchor="middle"
                    style={{ fontFamily: 'var(--font-mono)', fontSize: 9, fill: c, fontWeight: 600,
                      stroke: 'var(--bg-panel)', strokeWidth: 3, paintOrder: 'stroke', strokeLinejoin: 'round' }}>
                    {r.text}
                  </text>
                  <rect x={r.cx - r.text.length * 2.65 - 2} y={r.ly - 10} width={r.text.length * 5.3 + 4} height={13} fill="transparent"/>
                  <rect x={r.x1} y={r.by - 3} width={r.x2 - r.x1} height={10} fill="transparent"/>
                </g>
              );
            })}
          </g>
        )}

        {/* Eixo X: ano a ano, rótulo a cada 2 anos (o último sempre aparece) */}
        <g className="x-ticks">
          {annual.map(a => (lastYear - a.year) % 2 === 0 && (
            <text key={a.year} x={xMid(a.year)} y={H - padB + 16} className="tick-label" textAnchor="middle"
              style={a.year === hover ? { fill: 'var(--fg)' } : undefined}>
              {a.year}{a.months < 12 ? '*' : ''}
            </text>
          ))}
        </g>
        <line x1={padL} x2={W - padR} y1={y(0)} y2={y(0)} className="axis-line"/>
      </svg>

      {hovered && (
        <div className="hover-card" style={cardStyle}>
          <div className="hover-month" style={{ color: 'var(--fg)' }}>
            {hovered.year}{hovered.months < 12 ? ` · acumulado jan–${MONTHS_PT[hovered.months - 1].toLowerCase()}` : ''}
          </div>
          <div className="hover-rows">
            <div className="hover-row">
              <span className="hover-year">Net Orders</span>
              <span className="hover-val">{fmtUn(hovered.value)}<span className="hover-unit"> {unit}</span></span>
            </div>
            {hovered.prevSame != null && (
              <div className="hover-row">
                <span className="hover-year">vs. {hovered.year - 1}{hovered.months < 12 ? ' (mesmo período)' : ''}</span>
                <span className="hover-val">{pctTxt(hovered.value, hovered.prevSame)}</span>
              </div>
            )}
            {avgAll != null && (
              <div className="hover-row hover-stat">
                <span className="hover-year" style={{ color: AVG_ALL_COLOR }}>vs. média histórica</span>
                <span className="hover-val">{hovered.months < 12 ? '—' : pctTxt(hovered.value, avgAll)}</span>
              </div>
            )}
          </div>
          {hoverEvents.length > 0 && (
            <div className="hover-events">
              {hoverEvents.map((ev, i) => (
                <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 2, lineHeight: 1.35 }}>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, color: EVENT_STYLE[ev.type].color }}>
                    {eventLabel(ev)} · {eventSpan(ev)}
                  </span>
                  <span style={{ color: 'var(--fg-dim)' }}>{ev.desc}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Evento sob o mouse fora de uma barra (ex.: EPA 2027 na borda) */}
      {!hovered && hoverEvent && (
        <div className="hover-card" style={{ left: '50%', top: 12, transform: 'translateX(-50%)', whiteSpace: 'normal', width: 300 }}>
          <div className="hover-month" style={{ color: EVENT_STYLE[hoverEvent.type].color }}>
            {eventLabel(hoverEvent)} · {eventSpan(hoverEvent)}
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--fg-dim)', lineHeight: 1.4 }}>{hoverEvent.desc}</div>
        </div>
      )}

      <div className="ciclo-legend">
        <span className="legend-year" style={{ padding: '2px 6px' }}>
          <span style={{ display: 'inline-block', width: 10, height: 10, background: BAR_COLOR, borderRadius: 2 }}/>
          Net Orders no ano
        </span>
        {annual.some(a => a.months < 12) && (
          <span className="legend-year" style={{ padding: '2px 6px' }}>
            <svg width="10" height="10"><rect width="10" height="10" fill="url(#tupy-ytd-hatch)" stroke={BAR_COLOR}/></svg>
            * ano corrente, acumulado até o último mês
          </span>
        )}
        {showAvgs && (<>
          <span className="legend-year" style={{ padding: '2px 6px' }}>
            <span style={{ display: 'inline-block', width: 16, borderTop: `2px dashed ${AVG_ALL_COLOR}` }}/>
            Média {first}–{completeTo}
          </span>
          <span className="legend-year" style={{ padding: '2px 6px' }}>
            <span style={{ display: 'inline-block', width: 16, borderTop: `2px dashed ${AVG_RECENT_COLOR}` }}/>
            Média {RECENT_FROM}–{completeTo}
          </span>
        </>)}
        {showEvents && Object.entries(EVENT_STYLE).map(([k, s]) => (
          <span key={k} className="legend-year" style={{ padding: '2px 6px' }}>
            <span style={{ display: 'inline-block', width: 10, height: 2, background: s.color }}/>
            {s.arrow ? `${s.arrow} ` : ''}{s.label}
          </span>
        ))}
        {/* Dica + selo de status dos dados ([data-ds-slot]) lado a lado, sem sobreposição */}
        <span style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 10 }}>
          {showEvents && (
            <span className="legend-year" style={{ padding: '2px 6px', opacity: 0.7 }}>
              passe o mouse num evento ou ano para ler a explicação
            </span>
          )}
          <span data-ds-slot="" style={{ display: 'flex', alignItems: 'center' }}/>
        </span>
      </div>
    </div>
  );
}

function pctTxt(a, b) {
  if (a == null || b == null || b === 0) return '—';
  const p = (a - b) / Math.abs(b);
  return (p >= 0 ? '+' : '') + (p * 100).toFixed(1).replace('.', ',') + '%';
}

// ── Card Net Orders: Sazonal (principal) + Histórico anual ────────────────────
function NetOrdersCard({ data }) {
  const DS = 'tupy_act', FIELD = 'net_orders', UNIT = 'un.';
  const rows = useMemo(() => (data[DS] || []).filter(r => r[FIELD] != null), [data]);

  const [view, setView] = useState('sazonal');
  const [showEvents, setShowEvents] = useState(true);
  const [showAvgs, setShowAvgs] = useState(true);
  // Controles do modo sazonal (mesmo padrão do PriceCard)
  const years = useMemo(() => [...new Set(rows.map(r => r.year))].sort((a, b) => a - b), [rows]);
  const [selectedYears, setSelectedYears] = useState(() => years.slice(-5));
  const [showStats, setShowStats] = useState(false);
  const [showMonthEvents, setShowMonthEvents] = useState(true);
  const [chartStyle, setChartStyle] = useState('line');
  React.useEffect(() => {
    if (years.length && !selectedYears.some(y => years.includes(y))) setSelectedYears(years.slice(-5));
  }, [years.join(',')]);

  const latest = rows[rows.length - 1];
  const find = (yr, mo) => rows.find(r => r.year === yr && r.month === mo);
  const prev = latest ? find(latest.month === 1 ? latest.year - 1 : latest.year, latest.month === 1 ? 12 : latest.month - 1) : null;
  const yoyRow = latest ? find(latest.year - 1, latest.month) : null;
  const pct = (a, b) => (a == null || b == null || b === 0) ? null : (a - b) / Math.abs(b);
  const mom = pct(latest?.[FIELD], prev?.[FIELD]);
  const yoy = pct(latest?.[FIELD], yoyRow?.[FIELD]);

  // Totais anuais; o ano corrente (incompleto) compara com o mesmo período do anterior.
  const annual = useMemo(() => {
    const acc = {};
    for (const r of rows) {
      const a = acc[r.year] || (acc[r.year] = { year: r.year, value: 0, months: 0, byMonth: {} });
      a.value += r[FIELD]; a.months += 1; a.byMonth[r.month] = r[FIELD];
    }
    const list = Object.values(acc).sort((a, b) => a.year - b.year);
    return list.map(a => {
      const p = acc[a.year - 1];
      let prevSame = null;
      if (p) {
        prevSame = 0;
        for (const m of Object.keys(a.byMonth)) prevSame += p.byMonth[m] ?? 0;
      }
      return { year: a.year, value: a.value, months: a.months, prevSame };
    });
  }, [rows]);

  const complete = annual.filter(a => a.months === 12);
  const mean = arr => arr.length ? arr.reduce((s, a) => s + a.value, 0) / arr.length : null;
  const avgAll = mean(complete);
  const avgRecent = mean(complete.filter(a => a.year >= RECENT_FROM));
  const completeTo = complete[complete.length - 1]?.year;
  const ytd = annual[annual.length - 1];
  const ytdChg = ytd && ytd.months < 12 ? pct(ytd.value, ytd.prevSame) : null;

  const fmtPct = v => v == null ? '—' : (v >= 0 ? '+' : '') + (v * 100).toFixed(1) + '%';
  const deltaCls = v => `card-delta ${v == null ? '' : v >= 0 ? 'is-up' : 'is-down'}`;

  const viewToggle = (
    <div className="seg">
      {[['sazonal', 'Sazonal'], ['historico', 'Histórico']].map(([v, l]) => (
        <button key={v} className={`seg-btn ${view === v ? 'is-on' : ''}`} onClick={() => setView(v)}>{l}</button>
      ))}
    </div>
  );

  if (!rows.length) {
    return (
      <section className="card card-full" data-card-id="card-tupy-net-orders">
        <div className="card-head"><div>
          <div className="card-eyebrow">ACT Research · Caminhões Classe 8 · EUA</div>
          <h3 className="card-title">Net Orders</h3>
          <div style={{ fontSize: 13, color: 'var(--fg-dim)', marginTop: 8 }}>
            Sem dados. Atualize a planilha Caminhões.xlsm (aba ACT).
          </div>
        </div></div>
      </section>
    );
  }

  return (
    <section className="card card-full" data-card-id="card-tupy-net-orders">
      <div className="card-head">
        <div>
          <div className="card-eyebrow">ACT Research · Pedidos líquidos de caminhões Classe 8 · EUA</div>
          <h3 className="card-title">Net Orders</h3>
          <div className="card-price">
            {view === 'sazonal' ? (<>
              <span className="card-value">{fmt(latest[FIELD], { decimals: 0 })}</span>
              <span className="card-unit">{UNIT}</span>
              <span className={deltaCls(mom)}>{fmtPct(mom)}<span className="card-delta-label"> MoM</span></span>
              <span className={deltaCls(yoy)}>{fmtPct(yoy)}<span className="card-delta-label"> YoY</span></span>
              <span className="card-date">{MONTHS_PT[latest.month - 1]}/{String(latest.year).slice(-2)}</span>
            </>) : (<>
              <span className="card-value">{fmt(ytd.value, { decimals: 0 })}</span>
              <span className="card-unit">{UNIT}</span>
              {ytd.months < 12 && (
                <span className={deltaCls(ytdChg)}>{fmtPct(ytdChg)}<span className="card-delta-label"> vs. mesmo período de {ytd.year - 1}</span></span>
              )}
              <span className="card-date">
                {ytd.months < 12 ? `${ytd.year} · jan–${MONTHS_PT[ytd.months - 1].toLowerCase()}` : ytd.year}
              </span>
            </>)}
          </div>
        </div>
        <div className="card-head-right">
          {viewToggle}
          {view === 'sazonal' ? (
            <ChartControls
              years={years}
              selectedYears={selectedYears} setSelectedYears={setSelectedYears}
              showStats={showStats} setShowStats={setShowStats}
              showEvents={showMonthEvents} setShowEvents={setShowMonthEvents}
              chartStyle={chartStyle} setChartStyle={setChartStyle}
              events={NET_ORDERS_MONTH_EVENTS}
            />
          ) : (
            <div className="ctrl-btn-group">
              <button className={`ctrl-btn ${showAvgs ? 'is-on' : ''}`} onClick={() => setShowAvgs(v => !v)}>MÉDIAS</button>
              <button className={`ctrl-btn ${showEvents ? 'is-on' : ''}`} onClick={() => setShowEvents(v => !v)}>EVENTOS</button>
            </div>
          )}
        </div>
      </div>

      {view === 'sazonal' ? (
        <SeasonalChart
          data={data} dataset={DS} field={FIELD}
          selectedYears={selectedYears}
          showStats={showStats} showEvents={showMonthEvents}
          events={NET_ORDERS_MONTH_EVENTS} chartStyle={chartStyle}
          accent={TUPY_CHART_ACCENT} unit={UNIT} decimals={0}
          height={280}
        />
      ) : (
        <AnnualBarsChart
          annual={annual} events={NET_ORDERS_EVENTS}
          showEvents={showEvents} showAvgs={showAvgs}
          avgAll={avgAll} avgRecent={avgRecent} completeTo={completeTo}
          unit={UNIT}
        />
      )}
    </section>
  );
}

// Sub-abas da Tupy: por enquanto só "EUA" (ciclo de caminhões americano).
export function TupyTab({ data }) {
  return (
    <main className="main">
      <NetOrdersCard data={data}/>
    </main>
  );
}
