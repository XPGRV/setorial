import React from 'react'
import { Protecao } from './casca.jsx'
import { useFavoritos } from './favoritos.js'
import { nomeSetor, folhaAtual, setorDe } from './setores.js'
import { definirCompacto } from './tamanho-grafico.js'

// Faixa "Meus gráficos" da página inicial: os cartões de verdade, com os mesmos
// controles, em duas colunas. Os dados e o código das abas só são buscados quando
// a faixa está chegando à tela.
const CartaoDaAba = React.lazy(() => import('./painel-abas.jsx'))
const chave = f => `${f.ds}|${f.id}`
const onde = f => { const a = folhaAtual(f.ds, f.tab); return a.grupo ? `${a.grupo}, ${a.nome}` : a.nome === nomeSetor(a.setor) ? a.nome : `${nomeSetor(a.setor)}, ${a.nome}` }

const Espera = () => <div className="card ms-painel-osso" aria-hidden="true"/>

function Item({ f, perto, irPara }) {
  const [dados, setDados] = React.useState(null)
  const [erro, setErro] = React.useState(false)
  const buscar = React.useCallback(() => {
    setErro(false)
    window.carregarDataset(f.ds).then(setDados, () => setErro(true))
  }, [f.ds])
  React.useEffect(() => { if (perto) buscar() }, [perto, buscar])
  const abrir = () => irPara({ dataset: f.ds, tab: f.tab, cardId: f.id })
  return (
    <div className="ms-painel-item" data-setor={setorDe(f.ds)} data-ds={f.ds} data-tab={f.tab || undefined}>
      <button type="button" className="ms-painel-onde" onClick={abrir}>{onde(f)}</button>
      {erro ? <div className="card ms-painel-osso"><p>Não foi possível carregar.</p><button type="button" onClick={buscar}>Tentar de novo</button></div>
        : !dados ? <Espera/>
        : <Protecao reserva={<div className="card ms-painel-osso"><p>Não foi possível desenhar este gráfico.</p></div>}>
            <React.Suspense fallback={<Espera/>}><CartaoDaAba ds={f.ds} tab={f.tab} id={f.id} dados={dados}/></React.Suspense>
          </Protecao>}
    </div>
  )
}

export function Painel({ irPara }) {
  const favoritos = useFavoritos()
  const ref = React.useRef(null)
  const [perto, setPerto] = React.useState(false)
  definirCompacto(true) // cartões estreitos: gráficos no mesmo formato do celular
  React.useLayoutEffect(() => { definirCompacto(true); return () => definirCompacto(false) }, [])
  React.useEffect(() => {
    const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { setPerto(true); io.disconnect() } }, { rootMargin: '0px 0px 500px 0px' })
    io.observe(ref.current)
    return () => io.disconnect()
  }, [])
  return (
    <section ref={ref} className="ms-painel" aria-labelledby="ms-painel-t">
      <div className="ms-novas-topo"><h2 id="ms-painel-t">Meus gráficos</h2>{!!favoritos.length && <p>Clique na estrela de um gráfico para tirá-lo daqui</p>}</div>
      {favoritos.length ? (
        <div className="main ms-painel-grade">{favoritos.map(f => <Item key={chave(f)} f={f} perto={perto} irPara={irPara}/>)}</div>
      ) : (
        <p className="ms-painel-vazio">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true"><path d="M12 3.600l2.600 5.300 5.800.8-4.200 4.100 1 5.800-5.200-2.700-5.200 2.700 1-5.800-4.200-4.100 5.800-.8z"/></svg>
          Abra um setor e clique na estrela de um gráfico. Ele passa a aparecer aqui, neste navegador.
        </p>
      )}
    </section>
  )
}
