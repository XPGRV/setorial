import { ehCelular } from './tamanho-grafico.js'
import React from 'react'
import { Lapis, Notas, escalaContinua } from './notas-grafico.jsx'
import { Cursor, useCheio, useCursor, useTamanho } from './cursor.jsx'
import { registrarTabela } from './tabela.js'
import { MONTHS_PT, fmt, fmtCompact, useFadeOut, MARGEM, rotuloEixo } from './data-utils.jsx'
import { SeasonalChart } from './seasonal-chart.jsx'
import { ChartControls } from './price-card.jsx'
import { EdgebeeefChart, EdgebeeefControls } from './beef-us-tab.jsx'

// Aba Tupy (Capital Goods) — dados da planilha Caminhões.xlsm.
// A Tupy vende blocos e cabeçotes para motores de caminhões pesados; o ciclo
// de pedidos de caminhões Classe 8 nos EUA (ACT Research) antecipa a demanda.

const { useState, useMemo } = React;

// Ano corrente em verde, padrão dos gráficos sazonais da dashboard.
const TUPY_CHART_ACCENT = 'var(--accent)';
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

function AnnualBarsChart({ annual, events, showEvents, showAvgs, avgAll, avgRecent, completeTo, unit, seriesLabel = 'Net Orders', patternId = 'tupy-ytd-hatch' }) {
  const cursor = useCursor();
  const { W, H } = useTamanho(260, cursor);
  const padL = MARGEM.esq, padR = MARGEM.dir, padT = 26, padB = 30;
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

  registrarTabela(cursor, () => ({
    cabeca: 'Ano', colunas: [{ nome: seriesLabel, un: unit, casas: 0 }],
    linhas: [...annual].reverse().map(a => ({ rotulo: String(a.year), copia: String(a.year), valores: [a.value] })),
  }));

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
      <svg {...cursor.svg()} data-area={`${padL} ${padT} ${W - padR} ${H - padB}`} viewBox={`0 0 ${W} ${H}`} className="chart-svg" preserveAspectRatio="xMidYMid meet"
        onMouseMove={onMove} onMouseLeave={() => { setHover(null); setHoverEvent(null); }}>
        <defs>
          <pattern id={patternId} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="5" height="5" fill={BAR_COLOR} opacity="0.25"/>
            <line x1="0" y1="0" x2="0" y2="5" stroke={BAR_COLOR} strokeWidth="2.2"/>
          </pattern>
        </defs>

        <g className="grid">
          {ticks.map(t => (
            <g key={t}>
              <line x1={padL} x2={W - padR} y1={y(t)} y2={y(t)} data-y={t} className="grid-line"/>
              <text x={W - padR + 8} y={y(t)} data-y={t} className="tick-label" textAnchor="start" dominantBaseline="middle">
                {rotuloEixo(ticks)(t)}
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
                fill={partial ? `url(#${patternId})` : isHover ? BAR_COLOR_HOVER : BAR_COLOR}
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
            <text key={a.year} x={xMid(a.year)} data-x={a.year} y={H - padB + 16} className="tick-label" textAnchor="middle"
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
              <span className="hover-year">{seriesLabel}</span>
              <span className="hover-val" data-v={hovered.value}>{fmtUn(hovered.value)}<span className="hover-unit"> {unit}</span></span>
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
          {seriesLabel} no ano
        </span>
        {annual.some(a => a.months < 12) && (
          <span className="legend-year" style={{ padding: '2px 6px' }}>
            <svg width="10" height="10"><rect width="10" height="10" fill={`url(#${patternId})`} stroke={BAR_COLOR}/></svg>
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

// ── Card de volume mensal ACT (Net Orders, Builds): Sazonal + Histórico anual ─
function NetOrdersCard({ data, field = 'net_orders', title = 'Net Orders', cardId = 'card-tupy-net-orders',
  eyebrow = 'ACT Research · Pedidos líquidos de caminhões Classe 8 · EUA',
  events = NET_ORDERS_EVENTS, monthEvents = NET_ORDERS_MONTH_EVENTS }) {
  const DS = 'tupy_act', FIELD = field, UNIT = 'un.';
  const hasEvents = events.length > 0;
  const rows = useMemo(() => (data[DS] || []).filter(r => r[FIELD] != null), [data, FIELD]);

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

  const fmtPct = v => v == null ? '—' : (v >= 0 ? '+' : '') + (v * 100).toFixed(1).replace('.', ',') + '%';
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
      <section className="card card-full" data-card-id={cardId}>
        <div className="card-head"><div>
          <div className="card-eyebrow">{eyebrow}</div>
          <h3 className="card-title">{title}</h3>
          <div style={{ fontSize: 13, color: 'var(--fg-dim)', marginTop: 8 }}>
            Sem dados. Atualize a planilha Caminhões.xlsm (aba ACT).
          </div>
        </div></div>
      </section>
    );
  }

  return (
    <section className="card card-full" data-card-id={cardId}>
      <div className="card-head">
        <div>
          <div className="card-eyebrow">{eyebrow}</div>
          <h3 className="card-title">{title}</h3>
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
              events={monthEvents}
            />
          ) : (
            <div className="ctrl-btn-group">
              <button className={`ctrl-btn ${showAvgs ? 'is-on' : ''}`} onClick={() => setShowAvgs(v => !v)}>Médias</button>
              {hasEvents && <button className={`ctrl-btn ${showEvents ? 'is-on' : ''}`} onClick={() => setShowEvents(v => !v)}>Eventos</button>}
            </div>
          )}
        </div>
      </div>

      {view === 'sazonal' ? (
        <SeasonalChart
          data={data} dataset={DS} field={FIELD}
          selectedYears={selectedYears}
          showStats={showStats} showEvents={showMonthEvents}
          events={monthEvents} chartStyle={chartStyle}
          accent={TUPY_CHART_ACCENT} unit={UNIT} decimals={0}
          height={260} notas={cardId}
        />
      ) : (
        <AnnualBarsChart
          annual={annual} events={events}
          showEvents={hasEvents && showEvents} showAvgs={showAvgs}
          avgAll={avgAll} avgRecent={avgRecent} completeTo={completeTo}
          unit={UNIT} seriesLabel={title} patternId={`${cardId}-ytd`}
        />
      )}
    </section>
  );
}

// ── Card Frete Spot Van: foco no Linehaul (WKDTVNRT − TRUCCHAR) ─────────────
// Linehaul = frete bruto menos o diesel: é o que remunera o frotista e
// sinaliza aperto de capacidade (e portanto pedidos de caminhão à frente).
// Contínuo segue o layout do Bloomberg: painel de cima com frete bruto (eixo
// esquerdo) e diesel (eixo direito); painel de baixo, maior, com o Linehaul.
const FM = {
  linehaul:    { key: 'linehaul',    label: 'Linehaul',    color: 'var(--accent)', desc: 'frete bruto − diesel' },
  van_spot:    { key: 'van_spot',    label: 'Frete bruto', color: 'var(--serie-neutra)', desc: 'WKDTVNRT · spot van' },
  diesel_mile: { key: 'diesel_mile', label: 'Diesel',      color: 'oklch(0.78 0.16 70)',  desc: 'TRUCCHAR · diesel por milha' },
};
const FREIGHT_UNIT = 'US$/milha';
const _DOY = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
const tOf = r => r.year + (_DOY[r.month - 1] + r.day - 1) / 365.25;
const fmt2 = v => v == null ? '—' : Number(v).toFixed(2).replace('.', ',');
const fmtDate = r => `${String(r.day).padStart(2, '0')}/${String(r.month).padStart(2, '0')}/${String(r.year).slice(-2)}`;

function axisRange(vals, padFrac = 0.08, target = 4) {
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (!isFinite(lo)) { lo = 0; hi = 1; }
  const pad = (hi - lo) * padFrac || 0.1;
  const step = niceStep(hi - lo + 2 * pad, target);
  const min = Math.floor((lo - pad) / step) * step, max = Math.ceil((hi + pad) / step) * step;
  const ticks = []; for (let v = min; v <= max + step * 0.01; v += step) ticks.push(+v.toFixed(6));
  return { min, max, ticks };
}

function FreightPanels({ rows, showAvg, notas = null }) {
  const cursor = useCursor();
  const { W } = useTamanho(260, cursor), cheia = useCheio(cursor)?.altura;
  const padL = MARGEM.dupla, padR = MARGEM.dir;
  // em tela cheia, os dois painéis crescem na mesma proporção
  const escala = cheia ? Math.max(1, (cheia - 56) / 230) : 1;
  const topT = 10, topH = 80 * escala, gap = 20, botH = 150 * escala, axisH = 26;
  const botT = topT + topH + gap;
  const H = botT + botH + axisH;
  const chartW = W - padL - padR;
  const setHover = cursor.definir;

  const pts = rows.filter(r => r.linehaul != null);
  if (pts.length < 2) return <div className="chart-wrap" style={{ height: 200 }}/>;
  const t0 = tOf(pts[0]), t1 = tOf(pts[pts.length - 1]);
  const x = t => padL + ((t - t0) / (t1 - t0 || 1)) * chartW;

  const L = FM.linehaul, B = FM.van_spot, D = FM.diesel_mile;
  const rB = axisRange(pts.map(r => r.van_spot), 0.06, 4);
  const rD = axisRange(pts.map(r => r.diesel_mile), 0.06, 4);
  const rL = axisRange(pts.map(r => r.linehaul), 0.08, 5);
  const yB = v => topT + (1 - (v - rB.min) / (rB.max - rB.min)) * topH;
  const yD = v => topT + (1 - (v - rD.min) / (rD.max - rD.min)) * topH;
  const yL = v => botT + (1 - (v - rL.min) / (rL.max - rL.min)) * botH;
  const path = (f, y) => pts.map((r, i) => `${i ? 'L' : 'M'}${x(tOf(r)).toFixed(1)},${y(f(r)).toFixed(1)}`).join(' ');
  const lPath = path(r => r.linehaul, yL);
  const lArea = `${lPath} L${x(t1).toFixed(1)},${botT + botH} L${x(t0).toFixed(1)},${botT + botH} Z`;
  const avg = pts.reduce((s, r) => s + r.linehaul, 0) / pts.length;

  const span = t1 - t0;
  const xTicks = [];
  const every = span > 8 ? 2 : 1;
  for (let yr = Math.ceil(t0); yr <= t1; yr++) if ((yr % every) === 0 || every === 1) xTicks.push({ t: yr, label: String(yr) });
  if (span < 3.5) for (let yr = Math.floor(t0); yr <= t1; yr++) if (yr + 0.5 > t0 && yr + 0.5 < t1) xTicks.push({ t: yr + 0.5, label: `jul/${String(yr).slice(-2)}` });

  const onMove = e => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) * (W / rect.width);
    const t = t0 + ((px - padL) / chartW) * (t1 - t0);
    let best = null, bd = Infinity;
    for (const r of pts) { const d = Math.abs(tOf(r) - t); if (d < bd) { bd = d; best = r; } }
    setHover(best);
  };
  const gid = 'tupy-linehaul-grad';

  const cima = `${padL} ${topT} ${W - padR} ${topT + topH}`, baixo = `${padL} ${botT} ${W - padR} ${botT + botH}`;
  const eixoNotas = (m, r, y, area, lado) => ({ chave: m.key, nome: m.label, un: FREIGHT_UNIT, casas: 2, fmt: fmt2, y, area, lado, valorEm: py => r.min + (1 - (py - area[1]) / (area[3] - area[1])) * (r.max - r.min) });
  const deCima = [padL, topT, W - padR, topT + topH], deBaixo = [padL, botT, W - padR, botT + botH];
  const escalaNotas = notas && escalaContinua({
    linhas: pts, campos: [L, { ...B, eixo: 1 }, { ...D, eixo: 2 }], foco: null, area: [padL, topT, W - padR, botT + botH], W, H, fixo: true,
    t: tOf, xDe: x, tEm: px => t0 + ((px - padL) / chartW) * (t1 - t0),
    eixos: [eixoNotas(L, rL, yL, deBaixo), eixoNotas(B, rB, yB, deCima, 'e'), eixoNotas(D, rD, yD, deCima)],
  });

  return (
    <div className="chart-wrap">
      <svg {...cursor.svg(true)} data-area={baixo} viewBox={`0 0 ${W} ${H}`} className="chart-svg" preserveAspectRatio="xMidYMid meet"
        onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
        <defs>
          <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor={L.color} stopOpacity="0.28"/>
            <stop offset="100%" stopColor={L.color} stopOpacity="0"/>
          </linearGradient>
        </defs>

        {/* Painel de cima: frete bruto (eixo esq.) e diesel (eixo dir.) */}
        <g className="grid" data-area={cima}>
          {rB.ticks.map(t => (
            <g key={'b' + t}>
              <line x1={padL} x2={W - padR} y1={yB(t)} y2={yB(t)} data-y={t} data-eixo="b" className="grid-line"/>
              <text x={padL - 8} y={yB(t)} data-y={t} data-eixo="b" className="tick-label" textAnchor="end" dominantBaseline="middle" style={{ fill: B.color, opacity: 0.75 }}>{rotuloEixo(rB.ticks)(t)}</text>
            </g>
          ))}
          {rD.ticks.map(t => (
            <text key={'d' + t} x={W - padR + 8} y={yD(t)} data-y={t} data-eixo="d" className="tick-label" textAnchor="start" dominantBaseline="middle" style={{ fill: D.color, opacity: 0.85 }}>{rotuloEixo(rD.ticks)(t)}</text>
          ))}
        </g>
        <path data-area={cima} data-eixo="d" d={path(r => r.diesel_mile, yD)} fill="none" stroke={D.color} strokeWidth="1.3" strokeLinejoin="round"/>
        <path data-area={cima} data-eixo="b" d={path(r => r.van_spot, yB)} fill="none" stroke={B.color} strokeWidth="1.3" strokeLinejoin="round"/>

        {/* Painel de baixo: Linehaul */}
        <g className="grid">
          {rL.ticks.map(t => (
            <g key={'l' + t}>
              <line x1={padL} x2={W - padR} y1={yL(t)} y2={yL(t)} data-y={t} className="grid-line"/>
              <text x={W - padR + 8} y={yL(t)} data-y={t} className="tick-label" textAnchor="start" dominantBaseline="middle">{rotuloEixo(rL.ticks)(t)}</text>
            </g>
          ))}
        </g>
        <line x1={padL} x2={W - padR} y1={botT - gap / 2} y2={botT - gap / 2} stroke="var(--border)" strokeWidth="1"/>
        <path d={lArea} fill={`url(#${gid})`}/>
        <path d={lPath} fill="none" stroke={L.color} strokeWidth="1.8" strokeLinejoin="round"/>
        {showAvg && (<>
          <line x1={padL} x2={W - padR} y1={yL(avg)} y2={yL(avg)} stroke="var(--fg)" strokeOpacity="0.45" strokeDasharray="4 4"/>
          <text x={padL + 4} y={yL(avg) - 4} style={{ fontFamily: 'var(--font-mono)', fontSize: 11, fill: 'var(--fg-dim)', stroke: 'var(--bg-panel)', strokeWidth: 4, paintOrder: 'stroke' }}>média do período · {fmt2(avg)}</text>
        </>)}

        <g className="x-ticks">
          {xTicks.map(tk => (
            <text key={tk.t} x={x(tk.t)} data-x={tk.t} y={H - 8} className="tick-label" textAnchor="middle">{tk.label}</text>
          ))}
        </g>
        <line x1={padL} x2={W - padR} y1={botT + botH} y2={botT + botH} className="axis-line"/>

        {notas && <Notas graf={notas} escala={escalaNotas}/>}
        <g className="ms-cursor"><Cursor de={cursor}>{hover => { const hx = hover ? x(tOf(hover)) : 0; return hover && (
          <g>
            <line x1={hx} x2={hx} y1={topT} y2={botT + botH} stroke="var(--fg)" strokeOpacity="0.25"/>
            <circle cx={hx} cy={yB(hover.van_spot)} r="3" fill="var(--bg)" stroke={B.color} strokeWidth="1.6"/>
            <circle cx={hx} cy={yD(hover.diesel_mile)} r="3" fill="var(--bg)" stroke={D.color} strokeWidth="1.6"/>
            <circle cx={hx} cy={yL(hover.linehaul)} r="4" fill="var(--bg)" stroke={L.color} strokeWidth="2"/>
          </g>
        ) }}</Cursor></g>
      </svg>
      {notas && <Lapis graf={notas} escala={escalaNotas}/>}
      <Cursor de={cursor}>{hover => { const hx = hover ? x(tOf(hover)) : 0; return hover && (
        <div className="hover-card" style={{
          left: `${(hx / W * 100).toFixed(1)}%`, top: Math.round(H * 0.42),
          transform: hx > W * 0.7 ? 'translateX(calc(-100% - 16px))' : 'translateX(16px)',
        }}>
          <div className="hover-month" style={{ color: 'var(--fg)' }}>Semana de {fmtDate(hover)}</div>
          <div className="hover-rows">
            {[L, B, D].map(m => (
              <div key={m.key} className="hover-row">
                <span className="hover-year" style={{ color: m.color }}>{m.label}</span>
                <span className="hover-val" data-v={hover[m.key]}>{fmt2(hover[m.key])}<span className="hover-unit"> {FREIGHT_UNIT}</span></span>
              </div>
            ))}
            <div className="hover-row hover-stat">
              <span className="hover-year">Diesel no frete</span>
              <span className="hover-val">{Math.round(hover.diesel_mile / hover.van_spot * 100)}%</span>
            </div>
          </div>
        </div>
      ) }}</Cursor>
    </div>
  );
}

function FreightCard({ data }) {
  const rows = useMemo(() => (data.tupy_freight_weekly || []).filter(r => r.linehaul != null), [data]);
  const [view, setView] = useState('sazonal');
  // Sazonal (Linehaul)
  const byYear = useMemo(() => {
    const out = {};
    for (const r of rows) (out[r.year] = out[r.year] || []).push({ doy: _DOY[r.month - 1] + r.day, mes: r.month, dia: r.day, value: r.linehaul });
    return out;
  }, [rows]);
  const allYears = useMemo(() => Object.keys(byYear).map(Number).sort((a, b) => a - b), [byYear]);
  const [selectedYears, setSelectedYears] = useState(() => allYears.slice(-5));
  const [chartStyle, setChartStyle] = useState('line');
  const [showStats, setShowStats] = useState(false);
  const [showEvents, setShowEvents] = useState(false);
  const [pinnedYear, setPinnedYear] = useState(null);
  React.useEffect(() => {
    if (allYears.length && !selectedYears.some(y => allYears.includes(y))) setSelectedYears(allYears.slice(-5));
  }, [allYears.join(',')]);
  React.useEffect(() => { setPinnedYear(null); }, [selectedYears.join(',')]);
  // Contínuo
  const [range, setRange] = useState('all');
  const [showAvg, setShowAvg] = useState(true);
  const histRows = useMemo(() => {
    if (!rows.length || range === 'all') return rows;
    const cut = tOf(rows[rows.length - 1]) - parseInt(range);
    return rows.filter(r => tOf(r) > cut);
  }, [rows, range]);

  if (!rows.length) {
    return (
      <section className="card card-full" data-card-id="card-tupy-freight">
        <div className="card-head"><div>
          <div className="card-eyebrow">Bloomberg · Frete Spot · Frete bruto (WKDTVNRT Index) − Diesel (TRUCCHAR Index)</div>
          <h3 className="card-title">Frete Linehaul</h3>
          <div style={{ fontSize: 13, color: 'var(--fg-dim)', marginTop: 8 }}>Sem dados. Atualize a planilha Caminhões.xlsm (aba BBG_Dados).</div>
        </div></div>
      </section>
    );
  }

  const last = rows[rows.length - 1];
  const tl = tOf(last);
  let ago = null, bd = Infinity;
  for (const r of rows) { const d = Math.abs(tOf(r) - (tl - 1)); if (d < bd) { bd = d; ago = r; } }
  const prevW = rows[rows.length - 2];
  const pct = (a, b) => (a == null || b == null || b === 0) ? null : (a - b) / Math.abs(b);
  const wow = pct(last.linehaul, prevW?.linehaul);
  const yoy = bd < 0.05 ? pct(last.linehaul, ago?.linehaul) : null;
  const fmtPct = v => v == null ? '—' : (v >= 0 ? '+' : '') + (v * 100).toFixed(1).replace('.', ',') + '%';
  const deltaCls = v => `card-delta ${v == null ? '' : v >= 0 ? 'is-up' : 'is-down'}`;
  const share = last.diesel_mile != null ? Math.round(last.diesel_mile / last.van_spot * 100) : null;

  return (
    <section className="card card-full" data-card-id="card-tupy-freight">
      <div className="card-head">
        <div>
          <div className="card-eyebrow">Bloomberg · Frete Spot · Frete bruto (WKDTVNRT Index) − Diesel (TRUCCHAR Index)</div>
          <h3 className="card-title">Frete Linehaul</h3>
          <div className="card-price">
            <span className="card-value">{fmt2(last.linehaul)}</span>
            <span className="card-unit">{FREIGHT_UNIT}</span>
            <span className={deltaCls(wow)}>{fmtPct(wow)}<span className="card-delta-label"> WoW</span></span>
            <span className={deltaCls(yoy)}>{fmtPct(yoy)}<span className="card-delta-label"> YoY</span></span>
            <span className="card-date">{fmtDate(last)}</span>
          </div>
          <div style={{ display: 'flex', gap: 16, marginTop: 6, fontSize: 12, color: 'var(--fg-dim)', fontVariantNumeric: 'tabular-nums' }}>
            <span><span style={{ color: FM.van_spot.color }}>Frete bruto</span> {fmt2(last.van_spot)}</span>
            <span>Diesel {fmt2(last.diesel_mile)}{share != null && ` (${share}% do frete)`}</span>
          </div>
        </div>
        <div className="card-head-right">
          <div className="seg">
            {[['sazonal', 'Sazonal'], ['continuo', 'Contínuo']].map(([v, l]) => (
              <button key={v} className={`seg-btn ${view === v ? 'is-on' : ''}`} onClick={() => setView(v)}>{l}</button>
            ))}
          </div>
          {view === 'sazonal' ? (
            <EdgebeeefControls
              years={allYears}
              selectedYears={selectedYears} setSelectedYears={setSelectedYears}
              showStats={showStats} setShowStats={setShowStats}
              showEvents={showEvents} setShowEvents={setShowEvents}
              chartStyle={chartStyle} setChartStyle={setChartStyle}
            />
          ) : (<>
            <div className="year-seg">
              {[['3a', '3'], ['5a', '5'], ['10a', '10'], ['Todos', 'all']].map(([l, v]) => (
                <button key={v} className={`year-seg-btn ${range === v ? 'is-on' : ''}`} onClick={() => setRange(v)}>{l}</button>
              ))}
            </div>
            <div className="ctrl-btn-group">
              <button className={`ctrl-btn ${showAvg ? 'is-on' : ''}`} onClick={() => setShowAvg(v => !v)}>Média</button>
            </div>
          </>)}
        </div>
      </div>

      {view === 'sazonal' ? (
        <EdgebeeefChart
          byYear={byYear} allYears={allYears}
          selectedYears={selectedYears}
          pinnedYear={pinnedYear} setPinnedYear={setPinnedYear}
          chartStyle={chartStyle}
          showStats={showStats} showEvents={false} events={[]}
          accent={TUPY_CHART_ACCENT}
          unit={FREIGHT_UNIT} decimals={2}
          chartId="tupy-linehaul" notas="card-tupy-freight|s"
        />
      ) : (<>
        <FreightPanels rows={histRows} showAvg={showAvg} notas="card-tupy-freight"/>
        <div className="ciclo-legend">
          {[FM.linehaul, FM.van_spot, FM.diesel_mile].map(f => (
            <span key={f.key} className="legend-year" style={{ padding: '2px 6px' }}>
              <span className="legend-line" style={{ background: f.color }}/>{f.label} · {f.desc}
            </span>
          ))}
          <span style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center' }}><span data-ds-slot="" style={{ display: 'flex', alignItems: 'center' }}/></span>
        </div>
      </>)}
    </section>
  );
}


// ── Gráfico contínuo mensal genérico (barras + linhas, eixo duplo) ───────────
// Usado por Book-to-Bill, Backlog, Inventory e Ciclo do Caminhão. Série:
// { key, label, color, type: 'bar' | 'line', axis: 'left' | 'right', width, desc }
const tMonth = r => r.year + (r.month - 1) / 12;
const ptNum = (v, d) => v == null || !isFinite(v) ? '—' : Number(v).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const COMBO_RANGES = [['3a', '3'], ['5a', '5'], ['10a', '10'], ['Todos', 'all']];

function niceAxis(maxV, target = 5) {
  const top = maxV > 0 ? maxV * 1.08 : 1;
  const step = niceStep(top, target);
  const max = Math.ceil(top / step) * step;
  const ticks = []; for (let v = 0; v <= max + step * 0.01; v += step) ticks.push(+v.toFixed(6));
  return { max, ticks };
}

function ComboChart({ rows, series, visible, leftFmt, rightFmt, refLines = [], height = 260, chartId, actualUntil = null, notas = null }) {
  const cursor = useCursor();
  const { W, H } = useTamanho(height, cursor);
  const shown = series.filter(s => visible[s.key]);
  const hasRight = shown.some(s => s.axis === 'right');
  const padL = hasRight ? MARGEM.dupla : MARGEM.esq, padR = MARGEM.dir, padT = 12, padB = 30;
  const chartW = W - padL - padR, chartH = H - padT - padB;
  const setHover = cursor.definir;

  const pts = rows.filter(r => shown.some(s => r[s.key] != null));
  // a entrada das barras é decidida uma vez: trocar o período não as faz nascer de novo
  const muitas = React.useRef(pts.length > 160).current;
  if (pts.length < 2) return <div className="chart-wrap" style={{ height: 200 }}/>;
  const t0 = tMonth(pts[0]), t1 = tMonth(pts[pts.length - 1]);
  const slot = chartW / ((t1 - t0) * 12 + 1);
  const x = t => padL + slot / 2 + ((t - t0) * 12) * slot;
  const maxOf = axis => Math.max(0, ...pts.flatMap(r => shown.filter(s => s.axis === axis).map(s => r[s.key] ?? 0)),
    ...refLines.filter(l => l.axis === axis).map(l => l.value));
  const aL = niceAxis(maxOf('left')), aR = niceAxis(maxOf('right'));
  const yL = v => padT + (1 - v / aL.max) * chartH;
  const yR = v => padT + (1 - v / aR.max) * chartH;
  const yOf = s => s.axis === 'right' ? yR : yL;

  // part: 'all' | 'actual' (até actualUntil) | 'proj' (de actualUntil em diante)
  const linePath = (s, part = 'all') => {
    const y = yOf(s); let d = '', pen = false;
    for (const r of pts) {
      const t = tMonth(r), v = r[s.key];
      if (part === 'actual' && t > actualUntil + 1e-6) break;
      if (part === 'proj' && t < actualUntil - 1e-6) continue;
      if (v == null) { pen = false; continue; }
      d += `${pen ? 'L' : 'M'}${x(t).toFixed(1)},${y(v).toFixed(1)}`; pen = true;
    }
    return d;
  };
  const splitAt = actualUntil != null && actualUntil >= t0 && actualUntil < t1;
  const bars = shown.filter(s => s.type === 'bar');
  const barW = Math.max(0.8, slot * 0.72 / Math.max(bars.length, 1));

  const span = t1 - t0;
  const every = span > 24 ? 4 : span > 12 ? 2 : 1;
  const xTicks = [];
  for (let yr = Math.ceil(t0); yr <= t1; yr++) if (yr % every === 0) xTicks.push(yr);

  const onMove = e => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) * (W / rect.width);
    const i = Math.round((px - padL - slot / 2) / slot);
    const t = t0 + i / 12;
    setHover(pts.find(r => Math.abs(tMonth(r) - t) < 1 / 24) || null);
  };
  const eixo = (a, f) => f === fmtPctAxis ? v => rotuloEixo(a.ticks.map(t => t * 100), '%')(v * 100) : rotuloEixo(a.ticks);
  const fmtFor = s => s.axis === 'right' ? rightFmt : leftFmt;

  const eixoNotas = (a, f, y, chave, lado) => {
    const pct = f === fmtPctAxis, mult = pct ? 100 : 1;
    return { chave, un: pct ? '%' : '', lado, mult, casas: pct ? 3 : f === fmtK ? 0 : 2, fmt: f, y, valorEm: py => (1 - (py - padT) / chartH) * a.max };
  };
  const escalaNotas = notas && escalaContinua({
    linhas: pts, foco: null, area: [padL, padT, W - padR, H - padB], W, H, fixo: true, t: tMonth, xDe: x, tEm: px => t0 + (px - padL - slot / 2) / slot / 12,
    campos: shown.map(s => ({ ...s, eixo: s.axis === 'right' ? 1 : 0 })),
    eixos: [eixoNotas(aL, leftFmt, yL, 'esq', hasRight ? 'e' : 'd'), ...(hasRight ? [eixoNotas(aR, rightFmt, yR, 'dir')] : [])],
  });

  return (
    <div className="chart-wrap">
      <svg {...cursor.svg(true)} data-area={`${padL} ${padT} ${W - padR} ${H - padB}`} viewBox={`0 0 ${W} ${H}`} className="chart-svg" preserveAspectRatio="xMidYMid meet"
        onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
        <g className="grid">
          {aL.ticks.map(t => (
            <g key={'l' + t}>
              <line x1={padL} x2={W - padR} y1={yL(t)} y2={yL(t)} data-y={t} className="grid-line"/>
              <text x={hasRight ? padL - 8 : W - padR + 8} y={yL(t)} data-y={t} className="tick-label"
                textAnchor={hasRight ? 'end' : 'start'} dominantBaseline="middle">{eixo(aL, leftFmt)(t)}</text>
            </g>
          ))}
          {hasRight && aR.ticks.map(t => (
            <text key={'r' + t} x={W - padR + 8} y={yR(t)} data-y={t} data-eixo="d" className="tick-label" textAnchor="start" dominantBaseline="middle">{eixo(aR, rightFmt)(t)}</text>
          ))}
        </g>
        {bars.map((s, bi) => (
          <g key={s.key} data-eixo={s.axis === 'right' ? 'd' : undefined}>
            {pts.map(r => r[s.key] != null && (
              <rect key={tMonth(r)} className={muitas ? 'rx-bar rx-no-anim' : 'rx-bar'} x={x(tMonth(r)) - (bars.length * barW) / 2 + bi * barW} y={yOf(s)(r[s.key])}
                width={barW} height={Math.max(0, padT + chartH - yOf(s)(r[s.key]))}
                fill={s.color} fillOpacity={s.opacity ?? 0.5}/>
            ))}
          </g>
        ))}
        {refLines.map((l, i) => (
          <g key={i} data-eixo={l.axis === 'right' ? 'd' : undefined}>
            <line x1={padL} x2={W - padR} y1={(l.axis === 'right' ? yR : yL)(l.value)} y2={(l.axis === 'right' ? yR : yL)(l.value)}
              stroke="var(--fg)" strokeOpacity="0.45" strokeDasharray="4 4"/>
          </g>
        ))}
        {splitAt && (<>
          <line x1={x(actualUntil)} x2={x(actualUntil)} y1={padT} y2={padT + chartH} stroke="var(--fg)" strokeOpacity="0.3" strokeDasharray="2 3"/>
          <text x={x(actualUntil) + (W - padR - x(actualUntil) < (ehCelular() ? 100 : 80) ? -5 : 5)} textAnchor={W - padR - x(actualUntil) < (ehCelular() ? 100 : 80) ? 'end' : 'start'} y={padT + 10} style={{ fontFamily: 'var(--font-mono)', fontSize: ehCelular() ? 15 : 12, fill: 'var(--fg-dim)' }}>projeção →</text>
        </>)}
        {shown.filter(s => s.type === 'line').map(s => splitAt ? (
          <g key={s.key} data-eixo={s.axis === 'right' ? 'd' : undefined}>
            <path d={linePath(s, 'actual')} fill="none" stroke={s.color} strokeWidth={s.width ?? 1.8} strokeLinejoin="round" strokeLinecap="round"/>
            <path d={linePath(s, 'proj')} fill="none" stroke={s.color} strokeWidth={s.width ?? 1.8} strokeDasharray="4 4" strokeLinecap="butt"/>
          </g>
        ) : (
          <path key={s.key} data-eixo={s.axis === 'right' ? 'd' : undefined} d={linePath(s)} fill="none" stroke={s.color} strokeWidth={s.width ?? 1.8}
            strokeLinejoin="round" strokeLinecap="round"/>
        ))}
        <g className="x-ticks">
          {xTicks.map(yr => (
            <text key={yr} x={x(yr)} data-x={yr} y={H - padB + 16} className="tick-label" textAnchor="middle">{yr}</text>
          ))}
        </g>
        <line x1={padL} x2={W - padR} y1={padT + chartH} y2={padT + chartH} className="axis-line"/>
        {notas && <Notas graf={notas} escala={escalaNotas}/>}
        <g className="ms-cursor"><Cursor de={cursor}>{hover => { const hx = hover ? x(tMonth(hover)) : 0; return hover && (
          <g>
            <line x1={hx} x2={hx} y1={padT} y2={padT + chartH} stroke="var(--fg)" strokeOpacity="0.25"/>
            {shown.filter(s => s.type === 'line' && hover[s.key] != null).map(s => (
              <circle key={s.key} cx={hx} cy={yOf(s)(hover[s.key])} r="3.5" fill="var(--bg)" stroke={s.color} strokeWidth="1.8"/>
            ))}
          </g>
        ) }}</Cursor></g>
      </svg>
      {notas && <Lapis graf={notas} escala={escalaNotas}/>}
      <Cursor de={cursor}>{hover => { const hx = hover ? x(tMonth(hover)) : 0; return hover && (
        <div className="hover-card" style={{
          left: `${(hx / W * 100).toFixed(1)}%`, top: 20,
          transform: hx > W * 0.68 ? 'translateX(calc(-100% - 16px))' : 'translateX(16px)',
        }}>
          <div className="hover-month" style={{ color: 'var(--fg)' }}>{MONTHS_PT[hover.month - 1]}/{hover.year}</div>
          <div className="hover-rows">
            {shown.map(s => (
              <div key={s.key} className="hover-row">
                <span className="hover-year" style={{ color: s.color }}>{s.label}</span>
                <span className="hover-val" data-v={hover[s.key]}>{fmtFor(s)(hover[s.key])}</span>
              </div>
            ))}
          </div>
        </div>
      ) }}</Cursor>
    </div>
  );
}

// Card contínuo: cabeçalho com o último valor de cada série, janelas de tempo,
// e (opcional) botões para ligar/desligar séries.
function ComboCard({ cardId, title, eyebrow, rows, series, leftFmt, rightFmt, refLines, toggles = false, note, height, actualUntil, headerAll = false, mainLabel = true }) {
  const [range, setRange] = useState('10');
  const [visible, setVisible] = useState(() => Object.fromEntries(series.map(s => [s.key, s.defaultOn !== false])));
  const filtered = useMemo(() => {
    if (range === 'all') return rows;
    const end = tMonth(rows[rows.length - 1]);
    return rows.filter(r => tMonth(r) > end - parseInt(range));
  }, [rows, range]);
  const toggle = k => setVisible(v => {
    const next = { ...v, [k]: !v[k] };
    return Object.values(next).some(Boolean) ? next : v;
  });

  if (!rows.length) {
    return (
      <section className="card card-full" data-card-id={cardId}>
        <div className="card-head"><div>
          <div className="card-eyebrow">{eyebrow}</div>
          <h3 className="card-title">{title}</h3>
          <div style={{ fontSize: 13, color: 'var(--fg-dim)', marginTop: 8 }}>Sem dados. Atualize a planilha Caminhões.xlsm (aba ACT).</div>
        </div></div>
      </section>
    );
  }

  const lastOf = k => { for (let i = rows.length - 1; i >= 0; i--) if (rows[i][k] != null) return rows[i]; return null; };
  const main = series[0];
  const mainRow = lastOf(main.key);

  return (
    <section className="card card-full" data-card-id={cardId}>
      <div className="card-head">
        <div>
          <div className="card-eyebrow">{eyebrow}</div>
          <h3 className="card-title">{title}</h3>
          <div className="card-price" style={{ alignItems: 'baseline' }}>
            <span className="card-value">{(main.axis === 'right' ? rightFmt : leftFmt)(mainRow?.[main.key])}</span>
            {mainLabel && <span style={{ fontSize: 11, color: 'var(--fg-dim)' }}>{main.label}</span>}
            {headerAll && series.slice(1).map(s => {
              const r = lastOf(s.key);
              return r && (
                <span key={s.key} style={{ display: 'inline-flex', alignItems: 'baseline', gap: 4, fontVariantNumeric: 'tabular-nums' }}>
                  <span style={{ fontSize: 15, color: 'var(--fg)' }}>{(s.axis === 'right' ? rightFmt : leftFmt)(r[s.key])}</span>
                  <span style={{ fontSize: 11, color: 'var(--fg-dim)' }}>{s.label}</span>
                </span>
              );
            })}
            {mainRow && <span className="card-date" style={{ marginLeft: 0, top: 0 }}>{MONTHS_PT[mainRow.month - 1]}/{String(mainRow.year).slice(-2)}</span>}
          </div>
        </div>
        <div className="card-head-right">
          <div className="year-seg">
            {COMBO_RANGES.map(([l, v]) => (
              <button key={v} className={`year-seg-btn ${range === v ? 'is-on' : ''}`} onClick={() => setRange(v)}>{l}</button>
            ))}
          </div>
          {toggles && (
            <div className="ctrl-btn-group">
              {series.map(s => (
                <button key={s.key} className={`ctrl-btn ${visible[s.key] ? 'is-on' : ''}`} onClick={() => toggle(s.key)}>{s.short || s.label}</button>
              ))}
            </div>
          )}
        </div>
      </div>
      <ComboChart rows={filtered} series={series} visible={visible} leftFmt={leftFmt} rightFmt={rightFmt}
        refLines={refLines} height={height} chartId={cardId} actualUntil={actualUntil} notas={cardId}/>
      <div className="ciclo-legend">
        {series.map(s => (
          <span key={s.key} className="legend-year" onClick={() => toggle(s.key)}
            style={{ padding: '2px 6px', cursor: 'pointer', userSelect: 'none', opacity: visible[s.key] ? 1 : 0.35 }}>
            {s.type === 'bar'
              ? <span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 2, background: s.color, opacity: 0.7 }}/>
              : <span className="legend-line" style={{ background: s.color }}/>}
            {s.label}{s.desc ? ` · ${s.desc}` : ''}
          </span>
        ))}
        {refLines?.map(l => (
          <span key={l.label} className="legend-year" style={{ padding: '2px 6px' }}>
            <span style={{ display: 'inline-block', width: 16, borderTop: '2px dashed var(--fg-dim)', verticalAlign: 'middle', marginRight: 6 }}/>{l.label}
          </span>
        ))}
        <span style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 10 }}>
          {note && <span className="legend-year" style={{ padding: '2px 6px', opacity: 0.7 }}>{note}</span>}
          <span data-ds-slot="" style={{ display: 'flex', alignItems: 'center' }}/>
        </span>
      </div>
    </section>
  );
}

const C_BLUE  = 'oklch(0.66 0.13 245)';
const C_RED   = 'oklch(0.66 0.20 25)';
const C_GREEN = TUPY_CHART_ACCENT;     // linha principal: verde padrão da dashboard
const C_ORANGE = 'oklch(0.74 0.16 55)';
const C_GREY  = 'oklch(0.70 0.01 260)';
const fmtK = (v, tick) => v == null ? '—' : tick ? fmtCompact(v, { big: true, decimals: 0 }) : ptNum(v, 0);
const fmtX = d => (v, tick) => v == null ? '—' : ptNum(v, tick ? 1 : d) + (tick ? '' : 'x');
const fmtPctAxis = (v, tick) => v == null ? '—' : ptNum(v * 100, tick ? 0 : 1) + '%';

// Média móvel simples (exige a janela completa)
function rolling(rows, key, n) {
  return rows.map((r, i) => {
    if (i < n - 1) return null;
    let s = 0;
    for (let j = i - n + 1; j <= i; j++) { if (rows[j][key] == null) return null; s += rows[j][key]; }
    return s / n;
  });
}

function BookToBillCard({ data }) {
  const rows = useMemo(() => {
    const src = (data.tupy_act || []).filter(r => r.book_to_bill != null);
    const mm3 = rolling(src, 'book_to_bill', 3), mm12 = rolling(src, 'book_to_bill', 12);
    return src.map((r, i) => ({ year: r.year, month: r.month, b2b: r.book_to_bill, b2b_mm3: mm3[i], b2b_mm12: r.book_to_bill_mm12 ?? mm12[i] }));
  }, [data]);
  return (
    <ComboCard cardId="card-tupy-book-to-bill" title="Book-to-Bill"
      eyebrow="ACT Research · Net Orders ÷ Builds · Classe 8 · EUA"
      rows={rows} toggles leftFmt={fmtX(2)} rightFmt={fmtX(2)}
      refLines={[{ axis: 'left', value: 1, label: '1,0x · pedidos = produção' }]}
      series={[
        { key: 'b2b_mm12', label: 'MM12M',  short: 'MM12M',  color: C_GREEN, type: 'line', axis: 'left', width: 2.2 },
        { key: 'b2b_mm3',  label: 'MM3M',   short: 'MM3M',   color: C_RED,   type: 'line', axis: 'left', width: 1.8 },
        { key: 'b2b',      label: 'Mensal', short: 'Mensal', color: C_BLUE,  type: 'bar',  axis: 'left', opacity: 0.55 },
      ]}/>
  );
}

function BacklogCard({ data }) {
  const rows = useMemo(() => (data.tupy_act || []).filter(r => r.backlog_builds != null)
    .map(r => ({ year: r.year, month: r.month, backlog_builds: r.backlog_builds })), [data]);
  return (
    <ComboCard mainLabel={false} cardId="card-tupy-backlog" title="Backlog"
      eyebrow="ACT Research · Backlog ÷ Build médio · Classe 8 · EUA"
      rows={rows} leftFmt={fmtX(1)} rightFmt={fmtX(1)}
      series={[{ key: 'backlog_builds', label: 'Backlog / Build médio', color: C_GREEN, type: 'line', axis: 'left', width: 2.2 }]}/>
  );
}

function InventoryCard({ data }) {
  const rows = useMemo(() => {
    const src = (data.tupy_act || []).filter(r => r.inventory != null || r.sales != null);
    const salesMM12 = rolling(src, 'sales', 12);
    return src.map((r, i) => ({ year: r.year, month: r.month, inventory: r.inventory, sales: r.sales,
      inv_sales: r.inventory != null && salesMM12[i] ? r.inventory / salesMM12[i] : null }));
  }, [data]);
  return (
    <ComboCard mainLabel={false} cardId="card-tupy-inventory" title="Inventory"
      eyebrow="ACT Research · Estoque e vendas no varejo · Classe 8 · EUA"
      rows={rows} leftFmt={fmtK} rightFmt={fmtX(1)}
      series={[
        { key: 'inv_sales', label: 'Inventory / Sales MM12M', color: C_GREEN,  type: 'line', axis: 'right', width: 2.2, desc: 'eixo dir.' },
        { key: 'inventory', label: 'Inventory',               color: C_BLUE,   type: 'bar',  axis: 'left' },
        { key: 'sales',     label: 'Sales',                   color: C_ORANGE, type: 'line', axis: 'left', width: 1.6 },
      ]}/>
  );
}

function TruckCycleCard({ data }) {
  // Último mês com dado efetivo da ACT; daí em diante as linhas deslocadas são projeção.
  const actualUntil = useMemo(() => {
    const act = (data.tupy_act || []).filter(r => r.net_orders != null);
    return act.length ? tMonth(act[act.length - 1]) : null;
  }, [data]);
  const rows = useMemo(() => (data.tupy_act || [])
    .filter(r => r.net_orders_ltm_t6 != null || r.builds_ltm != null || r.sales_ltm != null)
    .map(r => ({ year: r.year, month: r.month, net_ltm: r.net_orders_ltm_t6, builds_ltm: r.builds_ltm,
      sales_ltm: r.sales_ltm, cancel_ltm: r.cancellations_ltm })), [data]);
  return (
    <ComboCard cardId="card-tupy-truck-cycle" title="Projeção do Ciclo do Caminhão"
      eyebrow="ACT Research · Acumulados de 12 meses, com Net Orders adiantados 6 meses · Classe 8 · EUA"
      rows={rows} leftFmt={fmtK} rightFmt={fmtPctAxis} headerAll actualUntil={actualUntil}
      note="Net Orders deslocados: pedidos de hoje viram produção ~6 meses à frente"
      series={[
        { key: 'net_ltm',    label: 'LTM Net Order (t-6 a t-17)', color: C_BLUE,   type: 'line', axis: 'left', width: 2.4 },
        { key: 'builds_ltm', label: 'LTM Builds (t-1 a t-12)',    color: C_ORANGE, type: 'line', axis: 'left', width: 2.2 },
        { key: 'sales_ltm',  label: 'LTM Sales (t0 a t-11)',      color: C_GREEN,  type: 'line', axis: 'left', width: 2.2 },
        { key: 'cancel_ltm', label: 'LTM Taxa de Cancelamento',   color: C_GREY,   type: 'bar',  axis: 'right', opacity: 0.35, desc: 'eixo dir.' },
      ]}/>
  );
}

// Sub-abas da Tupy: por enquanto só "EUA" (ciclo de caminhões americano).
export function TupyTab({ data }) {
  return (
    <main className="main">
      <NetOrdersCard data={data}/>
      <FreightCard data={data}/>
      <NetOrdersCard data={data} field="builds" title="Builds" cardId="card-tupy-builds"
        eyebrow="ACT Research · Produção de caminhões Classe 8 · EUA" events={[]} monthEvents={[]}/>
      <BookToBillCard data={data}/>
      <BacklogCard data={data}/>
      <InventoryCard data={data}/>
      <TruckCycleCard data={data}/>
    </main>
  );
}
