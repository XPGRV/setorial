import React from 'react'
import { IconeAba } from './icones-abas.jsx'

// Página das empresas ainda sem dados: o logo se desenha na cor da empresa e, ao
// lado, sugestões de gráficos (ainda não decididos). Quando a aba ganhar dados, ela sai daqui.
const EMPRESAS = {
  embraer: { nome: 'Embraer', itens: [
    ['producao', 'Entregas', 'Aviões entregues por trimestre: comercial, executiva e defesa'],
    ['preco', 'Carteira de pedidos', 'Backlog por segmento e quanto ele cobre de entregas'],
    ['peers', 'Peers', 'Ação e múltiplo contra as concorrentes globais'],
  ] },
  marcopolo: { nome: 'Marcopolo', itens: [
    ['producao', 'Produção de ônibus', 'Carrocerias produzidas no Brasil, por tipo'],
    ['preco', 'Exportações', 'Valor e volume exportados, como nas abas da WEG'],
    ['peers', 'Peers', 'Ação e múltiplo contra as concorrentes'],
  ] },
}

export function EmBreve({ id }) {
  const { nome, itens } = EMPRESAS[id]
  const logo = React.useRef(null)
  // comprimento 1 em cada traço, para todos se desenharem no mesmo tempo
  React.useLayoutEffect(() => {
    logo.current.querySelectorAll('path').forEach((p, i) => { p.setAttribute('pathLength', 1); p.style.setProperty('--k', i) })
  }, [id])
  return (
    <main className="main ms-breve" data-empresa={id} key={id}>
      <section className="ms-breve-marca">
        <div ref={logo} className="ms-breve-logo"><IconeAba nome={id}/></div>
        <div><h2>Em breve</h2><p>Os dados e gráficos da {nome} vão entrar aqui.</p></div>
      </section>
      <section className="ms-breve-lista" aria-labelledby="ms-breve-t">
        <h2 id="ms-breve-t">O que pode entrar</h2>
        <ul>
          {itens.map(([ic, t, d], i) => <li key={t} style={{ '--i': i }}><span className="ms-selo"><IconeAba nome={ic}/></span><div><b>{t}</b><p>{d}</p></div></li>)}
        </ul>
      </section>
    </main>
  )
}
