import React from 'react'
import { avisarTroca } from './movimento.js'

// Máquina do tempo das projeções: percorre as edições de um relatório, da mais
// antiga à mais nova, sozinha (play) ou arrastando. Quem chama desenha a edição
// da vez; aqui ficam só o controle e o compasso.
const PASSO = 1250 // ms em cada edição

export function LinhaDoTempo({ edicoes, valor, ativo = true, aoMudar, aoSair, convite }) {
  const [tocando, setTocando] = React.useState(false)
  const fim = edicoes.length - 1
  const ir = i => { avisarTroca(); aoMudar(i) }
  const atual = React.useRef(null)
  atual.current = { valor, ativo, ir }

  React.useEffect(() => {
    if (!tocando) return
    const t = setInterval(() => {
      if (document.hidden) return
      const { valor, ir } = atual.current
      if (valor >= fim) setTocando(false)
      else ir(valor + 1)
    }, PASSO)
    return () => clearInterval(t)
  }, [tocando, fim])

  const tocar = () => {
    if (tocando) { setTocando(false); return }
    if (!ativo || valor >= fim) ir(0) // do começo
    setTocando(true)
  }
  const p = fim ? valor / fim * 100 : 0
  return (
    <div className="ms-tempo" data-ativo={ativo || tocando || undefined}>
      <button type="button" className="ms-tempo-play" onClick={tocar} aria-label={tocando ? 'Pausar' : 'Ver as projeções mudando, edição por edição'} title={tocando ? 'Pausar' : 'Ver as projeções mudando'}>
        <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
          {tocando ? <path d="M7 5h3.500v14H7zM13.500 5H17v14h-3.500z"/> : <path d="M8 5.200v13.600a.8.8 0 0 0 1.200.7l11-6.800a.8.8 0 0 0 0-1.400l-11-6.800A.8.8 0 0 0 8 5.200z"/>}
        </svg>
      </button>
      <span className="ms-tempo-trilho" style={{ '--p': p / 100 }}>
        <span className="ms-tempo-marcas" aria-hidden="true">{edicoes.map((e, i) => <i key={e} data-foi={i <= valor || undefined}/>)}</span>
        <input type="range" min="0" max={fim} step="1" value={valor} aria-label="Edição das projeções" aria-valuetext={edicoes[valor]}
          onChange={e => { setTocando(false); ir(+e.target.value) }}/>
      </span>
      <span className="ms-tempo-nome" aria-live="off">{ativo || tocando ? <>Edição <b>{edicoes[valor]}</b></> : convite}</span>
      {aoSair && ativo && <button type="button" className="ms-tempo-sair" onClick={() => { setTocando(false); avisarTroca(); aoSair() }}>Mostrar todas</button>}
    </div>
  )
}
