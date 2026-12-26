import React from 'react'
import { flushSync } from 'react-dom'
import { FOLHAS, SETORES, folhaAtual, marcaDe, nomeSetor, rotaDe, setorDe } from './setores.js'
import { IconeAba } from './icones-abas.jsx'
import { DESENHOS } from './desenhos.jsx'
import { Desenho, IconeDesenhado, Logo } from './logo.jsx'
import { LOGOS } from './logos.js'
import { graficosDaAba, searchDestinations } from './search-catalog.js'
import { DataStatusBadge, useAvisosDoMenu } from './status-signal.jsx'
import { SidebarRefresh } from './upload.jsx'
import { ligarAcoes } from './acoes.js'
import { ligarInteracoes } from './interacao.js'
import { ligarPilulas } from './pilulas.js'
import { Ambiente, Contexto, Trilho, useDock, useLegendaViva, useTrilho } from './efeitos.jsx'
import { useNumeros } from './numeros.js'
import { calmo } from './grafico.jsx'
import { virarModo } from './abertura.js'

// Casca do site: menu lateral, topo, barra do celular e busca.
// A mesma casca envolve a página inicial, as abas e o carregamento.

export function Icone({ nome, className = '' }) {
  return <svg className={`ms-ic ${className}`} data-ic={nome} viewBox="0 0 24 24" aria-hidden="true">{DESENHOS[nome]}</svg>
}

// ── Navegação ────────────────────────────────────────────────────────────────
const contemFolha = (item, ds, tab) => item.itens?.some(f => f.ds === ds && f.tab === tab)

// Ponto de status: só existe quando há dado atrasado ou coleta com erro.
const textoAviso = a => {
  const n = a.fontes.length
  return `${n} ${n > 1 ? 'fontes' : 'fonte'} com atraso ou erro: ${a.fontes.slice(0, 3).join(', ')}${n > 3 ? ` e mais ${n - 3}` : ''}`
}
const Ponto = ({ aviso }) => aviso
  ? <span className="ms-ponto" data-cor={aviso.cor} role="img" aria-label={textoAviso(aviso)} title={textoAviso(aviso)}/>
  : null

function Folha({ item, atual, irPara, i, avisos }) {
  const on = atual && item.ds === atual.ds && item.tab === atual.tab
  if (!item.ds) {
    return <span className="ms-folha is-breve" style={{ '--i': i }}><span><IconeAba nome={item.ic}/>{item.nome}</span><small>em breve</small></span>
  }
  return (
    <a className="ms-folha" style={{ '--i': i }} href={rotaDe(item)} data-folha={`${item.ds}/${item.tab || ''}`}
      aria-current={on ? 'page' : undefined}
      onClick={e => { if (!teclaNovaAba(e)) { e.preventDefault(); irPara({ dataset: item.ds, tab: item.tab }) } }}>
      <span><IconeAba nome={item.ic}/>{item.nome}<Ponto aviso={avisos[`${item.ds}/${item.tab || ''}`]}/></span>{item.emBreve && <small>em breve</small>}
    </a>
  )
}

const teclaNovaAba = e => e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1

// Lista que se desdobra. Fica sempre montada, para poder animar ao abrir e fechar.
function Dobra({ aberta, children, ...resto }) {
  return (
    <div className="ms-dobra" data-aberta={aberta ? '' : undefined} inert={aberta ? undefined : ''} {...resto}>
      <div className="ms-dobra-dentro">{children}</div>
    </div>
  )
}

function Grupo({ item, atual, irPara, i, avisos }) {
  const id = React.useId()
  const ativo = !!atual && contemFolha(item, atual.ds, atual.tab)
  const [aberto, setAberto] = React.useState(ativo)
  React.useEffect(() => { if (ativo) setAberto(true) }, [ativo])
  return (
    <div className="ms-grupo" data-ativo={ativo ? '' : undefined} style={{ '--i': i }}>
      <button type="button" className="ms-grupo-topo" aria-expanded={aberto} aria-controls={id} onClick={() => setAberto(a => !a)}>
        <span><IconeAba nome={item.ic}/>{item.nome}<Ponto aviso={avisos[`${item.itens[0].ds}/${aberto ? 'sem-aba' : '*'}`]}/></span><Icone nome="seta"/>
      </button>
      <Dobra aberta={aberto} id={id}>
        {item.itens.map((f, k) => <Folha key={f.tab} item={f} atual={atual} irPara={irPara} i={k} avisos={avisos}/>)}
      </Dobra>
    </div>
  )
}

// No menu, um grupo com uma página só vira link direto (Tupy abre Tupy, EUA)
const ITENS_MENU = Object.fromEntries(SETORES.map(s => [s.id,
  s.itens.map(i => (i.itens?.length === 1 ? { ...i.itens[0], nome: i.nome, ic: i.ic } : i))]))

function useAbertos(setor) {
  const [abertos, setAbertos] = React.useState([setor])
  const antes = React.useRef(setor)
  React.useLayoutEffect(() => {
    if (antes.current !== setor) { antes.current = setor; setAbertos([setor]) }
  }, [setor])
  // um setor por vez, além daquele em que a pessoa está
  const alternar = (id, lista) => {
    // em tela baixa, a lista recém-aberta rola até aparecer inteira
    if (!abertos.includes(id)) setTimeout(() => document.getElementById(lista)?.scrollIntoView({ block: 'nearest', behavior: calmo() ? 'auto' : 'smooth' }), 400)
    setAbertos(a => (a.includes(id) ? a.filter(x => x !== id) : [...a.filter(x => x === setor), id]))
  }
  return [abertos, alternar]
}

// `compacto`: menu só com ícones; a lista do setor abre num painel ao lado
function ListaSetores({ setor, atual, irPara, irInicio, compacto }) {
  const id = React.useId()
  const [abertos, alternar] = useAbertos(setor)
  const [painel, setPainel] = React.useState(null)
  const avisos = useAvisosDoMenu()
  React.useEffect(() => { setPainel(null) }, [compacto, atual?.ds, atual?.tab])
  React.useLayoutEffect(() => {
    if (!painel) return
    const el = document.getElementById(id + painel), botao = document.querySelector(`[aria-controls="${id + painel}"]`)
    el.style.top = `${Math.max(12, Math.min(botao.getBoundingClientRect().top - 10, window.innerHeight - el.offsetHeight - 12))}px`
    const fora = e => { if (!el.contains(e.target) && !botao.contains(e.target)) setPainel(null) }
    const esc = e => { if (e.key === 'Escape') { setPainel(null); botao.focus() } }
    document.addEventListener('pointerdown', fora)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('pointerdown', fora); document.removeEventListener('keydown', esc) }
  }, [painel, id])

  return (
    <>
      <a className="ms-item is-inicio" href="/home" title="Início" aria-current={setor === 'inicio' ? 'page' : undefined}
        onClick={e => { if (!teclaNovaAba(e)) { e.preventDefault(); irInicio() } }}>
        <span className="ms-selo"><Icone nome="inicio"/></span><span className="ms-item-nome">Início</span>
      </a>
      {SETORES.map(s => {
        const ativo = s.id === setor
        const itens = ITENS_MENU[s.id]
        const dentro = <><span className="ms-selo"><Icone nome={s.id}/></span><span className="ms-item-nome">{s.nome}</span><Ponto aviso={avisos[s.id]}/></>
        const comum = { className: 'ms-item', 'data-setor': s.id, title: compacto ? s.nome : undefined, 'aria-current': ativo ? 'true' : undefined }
        if (itens.length === 1) {
          const f = itens[0]
          return (
            <a key={s.id} {...comum} href={rotaDe(f)}
              onClick={e => { if (!teclaNovaAba(e)) { e.preventDefault(); if (!ativo) irPara({ dataset: f.ds, tab: f.tab }) } }}>{dentro}</a>
          )
        }
        const aberto = compacto ? painel === s.id : abertos.includes(s.id)
        return (
          <React.Fragment key={s.id}>
            <button type="button" {...comum} aria-label={avisos[s.id] ? `${s.nome}, ${textoAviso(avisos[s.id])}` : s.nome} aria-expanded={aberto} aria-controls={id + s.id}
              onClick={() => (compacto ? setPainel(p => (p === s.id ? null : s.id)) : alternar(s.id, id + s.id))}>
              {dentro}<Icone nome="seta" className="ms-item-seta"/>
            </button>
            <Dobra aberta={aberto} id={id + s.id} data-flutua={compacto ? '' : undefined}>
              <div className="ms-sub" data-setor={s.id}>
                {compacto && <p className="ms-sub-titulo">{s.nome}</p>}
                {itens.map((i, k) => i.itens
                  ? <Grupo key={i.nome} item={i} atual={atual} irPara={irPara} i={k} avisos={avisos}/>
                  : <Folha key={i.nome} item={i} atual={atual} irPara={irPara} i={k} avisos={avisos}/>)}
              </div>
            </Dobra>
          </React.Fragment>
        )
      })}
    </>
  )
}

const MENU_COMPACTO = '(min-width: 820px) and (max-width: 1239px)'
function useMenuCompacto() {
  const [sim, setSim] = React.useState(() => window.matchMedia(MENU_COMPACTO).matches)
  React.useEffect(() => {
    const mq = window.matchMedia(MENU_COMPACTO), h = () => setSim(mq.matches)
    mq.addEventListener('change', h)
    return () => mq.removeEventListener('change', h)
  }, [])
  return sim
}

// Abas do setor em linha, para telas em que o menu não mostra o submenu.
function FaixaAbas({ setor, atual, irPara }) {
  const ref = React.useRef(null)
  const itens = (SETORES.find(s => s.id === setor)?.itens || [])
    .flatMap(i => i.itens ? i.itens.map(f => ({ ...f, rotulo: i.itens.length > 1 ? `${i.nome} · ${f.nome}` : i.nome, ic: i.itens.length > 1 ? f.ic : i.ic })) : i.ds ? [{ ...i, rotulo: i.nome }] : [])
  const chave = `${atual?.ds}/${atual?.tab}`
  React.useEffect(() => {
    const faixa = ref.current, on = faixa?.querySelector('[aria-current]')
    if (on) faixa.scrollLeft = on.offsetLeft - (faixa.clientWidth - on.offsetWidth) / 2
  }, [chave])
  if (itens.length < 2) return null
  return (
    <nav className="ms-faixa" ref={ref} aria-label={`Abas de ${nomeSetor(setor)}`}>
      {itens.map(f => (
        <button type="button" key={`${f.ds}/${f.tab}`}
          aria-current={atual && f.ds === atual.ds && f.tab === atual.tab ? 'page' : undefined}
          onClick={() => irPara({ dataset: f.ds, tab: f.tab })}><IconeAba nome={f.ic}/>{f.rotulo}</button>
      ))}
    </nav>
  )
}

// ── Busca ────────────────────────────────────────────────────────────────────
// Últimas abas abertas neste navegador, da mais nova para a mais antiga
const CHAVE_RECENTES = 'rx-abas-recentes'
const mesmaAba = (a, b) => a.ds === b.ds && (a.tab || '') === (b.tab || '')
const recentes = () => {
  try {
    const guardadas = JSON.parse(localStorage.getItem(CHAVE_RECENTES) || '[]')
    return guardadas.map(r => FOLHAS.find(f => mesmaAba(f, r))).filter(Boolean)
  } catch { return [] }
}
function anotarAba(atual) {
  const lista = [atual, ...recentes().filter(f => !mesmaAba(f, atual))].slice(0, 6)
  try { localStorage.setItem(CHAVE_RECENTES, JSON.stringify(lista.map(({ ds, tab }) => ({ ds, tab })))) } catch {}
}
const nomeDaAba = f => (f.grupo ? `${f.grupo} · ${f.nome}` : f.nome)
const itemDaAba = f => ({ dataset: f.ds, tab: f.tab, label: nomeDaAba(f), breadcrumb: nomeSetor(f.setor) })

// Quantas empresas ficaram de fora dos logos mostrados
const restantes = (r, logos) => (logos.length > 1 ? TODAS[r.dataset].length - logos.length : 0)

// Ícone da aba de cada resultado e, à direita, o logo das empresas que estão nela.
// Quem digita o nome de uma empresa vê só o logo dela.
const icDaAba = r => { const f = folhaAtual(r.dataset, r.tab); return (r.tab || !f?.grupo) && f?.ic !== r.dataset ? f?.ic : null }
const simples = t => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()
const COMPARADAS = { rental: ['localiza', 'movida', 'vamos'], software: ['totvs', 'sap', 'oracle'], weg: ['weg', 'abb', 'hitachi'] }
const TODAS = { ...COMPARADAS, software: ['totvs', 'sap', 'sage', 'oracle', 'salesforce', 'adobe', 'microsoft'],
  weg: ['weg', 'abb', 'nidec', 'regal', 'eaton', 'siemens', 'schneider', 'gevernova', 'hitachi', 'hyosung'] }
function logosDe(r, q) {
  const peers = folhaAtual(r.dataset, r.tab)?.tab === 'peers', p = simples(q)
  const pedida = p.length > 1 && peers && TODAS[r.dataset]?.find(k => simples(LOGOS[k].nome).startsWith(p))
  return pedida ? [pedida] : peers && COMPARADAS[r.dataset] || (LOGOS[r.dataset] ? [r.dataset] : [])
}

// Antes de digitar: gráficos da aba aberta e últimas abas visitadas
function sugestoes(atual) {
  const abas = recentes().filter(f => !atual || !mesmaAba(f, atual)).slice(0, 4)
  const grupos = []
  if (abas.length) grupos.push({ titulo: 'Abertas recentemente', itens: abas.map(itemDaAba) })
  if (atual) {
    const itens = graficosDaAba(r => r.dataset === atual.ds && mesmaAba(folhaAtual(r.dataset, r.tab), atual))
      .map(r => ({ r, el: document.querySelector(`[data-card-id="${r.cardId}"]`) || document.getElementById(r.cardId) })).filter(x => x.el)
      .sort((a, b) => (a.el.compareDocumentPosition(b.el) & 4 ? -1 : 1)).map(x => ({ ...x.r, breadcrumb: 'Ir para o gráfico' }))
    if (itens.length) grupos.push({ titulo: `Nesta aba, ${nomeDaAba(atual)}`, itens })
  } else if (!abas.length) {
    grupos.push({ titulo: 'Setores', itens: SETORES.map(s => ({ ...itemDaAba(FOLHAS.find(f => f.setor === s.id)), label: s.nome, breadcrumb: nomeDaAba(FOLHAS.find(f => f.setor === s.id)) })) })
  }
  return grupos
}

// A caixa nasce do tamanho e no lugar da barra do topo, e volta para ela
function encaixar(d) {
  const barra = document.querySelector('.ms-topo .ms-busca')
  const b = barra?.getBoundingClientRect()
  if (!b?.width) { d.style.left = d.style.top = ''; d.removeAttribute('data-cresce'); return null }
  d.setAttribute('data-cresce', '')
  // com o topo encolhido, a barra fica rente à borda: o campo baixa de altura
  // para a lupa não sair do lugar
  const meio = b.top + b.height / 2
  const campo = Math.max(44, Math.min(68, 2 * (meio - 4)))
  d.style.setProperty('--campo', `${campo}px`)
  const lupa = barra.querySelector('svg').getBoundingClientRect().left
  const larg = d.offsetWidth
  const x = Math.max(8, Math.min(lupa - 22, window.innerWidth - larg - 12)), y = meio - campo / 2
  d.style.left = `${x}px`; d.style.top = `${y}px`
  return `inset(${b.top - y}px ${x + larg - b.right}px ${y + d.offsetHeight - b.bottom}px ${b.left - x}px round 16px)`
}
const ABERTA = 'inset(-50px -50px -70px -50px round 26px)'

function Busca({ aberta, fechar, irPara, atual }) {
  const ref = React.useRef(null)
  const saida = React.useRef(null)
  const [q, setQ] = React.useState('')
  const [sel, setSel] = React.useState(0)
  const vazia = !q.trim()
  const grupos = React.useMemo(() => {
    if (!aberta) return []
    if (vazia) return sugestoes(atual)
    const itens = searchDestinations(q).slice(0, 10)
    return itens.length ? [{ itens }] : []
  }, [aberta, q, atual])
  const achados = grupos.flatMap(g => g.itens)
  React.useEffect(() => { setSel(0) }, [q])
  React.useLayoutEffect(() => {
    const d = ref.current
    if (!aberta || d.open) return
    setSel(0); d.showModal(); d.querySelector('input').focus()
    const de = encaixar(d)
    if (de && !calmo()) d.animate({ clipPath: [de, ABERTA] }, { duration: 340, easing: 'cubic-bezier(.22, .9, .28, 1)' })
  }, [aberta])
  React.useEffect(() => {
    ref.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' })
  }, [sel])

  const sair = () => {
    const d = ref.current
    if (!d.open || saida.current) return
    const para = calmo() ? null : encaixar(d)
    if (!para) { d.close(); return }
    d.setAttribute('data-saindo', '')
    saida.current = d.animate({ clipPath: [ABERTA, para] }, { duration: 200, easing: 'cubic-bezier(.4, 0, .2, 1)', fill: 'forwards' })
    const fim = () => { d.close(); d.removeAttribute('data-saindo'); saida.current?.cancel(); saida.current = null }
    saida.current.finished.then(fim, () => {})
  }
  const escolher = r => { if (r) { ref.current.close(); irPara(r) } }
  const teclas = e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const n = achados.length || 1
      setSel(i => (i + (e.key === 'ArrowDown' ? 1 : -1) + n) % n)
    } else if (e.key === 'Enter') { e.preventDefault(); escolher(achados[sel]) }
  }
  return (
    <dialog ref={ref} className="ms-busca-caixa" aria-label="Buscar" onClose={() => { setQ(''); fechar() }}
      onCancel={e => { e.preventDefault(); sair() }} onClick={e => { if (e.target === ref.current) sair() }}>
      <label className="ms-busca-campo">
        <Icone nome="busca"/>
        <input type="search" value={q} onChange={e => setQ(e.target.value)} onKeyDown={teclas}
          placeholder="Boi gordo, Selic, Transformadores…" autoComplete="off" aria-label="Buscar aba ou gráfico"
          role="combobox" aria-expanded={achados.length > 0} aria-controls="ms-achados"
          aria-activedescendant={achados.length ? `ms-op${sel}` : undefined}/>
        <button type="button" className="ms-fechar" onClick={sair} aria-label="Fechar"><Icone nome="x"/></button>
      </label>
      <div className="ms-achados" id="ms-achados" role="listbox">
        {grupos.map((g, k) => {
          const antes = grupos.slice(0, k).reduce((n, x) => n + x.itens.length, 0)
          return (
            <div role="group" key={g.titulo || 'achados'} aria-label={g.titulo}>
              {g.titulo && <h3 aria-hidden="true">{g.titulo}</h3>}
              {g.itens.map((r, n) => {
                const s = setorDe(r.dataset), i = antes + n, logos = logosDe(r, q), mais = restantes(r, logos)
                return (
                  <button type="button" role="option" id={`ms-op${i}`} key={`${r.dataset}/${r.tab}/${r.cardId || i}`} tabIndex={-1}
                    data-setor={s} aria-selected={i === sel} onMouseMove={() => setSel(i)} onClick={() => escolher(r)}>
                    <span className="ms-selo">{icDaAba(r) ? <IconeAba nome={icDaAba(r)}/> : <Icone nome={s}/>}</span>
                    <span>{r.label}<small>{r.breadcrumb}</small></span>
                    <span className="ms-achado-logos">{logos.map(k => <Logo key={k} nome={k}/>)}{mais > 0 && <b aria-label={`e mais ${mais} empresas`}>+{mais}</b>}</span>
                  </button>
                )
              })}
            </div>
          )
        })}
        {!achados.length && !vazia && <div className="ms-sem-achado"><Desenho nome="semachado"/></div>}
        {!achados.length && <p data-vazio={vazia ? undefined : ''}>{vazia ? 'Digite o nome de um gráfico, commodity, empresa ou setor.' : `Nada encontrado para “${q}”.`}</p>}
      </div>
    </dialog>
  )
}

// ── Menu lateral ─────────────────────────────────────────────────────────────
// Fica fora das páginas e nunca é recriado: assim as listas, a marca e a rolagem
// dele continuam em movimento enquanto a página troca. Cada página só avisa
// onde está e o que fazer nos cliques.
let paginaAtual = null
const ouvintes = new Set()
const avisarMenu = p => { paginaAtual = p; ouvintes.forEach(f => f()) }
const ouvirMenu = f => { ouvintes.add(f); return () => ouvintes.delete(f) }

export function MenuLateral() {
  const pagina = React.useSyncExternalStore(ouvirMenu, () => paginaAtual)
  return pagina ? <Menu {...pagina}/> : <nav className="ms-menu"/>
}

function Menu({ setor, atual, irPara, irInicio, carregando }) {
  const compacto = useMenuCompacto()
  const trilho = useTrilho(setor, `${atual?.ds}/${atual?.tab}/${compacto}`)
  useDock(trilho.menu)
  return (
    <>
      <a className="ms-pular" href="#conteudo">Ir para os gráficos</a>
      <nav className="ms-menu" aria-label="Setores" ref={trilho.menu} data-carregando={carregando ? '' : undefined}>
        {trilho.fundos}
        <a className="ms-marca" href="/home" onClick={e => { if (!teclaNovaAba(e)) { e.preventDefault(); irInicio() } }}>
          <img src="/xp-asset-logo.svg" alt="XP Asset Management, início" width="142" height="45"/>
        </a>
        <ListaSetores setor={setor} atual={atual} irPara={irPara} irInicio={irInicio} compacto={compacto}/>
        <div className="ms-menu-rodape"><SidebarRefresh/></div>
      </nav>
      <Ambiente setor={setor} menu={trilho.menu}/>
    </>
  )
}

// Ícone da aba do navegador na cor do setor ou da empresa
let iconePreto = null
async function pintarIcone(cor) {
  const link = document.querySelector('link[rel=icon]')
  try {
    iconePreto ||= { href: link.href, svg: fetch(link.href).then(r => r.text()) }
    const svg = await iconePreto.svg
    link.href = cor && svg.includes('fill="#000"') ? `data:image/svg+xml,${encodeURIComponent(svg.replace('fill="#000"', `fill="${cor}"`))}` : iconePreto.href
  } catch { iconePreto = null }
}

// ── Casca ────────────────────────────────────────────────────────────────────
export function Casca({ setor, dataset, tab, irPara, irInicio, modo, alternarModo, planilha, carregando, children }) {
  const atual = dataset ? folhaAtual(dataset, tab) : null
  const [buscando, setBuscando] = React.useState(false)
  const folhaRef = React.useRef(null)
  const abrirSetores = () => folhaRef.current?.showModal()
  const fecharSetores = () => folhaRef.current?.close()
  const fecharBusca = React.useCallback(() => setBuscando(false), [])
  useLegendaViva()
  useNumeros()
  React.useEffect(() => {
    const fins = [ligarAcoes(), ligarInteracoes(), ligarPilulas()]
    return () => fins.forEach(f => f())
  }, [])

  React.useEffect(() => {
    const h = e => {
      const digitando = /^(input|textarea|select)$/i.test(document.activeElement?.tagName || '')
      if ((e.key === '/' && !digitando) || (e.key.toLowerCase() === 'k' && (e.ctrlKey || e.metaKey))) {
        e.preventDefault(); setBuscando(true)
      }
    }
    document.addEventListener('keydown', h)
    return () => document.removeEventListener('keydown', h)
  }, [])

  React.useEffect(() => { if (atual) anotarAba(atual) }, [atual?.ds, atual?.tab])
  React.useEffect(() => { pintarIcone(dataset && marcaDe(setor, dataset)?.aba) }, [setor, dataset])

  const nav = { setor, atual, irPara, irInicio }
  React.useLayoutEffect(() => { avisarMenu({ ...nav, carregando }) })
  const fechando = fn => (...a) => { fecharSetores(); fn(...a) }
  const rotuloModo = modo === 'dark' ? 'Usar modo claro' : 'Usar modo escuro'

  return (
    <>
      <div className="ms-palco">
        <div className="ms-miolo">
          <header className={`ms-topo${atual ? ' is-fixo' : ''}`}>
            <a className="ms-marca-topo" href="/home" onClick={e => { if (!teclaNovaAba(e)) { e.preventDefault(); irInicio() } }}>
              <img src="/xp-asset-logo.svg" alt="XP Asset Management, início" width="112" height="35"/>
            </a>
            <button type="button" className="ms-busca" aria-label="Buscar aba ou gráfico" onClick={() => setBuscando(true)}>
              <Icone nome="busca"/><span>Buscar aba ou gráfico</span><kbd>/</kbd>
            </button>
            {atual && <Contexto icone={<Icone nome={setor}/>} aba={atual.grupo ? `${atual.grupo} · ${atual.nome}` : atual.nome} chave={`${dataset}/${atual.tab}`}/>}
            <div className="ms-topo-fim">
              <DataStatusBadge planilha={planilha}/>
              <button type="button" className="ms-botao" onClick={e => virarModo(e.currentTarget, () => flushSync(alternarModo))} aria-label={rotuloModo} title={rotuloModo}>
                <span key={modo} className="ms-astro"><Icone nome={modo === 'dark' ? 'sol' : 'lua'}/></span>
              </button>
            </div>
          </header>
          {atual && <FaixaAbas setor={setor} atual={atual} irPara={irPara}/>}
          <div id="conteudo" tabIndex={-1}>{children}</div>
        </div>
      </div>

      {atual && <Trilho chave={`${dataset}/${atual.tab}`}/>}

      <nav className="ms-barra" aria-label="Principal">
        <button type="button" aria-current={setor === 'inicio' ? 'page' : undefined} onClick={irInicio}><Icone nome="inicio"/>Início</button>
        <button type="button" aria-current={setor !== 'inicio' ? 'page' : undefined} onClick={abrirSetores}><Icone nome="grade"/>Setores</button>
        <button type="button" onClick={() => setBuscando(true)}><Icone nome="busca"/>Buscar</button>
      </nav>

      <dialog ref={folhaRef} className="ms-setores" aria-label="Setores"
        onClick={e => { if (e.target === folhaRef.current) fecharSetores() }}>
        <div className="ms-setores-topo"><h2>Setores</h2>
          <button type="button" className="ms-fechar" onClick={fecharSetores} aria-label="Fechar"><Icone nome="x"/></button>
        </div>
        <ListaSetores {...nav} irPara={fechando(irPara)} irInicio={fechando(irInicio)}/>
        <div className="ms-menu-rodape"><SidebarRefresh/></div>
      </dialog>

      <Busca aberta={buscando} fechar={fecharBusca} irPara={irPara} atual={atual}/>
    </>
  )
}

export function Carregando({ titulo, setor, dataset }) {
  const marca = marcaDe(setor, dataset)
  return (
    <div className="ms-espera" role="status" aria-label={`Carregando ${titulo}`}>
      <div className="ms-cabeca" data-marca={dataset} style={{ '--marca': marca.cor, '--marca-tom': marca.tom }}><div><h1>{titulo}</h1><p>Buscando os dados mais recentes</p></div></div>
      <div className="ms-espera-logo" aria-hidden="true">{LOGOS[dataset] ? <Logo nome={dataset} gira/> : <IconeDesenhado nome={setor} gira/>}</div>
      {[0, 1].map(k => (
        <div className="card ms-osso" key={k} aria-hidden="true">
          {[42, 58, 50, 72, 64, 86, 78, 90, 70, 82].map((h, i) => <i key={i} style={{ height: `${h}%`, animationDelay: `${i * 70}ms` }}/>)}
        </div>
      ))}
    </div>
  )
}

// Modo claro/escuro compartilhado por todas as páginas.
export function useModo() {
  const [modo, setModo] = React.useState(() => document.documentElement.dataset.mode === 'dark' ? 'dark' : 'light')
  React.useEffect(() => {
    document.documentElement.dataset.mode = modo
    try { localStorage.setItem('rx-color-mode', modo) } catch {}
  }, [modo])
  return [modo, () => setModo(m => (m === 'dark' ? 'light' : 'dark'))]
}

// Um erro num bloco (ou numa página) fica contido nele, em vez de apagar o site.
export class Protecao extends React.Component {
  state = { erro: false }
  static getDerivedStateFromError() { return { erro: true } }
  render() { return this.state.erro ? this.props.reserva : this.props.children }
}

export function FalhaPagina() {
  return (
    <div className="card ms-estado ms-falha" role="alert">
      <Desenho nome="semrede"/>
      <h3>Não foi possível carregar esta página</h3>
      <p>Verifique a conexão e tente de novo.</p>
      <button type="button" onClick={() => window.location.reload()}>Recarregar</button>
    </div>
  )
}
