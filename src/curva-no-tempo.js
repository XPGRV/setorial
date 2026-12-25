// Replay das projeções: a curva em qualquer instante entre duas edições.
// O realizado avança mês a mês e a projeção se remodela à frente dele.
const mistura = (a, b, f) => a + (b - a) * f
const suave = x => x * x * (3 - 2 * x)

// rows: [{ year, month, value, isForecast }]
export function lerCurva(rows) {
  const p = rows.filter(r => r.value != null).map(r => [r.year * 12 + r.month, r.value, r.isForecast]).sort((a, b) => a[0] - b[0])
  if (p.length < 2) return null
  const real = p.filter(q => !q[2])
  return { p, ini: p[0][0], fim: p.at(-1)[0], corte: real.length ? real.at(-1)[0] : p[0][0] }
}

function em(c, x) {
  const { p } = c
  if (x <= p[0][0]) return p[0][1]
  for (let i = 1; i < p.length; i++) if (x <= p[i][0]) return mistura(p[i - 1][1], p[i][1], (x - p[i - 1][0]) / (p[i][0] - p[i - 1][0]))
  return p.at(-1)[1]
}
// além do fim de uma edição, ela segue o desenho da outra a partir do último ponto
const alem = (c, outra, x) => x <= c.fim ? em(c, x) : em(c, c.fim) + em(outra, x) - em(outra, c.fim)

export function curvaNoTempo(curvas, t) {
  const i = Math.min(Math.floor(t), curvas.length - 1), A = curvas[i], B = curvas[Math.min(i + 1, curvas.length - 1)], f = t - i
  const ini = mistura(A.ini, B.ini, f), fim = mistura(A.fim, B.fim, f), frente = mistura(A.corte, B.corte, f)
  const meio = x => mistura(alem(A, B, x), alem(B, A, x), f)
  // o mês que acabou de ser realizado já vale o número novo; a projeção parte dele
  // e volta à mistura das duas edições em dois meses
  const degrau = frente > A.corte ? alem(B, A, frente) - meio(frente) : 0
  const valor = x => {
    if (x <= Math.min(A.corte, frente)) return meio(x)
    if (x <= frente) return alem(B, A, x)
    return meio(x) + degrau * (1 - suave(Math.min(1, (x - frente) / 2)))
  }
  const trecho = (de, ate) => {
    const xs = [de]
    for (let x = Math.floor(de) + 1; x < ate; x++) xs.push(x)
    if (ate > de) xs.push(ate)
    return xs.map(x => [x, valor(x)])
  }
  return { real: trecho(ini, frente), proj: trecho(frente, fim) }
}
