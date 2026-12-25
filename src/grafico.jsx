import React from 'react'
import { createPortal } from 'react-dom'

// Base dos gráficos da página inicial. `desenhar(largura, altura, primeira)`
// devolve { svg, pos, dica, marca, rotulo, dois, colunas }:
//   pos     pontos [x, y] que o cursor pode ler
//   dica    conteúdo da leitura do ponto i
//   marca   destaque desenhado sobre o ponto i
//   linha   { pontos: [data, x, y], bolas } da linha que viaja até a aba
//   dois    procura o ponto mais próximo nas duas direções (padrão: só em x)

export const calmo = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
export const lin = (a, b, c, d) => v => c + (v - a) / ((b - a) || 1) * (d - c)
export const caminho = p => p.map((q, i) => `${i ? 'L' : 'M'}${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join('')
export function passos(a, b, n = 4) {
  const r = (b - a) / n || 1, p = 10 ** Math.floor(Math.log10(r))
  const q = [1, 2, 2.5, 5, 10].find(k => k * p >= r) * p, o = []
  for (let v = Math.ceil(a / q - 1e-9) * q; v <= b + q * 1e-6; v += q) o.push(+v.toFixed(8))
  return o
}

function Dica({ x, y, children }) {
  const ref = React.useRef(null)
  const [pos, setPos] = React.useState(null)
  React.useLayoutEffect(() => {
    const { offsetWidth: w, offsetHeight: h } = ref.current
    const largura = document.documentElement.clientWidth
    const topo = y - h - 16
    setPos([Math.max(8, Math.min(largura - w - 8, x - w / 2)), topo < 8 ? Math.min(window.innerHeight - h - 8, y + 22) : topo])
  }, [x, y, children])
  return createPortal(
    <div ref={ref} className="ms-dica" role="status"
      style={{ transform: pos ? `translate(${pos[0]}px, ${pos[1]}px)` : undefined, visibility: pos ? 'visible' : 'hidden' }}>
      {children}
    </div>, document.body)
}

export function Grafico({ desenhar, className = '' }) {
  const ref = React.useRef(null)
  const primeira = React.useRef(true)
  const [tam, setTam] = React.useState([0, 0])
  const [i, setI] = React.useState(null)

  React.useLayoutEffect(() => {
    const el = ref.current
    const medir = () => setTam(t => (t[0] === el.clientWidth && t[1] === el.clientHeight ? t : [el.clientWidth, el.clientHeight]))
    medir()
    const ro = new ResizeObserver(medir)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const [w, h] = tam
  const g = React.useMemo(() => {
    if (w < 90 || h < 50) return null
    return desenhar(w, h, primeira.current && !calmo())
  }, [desenhar, w, h])
  React.useEffect(() => { if (g) primeira.current = false }, [g])
  // a linha que pode viajar até a aba (viagem.js)
  React.useEffect(() => { ref.current.linha = g?.linha ? { ...g.linha, w, h } : null }, [g])
  React.useEffect(() => { setI(null) }, [desenhar])
  React.useEffect(() => {
    if (i == null) return
    const sair = e => { if (e.type === 'scroll' || !ref.current?.contains(e.target)) setI(null) }
    window.addEventListener('scroll', sair, { passive: true })
    document.addEventListener('pointerdown', sair)
    return () => { window.removeEventListener('scroll', sair); document.removeEventListener('pointerdown', sair) }
  }, [i == null])

  const n = g?.pos.length || 0
  const achar = e => {
    if (!n) return
    const b = ref.current.getBoundingClientRect(), x = (e.clientX - b.left) * w / b.width, y = (e.clientY - b.top) * h / b.height
    let melhor = Infinity, k = 0
    g.pos.forEach((p, j) => {
      const d = g.dois ? Math.hypot(p[0] - x, p[1] - y) : Math.abs(p[0] - x)
      if (d < melhor) { melhor = d; k = j }
    })
    setI(k)
  }
  const teclas = e => {
    if (!n) return
    const c = g.colunas || 1
    const salto = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: g.colunas ? c : 0, ArrowUp: g.colunas ? -c : 0 }[e.key]
    if (salto) { e.preventDefault(); setI(a => Math.max(0, Math.min(n - 1, a == null ? n - 1 : a + salto))) }
    else if (e.key === 'Home') { e.preventDefault(); setI(0) }
    else if (e.key === 'End') { e.preventDefault(); setI(n - 1) }
    else if (e.key === 'Escape') setI(null)
  }

  const k = i != null && i < n ? i : null
  const caixa = k != null ? ref.current.getBoundingClientRect() : null
  return (
    <div ref={ref} className={`ms-graf ${className}`} role="img" tabIndex={0}
      aria-label={g ? `${g.rotulo} Use as setas para ler os valores.` : undefined}
      onPointerMove={achar} onPointerDown={achar} onBlur={() => setI(null)} onKeyDown={teclas}
      onPointerLeave={e => { if (e.pointerType === 'mouse') setI(null) }}>
      {g && (
        <svg viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
          {/* conteúdo gerado aqui no código, só com números e rótulos fixos */}
          <g dangerouslySetInnerHTML={{ __html: g.svg }}/>
          {k != null && g.marca && <g dangerouslySetInnerHTML={{ __html: g.marca(k) }}/>}
        </svg>
      )}
      {k != null && <Dica x={caixa.left + g.pos[k][0] * caixa.width / w} y={caixa.top + g.pos[k][1] * caixa.height / h}>{g.dica(k)}</Dica>}
    </div>
  )
}

export function Pilula({ opcoes, valor, aoMudar, rotulo, className = '' }) {
  const ref = React.useRef(null)
  const [marca, setMarca] = React.useState(null)
  React.useLayoutEffect(() => {
    const medir = () => {
      const b = ref.current?.querySelector('[aria-pressed=true]')
      if (b?.offsetWidth) setMarca([b.offsetLeft, b.offsetWidth])
    }
    medir()
    const ro = new ResizeObserver(medir)
    ro.observe(ref.current)
    document.fonts?.ready.then(medir)
    return () => ro.disconnect()
  }, [valor])
  return (
    <div ref={ref} className={`ms-pil ${className}`} role="group" aria-label={rotulo}>
      {marca && <i style={{ width: marca[1], transform: `translateX(${marca[0]}px)` }}/>}
      {opcoes.map(([v, t]) => (
        <button type="button" key={v} aria-pressed={v === valor} onClick={() => aoMudar(v)}>{t}</button>
      ))}
    </div>
  )
}
