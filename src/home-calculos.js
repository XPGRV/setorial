// Contas e formatos da página inicial. Série: { nome, un, dec, freq, pontos: [[data, valor]] }
export const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

export const num = (v, dec = 2) => v.toLocaleString('pt-BR', { minimumFractionDigits: dec, maximumFractionDigits: dec })
export const pct = (v, dec = 2) => {
  const r = +v.toFixed(dec)
  return (r > 0 ? '+' : r < 0 ? '−' : '') + num(Math.abs(r), dec) + '%'
}
export const dataBR = d => {
  const [y, m, x] = d.split('-')
  return x ? `${x}/${m}/${y}` : `${MES[m - 1]}/${y.slice(2)}`
}
export const tempo = d => { const [y, m, x] = d.split('-').map(Number); return Date.UTC(y, m - 1, x || 1) }
export const ultimo = s => s.pontos[s.pontos.length - 1]

function recuar(iso, { dias, meses }) {
  const [y, m, d] = iso.split('-').map(Number)
  if (dias) return new Date(Date.UTC(y, m - 1, d - dias)).toISOString().slice(0, 10)
  const t = new Date(Date.UTC(y, m - 1 - meses, 1))
  const fim = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate()
  const mes = `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}`
  return d ? `${mes}-${String(Math.min(d, fim)).padStart(2, '0')}` : mes
}

const JANELAS = ['dia', 'semana', 'mes', 'ano']
const ROTULO = { dia: 'no dia', semana: 'na semana', mes: 'no mês', ano: 'em 12 meses' }

function base(s, janela) {
  const P = s.pontos, z = ultimo(s)
  if (janela === 'dia') return s.freq === 'd' ? P[P.length - 2] : null
  if (janela === 'semana' && s.freq === 'm') return null
  const alvo = recuar(z[0], janela === 'semana' ? { dias: 7 } : { meses: janela === 'mes' ? 1 : 12 })
  if (s.freq === 's') { // na série semanal, a semana mais próxima da data pedida
    const dist = p => Math.abs(tempo(p[0]) - tempo(alvo))
    const b = P.slice(0, -1).reduce((m, p) => (!m || dist(p) <= dist(m) ? p : m), null)
    return b && dist(b) <= 7 * 864e5 ? b : null
  }
  for (let i = P.length - 1; i >= 0; i--) if (P[i][0] <= alvo) return P[i]
  return null
}

// Variação na janela pedida ou na menor que a frequência da série permite.
export function variacao(s, janela) {
  for (let i = JANELAS.indexOf(janela); i < JANELAS.length; i++) {
    const b = base(s, JANELAS[i])
    if (!b?.[1]) continue
    const v = (ultimo(s)[1] / b[1] - 1) * 100
    return { v, texto: pct(v), direcao: Math.sign(+v.toFixed(2)), rotulo: ROTULO[JANELAS[i]], base: b[0] }
  }
  return null
}

// Médias por mês, { ano: [12 valores ou null] }
export function porMes(s) {
  if (s.meses) return s.meses
  const o = {}
  for (const [d, v] of s.pontos) {
    const [y, m] = d.split('-')
    ;(o[y] ??= Array(12).fill(null))[m - 1] = v
  }
  return o
}
