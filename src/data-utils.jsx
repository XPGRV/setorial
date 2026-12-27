import React from 'react'

// Data utilities
const MONTHS_PT = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];

const EVENTS = [
  { year: 2008, month: 2,  label: 'UE suspende importação bovina BR', severity: 'high' },
  { year: 2012, month: 12, label: 'Caso atípico de BSE', severity: 'high' },
  { year: 2017, month: 3,  label: 'Operação Carne Fraca', severity: 'high' },
  { year: 2018, month: 5,  label: 'Greve dos caminhoneiros', severity: 'med' },
  { year: 2019, month: 8,  label: 'PSA China — pico de demanda', severity: 'med' },
  { year: 2020, month: 3,  label: 'COVID-19 — início pandemia', severity: 'high' },
  { year: 2021, month: 9,  label: 'China suspende bovina BR', severity: 'high' },
  { year: 2022, month: 3,  label: 'China reabre mercado bovino', severity: 'med' },
  { year: 2023, month: 2,  label: 'China suspende (atípico)', severity: 'med' },
  { year: 2024, month: 5,  label: 'Enchentes RS', severity: 'med' },
];

function fmt(n, opts = {}) {
  if (n == null || !isFinite(n)) return '—';
  if (opts.big) {
    if (Math.abs(n) >= 1e9) return (n/1e9).toFixed(2).replace('.', ',') + ' bi';
    if (Math.abs(n) >= 1e6) return (n/1e6).toFixed(2).replace('.', ',') + ' mi';
    if (Math.abs(n) >= 1e3) return (n/1e3).toFixed(1).replace('.', ',') + ' mil';
    return Math.round(n).toLocaleString('pt-BR');
  }
  const d = opts.decimals ?? 2;
  return n.toLocaleString('pt-BR', {minimumFractionDigits: d, maximumFractionDigits: d});
}
function fmtCompact(n, opts = {}) {
  if (n == null || !isFinite(n)) return '—';
  if (opts.big) {
    if (Math.abs(n) >= 1e9) return (n/1e9).toFixed(1).replace('.', ',') + 'B';
    if (Math.abs(n) >= 1e6) return (n/1e6).toFixed(1).replace('.', ',') + 'M';
    if (Math.abs(n) >= 1e3) return (n/1e3).toFixed(0) + 'k';
  }
  return fmt(n, opts);
}

// Números do eixo Y, iguais em todos os gráficos: só as casas decimais necessárias
// para o valor ser exato, ponto de milhar e "mi" quando a escala é de milhões.
// `todos` é a lista de marcas do eixo; `suf`, o que vem colado (%).
const casasDe = (vs, por) => [0, 1, 2, 3].find(c => vs.every(v => Math.abs(v / por * 10 ** c - Math.round(v / por * 10 ** c)) < 1e-4))
function rotuloEixo(todos, suf = '') {
  const max = Math.max(0, ...todos.map(Math.abs)), mi = max >= 1e6 && casasDe(todos, 1e6) <= 1, por = mi ? 1e6 : 1, casas = casasDe(todos, por) ?? 2
  return v => (v ? (v / por).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas }).replace(/^-/, '−') + (mi ? ' mi' : '') : '0') + suf
}
// Margens do desenho: eixo Y sempre à direita, ao lado do dado mais recente. Só
// gráfico com duas escalas usa também a esquerda.
const MARGEM = { esq: 20, dir: 64, dupla: 58 }

function availableYears(data, dataset, field) {
  const ys = new Set();
  data[dataset].forEach(r => { if (r[field] != null) ys.add(r.year); });
  return [...ys].sort((a,b) => a-b);
}

function buildSeasonal(data, dataset, field, years) {
  const out = {};
  for (const y of years) out[y] = new Array(12).fill(null);
  for (const row of data[dataset]) {
    if (!out[row.year]) continue;
    out[row.year][row.month - 1] = row[field];
  }
  return out;
}

function buildStats(data, dataset, field, fromYear, toYear) {
  const byMonth = Array.from({length: 12}, () => []);
  for (const row of data[dataset]) {
    if (row.year < fromYear || row.year > toYear) continue;
    const v = row[field];
    if (v != null) byMonth[row.month - 1].push(v);
  }
  return byMonth.map(vals => {
    if (!vals.length) return null;
    const sorted = [...vals].sort((a,b) => a-b);
    const sum = sorted.reduce((a,b) => a+b, 0);
    return {
      min: sorted[0],
      max: sorted[sorted.length-1],
      mean: sum / sorted.length,
      p25: sorted[Math.floor(sorted.length * 0.25)],
      p75: sorted[Math.floor(sorted.length * 0.75)],
      n: sorted.length,
    };
  });
}

function latestNonNull(data, dataset, field) {
  const arr = data[dataset];
  for (let i = arr.length - 1; i >= 0; i--) {
    if (arr[i][field] != null) return arr[i];
  }
  return null;
}

function getValue(data, dataset, field, year, month) {
  const r = data[dataset].find(r => r.year === year && r.month === month);
  return r ? r[field] : null;
}

// ── Eventos mercado bovino EUA ────────────────────────────────────────────────
const EVENTS_US = [
  // Choques de demanda / acesso a mercados
  { year: 2003, month: 12, label: 'BSE EUA — Japão e Coreia fecham importações', severity: 'high' },
  { year: 2012, month: 3,  label: '"Pink slime" — choque de demanda doméstica',  severity: 'med'  },
  { year: 2015, month: 12, label: 'Fim do COOL — reentrada Canada/México',        severity: 'med'  },

  // Choques de oferta / capacidade
  { year: 2019, month: 8,  label: 'Incêndio Tyson Holcomb — 5% cap. abate EUA',  severity: 'high' },
  { year: 2020, month: 4,  label: 'COVID-19 — fechamento plantas + pico EdgeBeef', severity: 'high' },

  // Ciclo pecuário
  { year: 2014, month: 2,  label: 'Boi gordo em máxima histórica — herd shortage', severity: 'med' },
  { year: 2021, month: 7,  label: 'Seca Grandes Planícies — liquidação do rebanho', severity: 'med' },
  { year: 2023, month: 1,  label: 'Rebanho EUA: menor nível desde 1951',           severity: 'high' },

  // Outros
  { year: 2024, month: 3,  label: 'HPAI confirmada em bovinos de leite',           severity: 'med'  },
];

// Hook que rastreia anos saindo: mantém-os renderizados por 700ms para
// permitir a animação reversa de "desenhar" a linha (className rx-leaving)
//
// A lista é decidida na própria passada em que a seleção muda. Se ficasse para
// depois, a linha sumiria por um quadro e voltaria já na escala nova.
function useTrackedYears(selectedYears) {
  const chave = selectedYears.join(',');
  const [estado, setEstado] = React.useState({ chave, anos: selectedYears, saindo: [] });
  let atual = estado;
  if (estado.chave !== chave) {
    const saindo = [...new Set([...estado.saindo, ...estado.anos])].filter(y => !selectedYears.includes(y));
    atual = { chave, anos: selectedYears, saindo };
    setEstado(atual);
  }
  const leavingYears = atual.saindo;
  React.useEffect(() => {
    if (!leavingYears.length) return;
    const t = setTimeout(() => setEstado(e => (e.chave === chave ? { ...e, saindo: [] } : e)), 700);
    return () => clearTimeout(t);
  }, [chave]);
  const displayYears = React.useMemo(
    () => [...new Set([...selectedYears, ...leavingYears])].sort((a,b) => a-b),
    [chave, leavingYears.join(',')]
  );
  const isLeaving = (yr) => leavingYears.includes(yr) && !selectedYears.includes(yr);
  return { displayYears, isLeaving };
}

// Mantém o conteúdo renderizado durante uma animação de saída quando `visible`
// vai de true → false. Retorna { shouldRender, isLeaving }.
function useFadeOut(visible, durationMs = 400) {
  const [shouldRender, setShouldRender] = React.useState(visible);
  const [isLeaving, setIsLeaving] = React.useState(false);
  const prevRef = React.useRef(visible);
  React.useEffect(() => {
    const prev = prevRef.current;
    prevRef.current = visible;
    if (visible) {
      setShouldRender(true);
      setIsLeaving(false);
      return;
    }
    if (prev && !visible) {
      setIsLeaving(true);
      const t = setTimeout(() => {
        setShouldRender(false);
        setIsLeaving(false);
      }, durationMs);
      return () => clearTimeout(t);
    }
  }, [visible]);
  return { shouldRender, isLeaving };
}

// EventDot: aparece após `delaySec` segundos — controlado por React state, não CSS
// animation, então é imune a re-renders (só anima no mount)
const EventDot = ({ cx, cy, r, fill, stroke, strokeWidth, delaySec, ...rest }) => {
  const [vis, setVis] = React.useState(false);
  React.useEffect(() => {
    const t = setTimeout(() => setVis(true), Math.round(delaySec * 1000));
    return () => clearTimeout(t);
  }, []); // deps vazio: só roda no mount
  return (
    <circle cx={cx} cy={cy} r={r} fill={fill} stroke={stroke} strokeWidth={strokeWidth}
      style={{ fillOpacity: vis ? 1 : 0, strokeOpacity: vis ? 1 : 0, transition: vis ? 'fill-opacity 0.3s ease-out, stroke-opacity 0.3s ease-out' : 'none' }}
      {...rest}/>
  );
};

function buildBimonthlyStats(bmRows, fieldKey, fromYear, toYear) {
  const byBm = Array.from({length: 6}, () => []);
  for (const r of bmRows) {
    if (r.year < fromYear || r.year > toYear) continue;
    const v = r[fieldKey];
    if (v != null) byBm[r.bimonth - 1].push(v);
  }
  return byBm.map(vals => {
    if (!vals.length) return null;
    const sorted = [...vals].sort((a,b) => a-b);
    const sum = sorted.reduce((a,b) => a+b, 0);
    return {
      min: sorted[0],
      max: sorted[sorted.length-1],
      mean: sum / sorted.length,
      p25: sorted[Math.floor(sorted.length * 0.25)],
      p75: sorted[Math.floor(sorted.length * 0.75)],
      n: sorted.length,
    };
  });
}

// Peso da linha de cada ano no sazonal: o mais novo à vista vem forte e os outros
// afinam e clareiam com a idade, sem sumir. `peso` ajusta gráficos de linha mais grossa.
const PESOS = [[2.4, 1], [1.7, .9], [1.45, .8], [1.25, .7], [1.1, .62], [1, .56]]
function pesoDoAno(yr, anos, peso = 1) {
  const idade = anos.filter(a => +a > +yr).length
  const [largura, opacidade] = PESOS[Math.min(idade, PESOS.length - 1)]
  return { largura: largura * peso, opacidade }
}

export { pesoDoAno, MARGEM, rotuloEixo, MONTHS_PT, EVENTS, EVENTS_US, fmt, fmtCompact, availableYears, buildSeasonal, buildStats, buildBimonthlyStats, latestNonNull, getValue, useTrackedYears, useFadeOut, EventDot };
