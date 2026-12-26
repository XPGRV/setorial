import React from 'react'
import { LOGOS } from './logos.js'
import { DESENHOS } from './desenhos.jsx'

// Logo que se desenha: cada contorno corre como um traço e a tinta entra em seguida.
// `gira`: repete enquanto a página carrega. `cheia`: na legenda, com as cores da marca.
export function Logo({ nome, gira, cheia, className = '' }) {
  const l = LOGOS[nome], ref = React.useRef(null)
  React.useLayoutEffect(() => {
    if (!cheia || !ref.current) return
    const el = ref.current, io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { el.removeAttribute('data-parado'); io.disconnect() } }, { threshold: .5 })
    el.setAttribute('data-parado', '')
    io.observe(el)
    return () => io.disconnect()
  }, [cheia])
  if (!l) return null
  const [, , w, h] = l.caixa.split(' ').map(Number), total = l.partes.flat().length
  let k = 0
  return (
    <svg ref={ref} className={`ms-logo ${className}`.trim()} data-gira={gira ? '' : undefined} data-logo={nome} viewBox={l.caixa} aria-hidden="true"
      style={{ '--fio': Math.max(w, h * 2) * .009, '--prop': w / h, '--alt': `${l.alt || 20}px`, '--sobe': l.sobe }}>
      {l.partes.map((p, i) => (
        <g key={i} style={cheia && l.cores ? { '--cor-parte': l.cores[i] } : undefined}>
          <path className="ms-logo-tinta" d={p.join('')}/>
          {p.map(d => <path key={d} className="ms-logo-traco" pathLength="1" d={d} style={{ '--k': k++ / total }}/>)}
        </g>
      ))}
    </svg>
  )
}

// O mesmo desenho para os ícones de setor, que são só traço
export function IconeDesenhado({ nome, gira, className = '' }) {
  const ref = React.useRef(null)
  React.useLayoutEffect(() => {
    const t = ref.current.querySelectorAll('path, circle, rect')
    t.forEach((p, i) => { p.setAttribute('pathLength', 1); p.style.setProperty('--k', i / t.length) })
  }, [nome])
  return <svg ref={ref} className={`ms-logo is-icone ${className}`.trim()} data-gira={gira ? '' : undefined} viewBox="0 0 24 24" aria-hidden="true">{DESENHOS[nome]}</svg>
}

// Desenho grande das telas vazias e de erro
export const Desenho = ({ nome }) => <IconeDesenhado key={nome} nome={nome} className="ms-desenho"/>
