import React from 'react'
import { avisarTroca, semTroca } from './movimento.js'

// Barra do tempo: a série inteira em miniatura, embaixo dos gráficos longos. A
// janela mostra o trecho que está no gráfico; arrastar a janela ou as bordas dela
// muda o período, e o gráfico acompanha enquanto o dedo anda.
//
// Para retirar do site inteiro: LIGADA = false.
const LIGADA = true
const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']
const nome = r => `${MESES[r.month - 1]}/${String(r.year).slice(-2)}`
const entre = (v, a, b) => Math.max(a, Math.min(b, v))

// A janela escorrega até o período novo no tempo do gráfico (DURA em movimento.js).
// O andamento é contado por quadro, com teto: se o computador engasga, ela atrasa um
// pouco em vez de pular. Com o dedo segue na hora, só terminando o que já vinha andando.
const DURA = 620, TETO = 34
const suave = p => p * p * (3 - 2 * p)
const calmo = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
function useJanela(ref, a, b, arraste, naHora) {
  const m = React.useRef(null)
  React.useLayoutEffect(() => () => cancelAnimationFrame(m.current?.q), [])
  React.useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const s = m.current ||= { a, b, da: 0, db: 0, resta: 0, q: 0 }
    const sobra = () => suave(s.resta / DURA)
    if (s.el === el && !arraste.current?.andou && !naHora.current && !calmo()) {
      const k = sobra()
      s.da = s.a + s.da * k - a; s.db = s.b + s.db * k - b
      s.resta = Math.abs(s.da) + Math.abs(s.db) > .05 ? DURA : 0
    }
    if (s.el !== el) s.resta = 0
    naHora.current = false
    s.el = el; s.a = a; s.b = b
    const por = () => {
      const k = sobra()
      s.el.style.setProperty('--jan-a', `${s.a + s.da * k}%`)
      s.el.style.setProperty('--jan-b', `${100 - s.b - s.db * k}%`)
    }
    let antes = 0
    const passo = t => {
      s.resta = Math.max(0, s.resta - Math.min(TETO, antes ? t - antes : 0)); antes = t
      por()
      s.q = s.resta ? requestAnimationFrame(passo) : 0
    }
    por()
    if (s.resta && !s.q) s.q = requestAnimationFrame(passo)
  })
}

// linhas: a série toda; vista: o trecho no gráfico; campo: a série da miniatura
// t: linha → tempo, na unidade do zoom do cartão; ano: quanto vale um ano nela
export function BarraPeriodo({ linhas, vista, campo, t, ano = 1, aoMudar, aoLimpar }) {
  const ref = React.useRef(null), arraste = React.useRef(null), naHora = React.useRef(false), vivo = React.useRef(null)
  React.useEffect(() => () => { if (arraste.current) vivo.current?.parar() }, [])
  const [segura, setSegura] = React.useState(null) // 'janela' | 'ini' | 'fim'
  const [solta, setSolta] = React.useState(null) // posição da janela enquanto arrasta

  const serie = React.useMemo(() => {
    const p = LIGADA ? linhas.filter(r => r[campo] != null) : []
    if (p.length < 2) return null
    const t0 = t(linhas[0]), t1 = t(linhas[linhas.length - 1])
    if (t1 - t0 < 3 * ano) return null
    let a = Infinity, b = -Infinity
    for (const r of p) { a = Math.min(a, r[campo]); b = Math.max(b, r[campo]) }
    const passo = Math.max(1, Math.floor(p.length / 500))
    const d = p.filter((r, i) => i % passo === 0 || i === p.length - 1)
      .map(r => `${((t(r) - t0) / (t1 - t0) * 1000).toFixed(1)},${(34 - (r[campo] - a) / (b - a || 1) * 28).toFixed(1)}`)
    return { t0, t1, linha: `M${d.join('L')}`, area: `M${d[0].split(',')[0]},40L${d.join('L')}L${d[d.length - 1].split(',')[0]},40Z` }
  }, [linhas, campo, ano])

  // a miniatura fica alinhada com o desenho de cima
  React.useLayoutEffect(() => {
    const el = ref.current, svg = el?.parentElement?.querySelector('svg[data-area]')
    if (!svg) return
    let antes = 0
    const alinhar = () => {
      const s = el.parentElement.querySelector('svg[data-area]'), a = s?.dataset.area.split(' ').map(Number), r = s?.getBoundingClientRect(), c = el.parentElement.getBoundingClientRect()
      if (!r?.width || a.length !== 4) return
      const k = s.viewBox.baseVal?.width ? r.width / s.viewBox.baseVal.width : 1, borda = parseFloat(getComputedStyle(el.parentElement).paddingLeft), fim = parseFloat(getComputedStyle(el.parentElement).paddingRight)
      // só os números do eixo mudaram de largura: a barra se ajusta devagar, junto com o gráfico
      el.toggleAttribute('data-ajusta', Math.abs(r.width - antes) < 1)
      antes = r.width
      el.style.marginLeft = `${r.left - c.left + a[0] * k - borda}px`
      el.style.marginRight = `${c.right - r.left - a[2] * k - fim}px`
    }
    alinhar()
    const obs = new ResizeObserver(alinhar)
    obs.observe(svg)
    // em tela cheia o gráfico refaz as margens um instante depois de mudar de tamanho
    const area = new MutationObserver(alinhar)
    area.observe(svg, { attributes: true, attributeFilter: ['data-area'] })
    return () => { obs.disconnect(); area.disconnect() }
  }, [!serie])

  const tem = serie && vista.length > 1, { t0, t1 } = serie || { t0: 0, t1: 1 }, total = t1 - t0, minimo = ano / 2
  const agora = solta || (tem ? [entre(t(vista[0]), t0, t1), entre(t(vista[vista.length - 1]), t0, t1)] : [t0, t1])
  const pct = v => (v - t0) / total * 100
  useJanela(ref, pct(agora[0]), pct(agora[1]), arraste, naHora)
  if (!tem) return null
  const cabe = (a, b, tipo) => {
    if (tipo === 'ini') a = entre(a, t0, b - minimo)
    else if (tipo === 'fim') b = entre(b, a + minimo, t1)
    else { const l = b - a; a = entre(a, t0, t1 - l); b = a + l }
    return [a, b]
  }
  const mandar = ([a, b]) => vivo.current.aoMudar(a - 1e-6, b + 1e-6)
  const linhaEm = v => { let m = linhas[0], d = Infinity; for (const r of linhas) { const e = Math.abs(t(r) - v); if (e < d) { d = e; m = r } } return m }

  // o arraste vale na janela toda: sair da barra não o interrompe
  const parar = () => {
    document.documentElement.removeAttribute('data-arrasta')
    window.removeEventListener('pointermove', mexer); window.removeEventListener('pointerup', largar); window.removeEventListener('pointercancel', largar)
  }
  vivo.current = { aoMudar, parar: arraste.current ? vivo.current?.parar : parar }
  const pegar = e => {
    if (e.button !== 0 || arraste.current) return
    const r = ref.current.getBoundingClientRect(), em = t0 + entre((e.clientX - r.left) / r.width, 0, 1) * total
    let tipo = e.target.closest('[data-pega]')?.dataset.pega, [a, b] = agora
    if (!tipo) { // clique fora da janela: ela vai até lá
      tipo = 'janela'; const l = b - a
      ;[a, b] = cabe(em - l / 2, em + l / 2, tipo)
      avisarTroca(); setSolta([a, b]); mandar([a, b])
    }
    e.preventDefault()
    arraste.current = { id: e.pointerId, x: e.clientX, largura: r.width, tipo, a, b, novo: null, quadro: 0 }
    document.documentElement.setAttribute('data-arrasta', '')
    window.addEventListener('pointermove', mexer); window.addEventListener('pointerup', largar); window.addEventListener('pointercancel', largar)
    setSegura(tipo)
  }
  const mexer = e => {
    const s = arraste.current
    if (!s || e.pointerId !== s.id) return
    const d = (e.clientX - s.x) / s.largura * total
    if (!s.andou && Math.abs(e.clientX - s.x) < 3) return
    if (!s.andou) { s.andou = true; semTroca() } // daqui em diante o gráfico segue o dedo, sem animação própria
    s.novo = cabe(s.tipo === 'fim' ? s.a : s.a + d, s.tipo === 'ini' ? s.b : s.b + d, s.tipo)
    s.quadro ||= requestAnimationFrame(() => { s.quadro = 0; setSolta(s.novo); mandar(s.novo) })
  }
  const largar = e => {
    const s = arraste.current
    if (!s || e.pointerId !== s.id) return
    arraste.current = null
    parar()
    if (s.quadro) { cancelAnimationFrame(s.quadro); mandar(s.novo) }
    setSegura(null); setSolta(null)
  }
  const tecla = tipo => e => {
    const passo = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -12, PageUp: 12 }[e.key]
    if (!passo) return
    e.preventDefault()
    semTroca(); naHora.current = true
    const d = passo * ano / 12, [a, b] = agora
    mandar(cabe(tipo === 'fim' ? a : a + d, tipo === 'ini' ? b : b + d, tipo))
  }
  const [a, b] = agora, ini = nome(linhaEm(a)), fim = nome(linhaEm(b))
  const pega = (tipo, rotulo, v, texto) => ({
    'data-pega': tipo, role: 'slider', tabIndex: 0, 'aria-label': rotulo, 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(pct(v)), 'aria-valuetext': texto, onKeyDown: tecla(tipo),
  })
  return (
    <div ref={ref} className="ms-jan" data-segura={segura || undefined}
      onPointerDown={pegar} onDoubleClick={aoLimpar}>
      <svg viewBox="0 0 1000 40" preserveAspectRatio="none" aria-hidden="true"><path d={serie.area}/><path d={serie.linha} vectorEffect="non-scaling-stroke"/></svg>
      <i className="ms-jan-fora"/><i className="ms-jan-fora is-fim"/>
      <div className="ms-jan-vista" title="Arraste para andar no tempo; as bordas mudam o tamanho do período" {...pega('janela', 'Período no gráfico', a, `${ini} a ${fim}`)}>
        <span className="ms-jan-data">{ini}</span><span className="ms-jan-data is-fim">{fim}</span>
      </div>
      <b className="ms-jan-borda" {...pega('ini', 'Começo do período', a, ini)}/><b className="ms-jan-borda is-fim" {...pega('fim', 'Fim do período', b, fim)}/>
    </div>
  )
}
