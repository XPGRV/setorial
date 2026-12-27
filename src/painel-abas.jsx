import React from 'react'
import { AbatesTab, PrecosTab } from './app.jsx'
import { BeefUSTab } from './beef-us-tab.jsx'
import { PoultryBRTab } from './poultry-br-tab.jsx'
import { PoultryUSTab } from './poultry-us-tab.jsx'
import { MacroTab } from './macro-tab.jsx'
import { WegTab } from './weg-tab.jsx'
import { RentalTab } from './rental-tab.jsx'
import { TransportesTab } from './transportes-tab.jsx'
import { AgroTab } from './agro-tab.jsx'
import { SoftwareTab } from './software-tab.jsx'
import { TupyTab } from './tupy-tab.jsx'

// Um cartão de uma aba, sozinho, para a página inicial. A aba é percorrida só até
// chegar ao cartão pedido: os outros não são desenhados.
const ABAS = { beef_us: BeefUSTab, poultry_br: PoultryBRTab, poultry_us: PoultryUSTab, macro: MacroTab, weg: WegTab, rental: RentalTab, transportes: TransportesTab, agro: AgroTab, software: SoftwareTab, tupy: TupyTab }
const abaDe = (ds, tab) => (ds === 'beef_br' ? (tab === 'abates' ? AbatesTab : PrecosTab) : ABAS[ds])

function achar(no, id) {
  if (Array.isArray(no)) { for (const n of no) { const r = achar(n, id); if (r) return r } return null }
  if (!React.isValidElement(no)) return null
  const { props, type } = no, cartao = props.cardId ?? props['data-card-id']
  if (cartao != null) return cartao === id ? no : null
  if (typeof type === 'string' || type === React.Fragment) {
    // vários ramos podem levar a ele (um componente só diz qual é depois de rodar)
    const filhos = React.Children.toArray(props.children).map(f => achar(f, id)).filter(Boolean)
    return filhos.length > 1 ? <>{filhos}</> : filhos[0] || null
  }
  return typeof type === 'function' && !type.prototype?.isReactComponent ? <Ate key={no.key} tipo={type} props={props} id={id}/> : null
}
const Ate = ({ tipo, props, id }) => achar(tipo(props), id)

export default function CartaoDaAba({ ds, tab, id, dados }) {
  const Aba = abaDe(ds, tab)
  return Aba ? <Ate tipo={Aba} props={{ data: dados, accent: 'var(--accent)', tab: tab || undefined }} id={id}/> : null
}
