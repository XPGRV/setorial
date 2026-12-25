import React from 'react'
import { createPortal } from 'react-dom'
import { FICHAS, PAGINAS } from './fichas.js'
import { CARD_SOURCES, DATASET_FILES, SOURCES } from './data-status.js'
import { fmtDataDate, fmtWhen, useDataStatus, usePresence } from './status-signal.jsx'

// Ficha da série: a linha da fonte, no topo de cada gráfico, vira um botão que
// mostra de onde vem o dado, a frequência, a última data e a conta. O texto da
// linha não muda; só ganha os atributos de botão (o "i" é desenhado no CSS).
const LINHA = '.card[data-card-id] > .card-head .card-eyebrow'
const LARGURA = 372
const COMO = { bloomberg: 'Bloomberg', coleta: 'Coleta automática', publicacao: 'Bloomberg, na planilha', manual: 'Preenchido à mão' }

const texto = el => {
  const c = el?.cloneNode(true)
  c?.querySelectorAll('.ms-rola').forEach(e => e.remove())
  return c?.textContent.replace(/\s+/g, ' ').trim() || ''
}
const idDe = linha => linha.closest('.card[data-card-id]')?.dataset.cardId

function marcar() {
  document.querySelectorAll(LINHA).forEach(l => {
    if (l.hasAttribute('data-ficha') || l.closest('.ms-tinta') || !FICHAS[idDe(l)]) return
    l.setAttribute('data-ficha', '')
    l.setAttribute('role', 'button')
    l.setAttribute('aria-haspopup', 'dialog')
    l.setAttribute('aria-expanded', 'false')
    l.title = 'De onde vem este dado'
    l.tabIndex = 0
  })
}

// Abre embaixo da linha; sem espaço, em cima
function lugar(linha, altura) {
  const r = linha.getBoundingClientRect(), W = document.documentElement.clientWidth, H = window.innerHeight
  const larg = Math.min(LARGURA, W - 24)
  const cabe = r.bottom + 10 + altura <= H - 12
  const top = cabe ? r.bottom + 10 : r.top - 10 - altura >= 12 ? r.top - 10 - altura : Math.max(12, H - 12 - altura)
  return { top, left: Math.max(12, Math.min(r.left - 16, W - larg - 12)), width: larg, transformOrigin: `28px ${cabe ? '0' : '100%'}` }
}

function Janela({ linha, cardId, fase, fechar }) {
  const { status } = useDataStatus()
  const ref = React.useRef(null)
  const [pos, setPos] = React.useState(null)
  const ficha = FICHAS[cardId], fontes = ficha.s || CARD_SOURCES[cardId] || []
  const conta = typeof ficha.c === 'function' ? ficha.c(texto(linha)) : ficha.c
  const titulo = texto(linha.closest('.card').querySelector('.card-title')) || 'Gráfico'
  const planilha = DATASET_FILES[SOURCES[fontes[0]]?.data.dataset]

  // camada de cima do navegador: aparece também sobre o gráfico em tela cheia
  React.useLayoutEffect(() => {
    const el = ref.current
    el.showPopover?.()
    setPos(lugar(linha, el.offsetHeight))
    el.focus({ preventScroll: true })
  }, [linha, !status])

  return createPortal(
    <div ref={ref} popover="manual" className={`ms-ficha ${fase}`} role="dialog" aria-label={`Ficha de ${titulo}`} tabIndex={-1}
      style={pos || { visibility: 'hidden', width: Math.min(LARGURA, window.innerWidth - 24) }}>
      <header><b>{titulo}</b><button type="button" onClick={() => fechar(true)} aria-label="Fechar">×</button></header>
      <dl>
        <dt>De onde vem</dt>
        <dd>
          {fontes.map(id => {
            const f = SOURCES[id], s = status?.sources?.[id]
            const data = f.kind === 'publicacao' ? s?.publishedAt && fmtWhen(s.publishedAt) : s?.dataDate && fmtDataDate(s.dataDate)
            return (
              <div className="ms-ficha-fonte" key={id}>
                <span>{f.label.replace(/ \((manual|publicação)\)$/, '')}<small>{COMO[f.kind]}{PAGINAS[id] && <> · <a href={PAGINAS[id]} target="_blank" rel="noreferrer">abrir a fonte</a></>}</small></span>
                <span>{data || '—'}<small>{f.kind === 'publicacao' ? 'publicado' : 'último dado'}</small></span>
              </div>
            )
          })}
        </dd>
        <dt>Frequência</dt><dd>{ficha.f}</dd>
        <dt>Como é calculado</dt><dd>{conta}</dd>
      </dl>
      {planilha && <footer>Arquivo: {planilha}</footer>}
    </div>, document.body)
}

export function FichaDaSerie() {
  const [aberta, setAberta] = React.useState(null) // { linha, cardId }
  const { mounted, phase } = usePresence(!!aberta, 130)
  const ultima = React.useRef(null)
  const atual = React.useRef(null)
  atual.current = aberta
  if (aberta) ultima.current = aberta

  const fechar = React.useCallback(devolverFoco => {
    const a = atual.current
    if (!a) return
    a.linha.setAttribute('aria-expanded', 'false')
    if (devolverFoco && a.linha.isConnected) a.linha.focus({ preventScroll: true })
    setAberta(null)
  }, [])

  React.useEffect(() => {
    let quadro = 0
    const varrer = () => { quadro = 0; marcar(); if (atual.current && !atual.current.linha.isConnected) fechar() }
    const olho = new MutationObserver(() => { if (!quadro) quadro = requestAnimationFrame(varrer) })
    olho.observe(document.getElementById('root'), { childList: true, subtree: true })
    marcar()

    const alternar = linha => {
      const era = atual.current?.linha === linha
      fechar(era)
      if (era) return
      linha.setAttribute('aria-expanded', 'true')
      setAberta({ linha, cardId: idDe(linha) })
    }
    const linhaDe = e => e.target.closest?.('[data-ficha]')
    const dentro = e => e.target.closest?.('.ms-ficha')
    const clique = e => { const l = linhaDe(e); if (l) alternar(l) }
    const fora = e => { if (atual.current && !dentro(e) && linhaDe(e) !== atual.current.linha) fechar() }
    const rolar = e => { if (atual.current && !e.target.closest?.('.ms-ficha')) fechar() }
    const tecla = e => {
      const l = linhaDe(e)
      if (l && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); alternar(l); return }
      if (!atual.current) return
      // com a ficha aberta, Esc fecha só ela, e não o gráfico em tela cheia
      if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); fechar(true) }
      if (e.key === 'Tab' && dentro(e)) {
        e.preventDefault(); e.stopImmediatePropagation()
        const f = [...document.querySelectorAll('.ms-ficha :is(a, button)')], i = f.indexOf(document.activeElement)
        f[(i + (e.shiftKey ? (i < 0 ? 0 : -1) : 1) + f.length) % f.length]?.focus()
      }
    }
    const tamanho = () => fechar()
    document.addEventListener('click', clique)
    document.addEventListener('pointerdown', fora, true)
    window.addEventListener('keydown', tecla, true)
    window.addEventListener('scroll', rolar, { capture: true, passive: true })
    window.addEventListener('resize', tamanho)
    return () => {
      olho.disconnect(); cancelAnimationFrame(quadro)
      document.removeEventListener('click', clique)
      document.removeEventListener('pointerdown', fora, true)
      window.removeEventListener('keydown', tecla, true)
      window.removeEventListener('scroll', rolar, { capture: true })
      window.removeEventListener('resize', tamanho)
    }
  }, [fechar])

  const f = aberta || ultima.current
  return mounted && f ? <Janela key={f.cardId} {...f} fase={phase} fechar={fechar}/> : null
}
