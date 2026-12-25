import React from 'react'
import { avisarTroca, semTroca } from './movimento.js'

// Máquina do tempo das projeções: percorre as edições de um relatório, da mais
// antiga à mais nova, sozinha (play) ou arrastando. Quem chama desenha a edição
// da vez; aqui ficam só o controle e o compasso. Com `fluido`, `valor` anda por
// frações entre as edições, quadro a quadro, e sempre para numa edição de verdade.
const PASSO = 1250 // ms em cada edição
const DESENHA = 850, PAUSA = 750 // no modo fluido: a linha anda, depois para na edição
const calmo = () => matchMedia('(prefers-reduced-motion: reduce)').matches

export function LinhaDoTempo({ edicoes, valor, ativo = true, aoMudar, aoSair, convite, fluido: aceita }) {
  const [tocando, setTocando] = React.useState(false)
  const fim = edicoes.length - 1
  const ir = i => { avisarTroca(); aoMudar(i) }
  const atual = React.useRef(null)
  atual.current = { valor, ativo, ir }

  const fluido = aceita && !calmo(), corrida = React.useRef({}).current
  const parar = () => { cancelAnimationFrame(corrida.quadro); clearTimeout(corrida.espera) }
  React.useEffect(() => parar, [])
  const correr = (ate, dura, depois) => {
    parar()
    const de = atual.current.valor
    let foi = 0, antes = 0
    const quadro = agora => {
      foi += antes ? Math.min(50, agora - antes) : 0
      antes = agora
      const k = Math.min(1, foi / dura)
      semTroca(); aoMudarRef.current(k < 1 ? de + (ate - de) * k * k * (3 - 2 * k) : ate)
      if (k < 1) corrida.quadro = requestAnimationFrame(quadro)
      else depois?.()
    }
    corrida.quadro = requestAnimationFrame(quadro)
  }
  // play em fases: desenha até a edição seguinte, para nela e segue
  const fases = (v, espera) => {
    parar()
    corrida.espera = setTimeout(() => {
      const ate = Math.floor(v) + 1
      correr(ate, DESENHA, () => ate < fim ? fases(ate, PAUSA) : setTocando(false))
    }, espera)
  }
  const aoMudarRef = React.useRef(aoMudar)
  aoMudarRef.current = aoMudar
  const assentar = () => { const v = atual.current.valor; if (v % 1) correr(Math.round(v), 500) }

  React.useEffect(() => {
    if (!tocando || fluido) return
    const t = setInterval(() => {
      if (document.hidden) return
      const { valor, ir } = atual.current
      if (valor >= fim) setTocando(false)
      else ir(valor + 1)
    }, PASSO)
    return () => clearInterval(t)
  }, [tocando, fim, fluido])

  const tocar = () => {
    if (tocando) { setTocando(false); if (fluido) { parar(); assentar() } return }
    const comeco = !ativo || valor >= fim
    if (comeco) ir(0)
    if (fluido) fases(comeco ? 0 : valor, comeco ? 500 + PAUSA : 0) // antes de andar, as outras curvas se despedem
    setTocando(true)
  }
  const arrastar = e => {
    setTocando(false); parar()
    if (!fluido) return ir(+e.target.value)
    if (ativo) semTroca(); else avisarTroca()
    aoMudar(+e.target.value)
  }
  const tecla = e => {
    const d = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key]
    if (!fluido || !d) return
    e.preventDefault(); setTocando(false)
    correr(Math.max(0, Math.min(fim, Math.round(valor + d * .51))), 450)
  }
  const perto = Math.round(valor)
  const p = fim ? valor / fim * 100 : 0
  return (
    <div className="ms-tempo" data-fluido={fluido || undefined} data-ativo={ativo || tocando || undefined}>
      <button type="button" className="ms-tempo-play" onClick={tocar} aria-label={tocando ? 'Pausar' : 'Ver as projeções mudando, edição por edição'} title={tocando ? 'Pausar' : 'Ver as projeções mudando'}>
        <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
          {tocando ? <path d="M7 5h3.500v14H7zM13.500 5H17v14h-3.500z"/> : <path d="M8 5.200v13.600a.8.8 0 0 0 1.200.7l11-6.800a.8.8 0 0 0 0-1.400l-11-6.800A.8.8 0 0 0 8 5.200z"/>}
        </svg>
      </button>
      <span className="ms-tempo-trilho" style={{ '--p': p / 100 }}>
        <span className="ms-tempo-marcas" aria-hidden="true">{edicoes.map((e, i) => <i key={e} data-foi={i <= valor || undefined}/>)}</span>
        <input type="range" min="0" max={fim} step={fluido ? 0.01 : 1} value={valor} aria-label="Edição das projeções" aria-valuetext={edicoes[perto]}
          onChange={arrastar} onKeyDown={tecla} onPointerUp={() => fluido && !tocando && setTimeout(assentar)}/>
      </span>
      <span className="ms-tempo-nome" aria-live="off">{ativo || tocando ? <>Edição <b>{edicoes[perto]}</b></> : convite}</span>
      {aoSair && ativo && <button type="button" className="ms-tempo-sair" onClick={() => { setTocando(false); parar(); avisarTroca(); aoSair() }}>Mostrar todas</button>}
    </div>
  )
}
