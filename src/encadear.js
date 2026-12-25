// Sazonal ↔ Contínuo: cada ano desliza da pilha para o seu lugar na linha do
// tempo, e volta. As duas visões mostram os mesmos pontos, então basta levar cada
// linha de uma escala para a outra. Quando os desenhos não batem (outra unidade,
// outra série), devolve null e a troca continua sendo a dissolvência de sempre.
//
// Para retirar: LIGADO = false.
const LIGADO = true
const DURA = 820, CURVA = 'cubic-bezier(.45, 0, .15, 1)', NS = 'http://www.w3.org/2000/svg'
const SERIE = 'path[fill=none]:not([stroke=transparent])'
let terminar = null

const area = svg => svg.dataset.area?.split(' ').map(Number)
// quantas unidades do eixo cabem em um ano: anos, bimestres ou meses corridos
const porAno = eixo => { const v = [...eixo.itens.values()][0].v; return v > 18000 ? 12 : v > 9000 ? 6 : 1 }

export function encadear(velho, novo, caixa, lerEixos, ler) {
  terminar?.()
  const ida = velho.hasAttribute('data-volta')
  if (!LIGADO || ida === novo.hasAttribute('data-volta')) return null
  const [saz, con] = ida ? [velho, novo] : [novo, velho], cartao = novo.closest('.card')
  const S = lerEixos(saz)['y|'], C = lerEixos(con), Y = C['y|'], X = C['x|'], as = area(saz), ac = area(con)
  if (!cartao || !S?.a || !Y?.a || !X?.a || as?.length !== 4 || ac?.length !== 4) return null
  const nova = novo.getBoundingClientRect(), base = cartao.getBoundingClientRect()
  const lugar = (svg, c) => ({ k: svg.viewBox.baseVal?.width ? c.width / svg.viewBox.baseVal.width : 1, x: c.left - base.left - cartao.clientLeft, y: c.top - base.top - cartao.clientTop })
  const ls = lugar(saz, ida ? caixa : nova), lc = lugar(con, ida ? nova : caixa)

  // ponto do sazonal → ponto do contínuo: x = A·u + D(ano), y = B·v + E
  const n = porAno(X), volta = +saz.dataset.volta / (as[2] - as[0]), A = X.a * n * volta, B = Y.a / S.a, E = Y.b - B * S.b
  const D = ano => X.a * n * (ano - as[0] * volta) + X.b
  const anos = []
  for (const g of saz.querySelectorAll('g[data-ano]')) {
    const p = g.querySelector(SERIE), lido = p && ler(p.getAttribute('d'))
    if (lido) anos.push({ p, lido, ano: +g.dataset.ano })
  }
  if (!anos.length) return null

  // a linha do contínuo que passa por esses mesmos pontos
  const alvo = []
  for (const { lido, ano } of anos) for (let i = 0; i < lido.x.length; i += Math.max(1, Math.floor(lido.x.length / 12))) {
    const x = A * lido.x[i] + D(ano)
    if (x >= ac[0] && x <= ac[2]) alvo.push([x, B * lido.y[i] + E])
  }
  let linha = null, erro = 10
  if (alvo.length > 3) for (const p of con.querySelectorAll(SERIE)) {
    if (p.closest('.ms-cursor, .ms-fantasma, defs')) continue
    const q = ler(p.getAttribute('d'))
    if (!q || q.x.length < 4) continue
    let soma = 0
    for (const [x, y] of alvo) {
      let i = 0, f = q.x.length - 1
      while (f - i > 1) { const m = (i + f) >> 1; q.x[m] <= x ? i = m : f = m }
      const w = q.x[f] - q.x[i]
      soma += Math.abs(q.y[i] + (q.y[f] - q.y[i]) * (w > 0 ? Math.max(0, Math.min(1, (x - q.x[i]) / w)) : 0) - y)
    }
    if (soma / alvo.length < erro) { erro = soma / alvo.length; linha = p }
  }
  if (!linha) return null

  const areas = [...con.querySelectorAll('path[fill^="url"]')], doContinuo = [linha, ...areas]
  const indices = doContinuo.map(p => [...con.querySelectorAll('path')].indexOf(p))
  const palco = document.createElementNS(NS, 'svg')
  palco.setAttribute('class', 'ms-voo'); palco.setAttribute('aria-hidden', 'true')
  // o cabeçalho novo pode ser mais alto que o antigo: nenhuma linha passa por cima dele
  const teto = (cartao.querySelector('.card-head')?.getBoundingClientRect().bottom ?? base.top) - base.top - cartao.clientTop
  const recorte = (l, a) => `inset(${Math.max(teto, l.y + (a[1] - 3) * l.k)}px ${cartao.clientWidth - l.x - a[2] * l.k - 2}px calc(100% - ${l.y + (a[3] + 3) * l.k}px) ${l.x + a[0] * l.k - 2}px)`
  const vai = (de, ate) => (ida ? [de, ate] : [ate, de]), tempo = { duration: DURA, easing: CURVA, fill: 'both' }
  const matriz = (a, d, e, f) => `matrix(${a}, 0, 0, ${d}, ${e}, ${f})`
  const traco = p => ({ stroke: p.getAttribute('stroke'), strokeOpacity: p.getAttribute('stroke-opacity') || 1, strokeWidth: `${p.getAttribute('stroke-width') || 2}px` })
  const daLinha = traco(linha)
  cartao.append(palco)
  // o cartão pode ser outro: já entra inteiro, em vez de surgir com as linhas no ar
  for (const a of cartao.getAnimations()) if (a instanceof CSSAnimation) a.finish()
  const todas = [palco.animate(vai({ clipPath: recorte(ls, as) }, { clipPath: recorte(lc, ac) }), tempo)]
  for (const { p, lido, ano } of anos) {
    const c = document.createElementNS(NS, 'path')
    c.setAttribute('d', p.getAttribute('d')); c.setAttribute('fill', 'none'); c.setAttribute('vector-effect', 'non-scaling-stroke'); c.setAttribute('stroke-linejoin', 'round')
    palco.append(c)
    const dentro = A * lido.x[lido.x.length - 1] + D(ano) > ac[0] && A * lido.x[0] + D(ano) < ac[2]
    todas.push(c.animate(vai(
      { ...traco(p), transform: matriz(ls.k, ls.k, ls.x, ls.y) },
      { ...daLinha, ...(dentro ? {} : { strokeOpacity: 0 }), transform: matriz(A * lc.k, B * lc.k, lc.x + D(ano) * lc.k, lc.y + E * lc.k) }), tempo))
  }
  // o desenho de verdade aparece por baixo quando as linhas chegam
  const chegam = ida ? doContinuo : [...saz.querySelectorAll('[data-ano]')].filter(e => !e.closest('.ms-cursor'))
  for (const el of chegam) {
    for (const a of el.getAnimations({ subtree: true })) if (a instanceof CSSAnimation && a.effect.getComputedTiming().endTime < 1e7) a.finish()
    todas.push(el.animate([{ opacity: 0 }, { opacity: 0, offset: .84 }, {}], { duration: DURA + 60 }))
  }
  todas.push(palco.animate([{ opacity: 1 }, { opacity: 1, offset: .92 }, { opacity: 0 }], { duration: DURA + 60, fill: 'forwards' }))

  const fim = terminar = () => {
    if (terminar === fim) terminar = null
    window.removeEventListener('pointerdown', fim, true)
    todas.forEach(a => a.cancel()); palco.remove()
  }
  todas.at(-1).onfinish = fim
  window.addEventListener('pointerdown', fim, true) // outro clique no meio: vai direto ao fim
  // no desenho antigo, que se dissolve, ficam só os eixos
  return antigo => { const ps = [...antigo.querySelectorAll('path')]; (ida ? antigo.querySelectorAll('[data-ano]') : indices.map(i => ps[i])).forEach(e => e?.remove()) }
}
