import React from 'react'
import { useNavigate } from 'react-router-dom'
import { Casca, Icone, Protecao, useModo } from './casca.jsx'
import { DataStatusBoard, DataStatusSummary } from './status-signal.jsx'
import { runRouteTransition } from './route-transition.js'
import { aplicarSetor, guardarDestino, nomeSetor, rotaDe } from './setores.js'
import { DATASETS_HOME } from './datasets-home.js'
import { Novidades } from './novidades.jsx'
import { Painel } from './painel.jsx'
import { anotarDatas } from './visita.js'
import { Grafico, Pilula } from './grafico.jsx'
import { Luz, useSurgir } from './efeitos.jsx'
import { abrirBloco, emAbertura } from './abertura.js'
import { MES, dataBR, definirPregao, num, ultimo, ultimoPregao, variacao } from './home-calculos.js'
import { area, calendario, degraus, duasLinhas, faixaMensal, faixas, janelaLocadoras, limites, mosaico, semanas } from './home-desenhos.jsx'

// ── Dados: um resumo por planilha, buscado em paralelo e sempre na rede ──────
function useResumos() {
  const [estado, setEstado] = React.useState({ series: {}, situacao: {}, recentes: {} })
  const buscar = React.useCallback(async (ds, atualizando) => {
    // atualizando: o que está na tela fica até o novo chegar
    if (!atualizando) setEstado(e => ({ ...e, situacao: { ...e.situacao, [ds]: 'carregando' } }))
    try {
      const r = await fetch(`/api/resumo-home?dataset=${ds}`, { cache: 'no-store', signal: AbortSignal.timeout(30000) })
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      const { series, recentes = [] } = await r.json()
      setEstado(e => ({ series: { ...e.series, ...series }, recentes: { ...e.recentes, [ds]: recentes }, situacao: { ...e.situacao, [ds]: 'pronto' } }))
    } catch {
      if (!atualizando) setEstado(e => ({ ...e, situacao: { ...e.situacao, [ds]: 'erro' } }))
    }
  }, [])
  React.useEffect(() => {
    DATASETS_HOME.forEach(ds => buscar(ds))
    const denovo = () => DATASETS_HOME.forEach(ds => buscar(ds, true))
    window.addEventListener('dashboard-refresh-success', denovo)
    return () => window.removeEventListener('dashboard-refresh-success', denovo)
  }, [buscar])
  return { ...estado, buscar }
}

// ── Peças ────────────────────────────────────────────────────────────────────
function Variacao({ serie, janela, etiqueta }) {
  const r = variacao(serie, janela)
  if (!r) return null
  const seta = r.direcao > 0 ? 'M5 1 9.5 9h-9z' : r.direcao < 0 ? 'M5 9 .5 1h9z' : 'M0 4h10v2.5H0z'
  return (
    <span className={`ms-vari${etiqueta ? ' is-etq' : ''}`} title={`Contra ${dataBR(r.base)}`}>
      <svg viewBox="0 0 10 10" role="img" aria-label={r.direcao > 0 ? 'alta' : r.direcao < 0 ? 'queda' : 'estável'}><path d={seta}/></svg>
      {r.texto}<em>{r.rotulo}</em>
    </span>
  )
}

// Série diária mais velha que a data do cabeçalho mostra a própria data
const Referencia = React.createContext('')
function DataPropria({ serie }) {
  const ref = React.useContext(Referencia), d = ultimo(serie)[0]
  return serie.freq === 'd' && d < ref ? ` · ${dataBR(d).slice(0, 5)}` : null
}
const Valor = ({ serie, dec = serie.dec, children }) => (
  <p className="ms-valor">{num(ultimo(serie)[1], dec)}<small>{children ?? serie.un}<DataPropria serie={serie}/></small></p>
)

// Componente próprio para a Protecao alcançar erros do conteúdo
const Conteudo = ({ desenhar, series }) => desenhar(series)

function Bloco({ area: grade, setor, classe = '', titulo, destino, irPara, dados, precisa, lado, children }) {
  const [ref, surgindo] = useSurgir(grade)
  const faltam = precisa.filter(([, chave]) => !dados.series[chave])
  const pendente = faltam.map(([ds]) => dados.situacao[ds])
  const erro = pendente.includes('erro')
  const espera = !erro && pendente.some(s => s !== 'pronto')
  return (
    <section className={`ms-bloco ${classe}`} style={{ '--area': grade }} data-setor={setor} data-bloco={grade} aria-busy={espera || undefined}
      ref={ref} data-surgindo={surgindo ? '' : undefined}>
      <Luz/>
      <div className="ms-bloco-topo">
        <a className="ms-cab" href={rotaDe(destino)} onClick={e => {
          if (e.metaKey || e.ctrlKey || e.shiftKey) return
          e.preventDefault(); irPara(destino, ref.current)
        }}>
          <span className="ms-selo"><Icone nome={setor}/></span><h2>{titulo || nomeSetor(setor)}</h2><Icone nome="ir" className="ir"/>
        </a>
        {!faltam.length && lado}
      </div>
      {!faltam.length ? (
          <Protecao reserva={<div className="ms-estado"><h3>Não foi possível desenhar</h3><p>Abra o setor para ver os gráficos.</p></div>}>
            <Conteudo desenhar={children} series={dados.series}/>
          </Protecao>
        )
        : erro ? (
          <div className="ms-estado"><h3>Não foi possível carregar</h3><p>O restante da página continua disponível.</p>
            <button type="button" onClick={() => faltam.forEach(([ds]) => dados.buscar(ds))}>Tentar de novo</button></div>
        ) : espera ? (
          <div className="ms-osso" role="status" aria-label="Carregando">{[42, 58, 50, 72, 64, 86, 78].map((h, i) => <i key={i} style={{ height: `${h}%`, animationDelay: `${i * 70}ms` }}/>)}</div>
        ) : <div className="ms-estado"><h3>Sem dados</h3><p>A planilha não trouxe esta série.</p></div>}
    </section>
  )
}

const MEDIDAS = [['boi', 'Boi'], ['carne', 'Carne'], ['exportacao', 'Exportação'], ['abates', 'Abates']]
// gráfico que cada medida abre; o volume exportado não tem gráfico próprio e abre o preço de exportação
const CARTAO_BOI = Object.fromEntries([['boi', 'precos', 'card-cattle'], ['carne', 'precos', 'card-carne-mi'], ['exportacao', 'precos', 'card-carne-me'], ['abates', 'abates', 'card-abates']]
  .map(([k, tab, cardId]) => [k, { dataset: 'beef_br', tab, cardId }]))
const GRAOS = [['soja', 'Soja'], ['milho', 'Milho'], ['algodao', 'Algodão']]

function Ancora({ serie, janela }) {
  const desenho = React.useMemo(() => mosaico(serie), [serie])
  const [mi, ma] = limites(serie)
  const mensal = serie.freq === 'm'
  return (
    <>
      <div className="ms-ancora-num">
        <div><p className="ms-nome">{serie.nome}{mensal ? `, ${dataBR(ultimo(serie)[0])}` : ''}</p><Valor serie={serie}/></div>
        <Variacao serie={serie} janela={mensal ? 'ano' : janela} etiqueta/>
        <div className="ms-escala"><span>{mi}</span><i/><span>{ma}</span></div>
      </div>
      <Grafico desenhar={desenho}/>
    </>
  )
}

// Um gráfico cujo desenho só muda quando as séries (ou a chave) mudam
function Desenho({ de, series, chave = '', className }) {
  const desenho = React.useMemo(() => de(...series, chave), [de, chave, ...series])
  return <Grafico desenhar={desenho} className={className}/>
}
const desenhoLocadoras = (a, b, c, janela) => faixas([a, b, c], janela)

export default function HomePage() {
  const navigate = useNavigate()
  const [modo, alternarModo] = useModo()
  const [janela, setJanela] = React.useState('dia')
  const [medida, setMedida] = React.useState('boi')
  const [grao, setGrao] = React.useState('soja')
  const dados = useResumos()

  React.useEffect(() => { aplicarSetor('inicio'); document.title = 'Dashboard Setorial'; if (!emAbertura()) window.scrollTo(0, 0) }, [])

  const irPara = React.useCallback((destino, bloco) => {
    if (bloco && document.documentElement.classList.contains('ms-abrindo')) return // segundo clique no mesmo bloco
    guardarDestino(destino)
    const ir = () => navigate(rotaDe(destino))
    if (!bloco || !abrirBloco(bloco, bloco.dataset.setor, ir)) runRouteTransition(ir)
  }, [navigate])

  const hoje = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
  const ref = Object.values(dados.series).filter(s => s.freq === 'd').map(s => ultimo(s)[0]).sort().at(-1) || ''
  const ate = ref && dataBR(ref)
  const pregao = React.useMemo(() => ultimoPregao(dados.series), [dados.series])
  definirPregao(pregao)
  const comum = { dados, irPara }

  // novidades só depois de todas as planilhas responderem, para a lista não pular
  const respondeu = DATASETS_HOME.every(ds => /pronto|erro/.test(dados.situacao[ds]))
  const recentes = React.useMemo(() => Object.values(dados.recentes).flat(), [dados.recentes])
  React.useEffect(() => { if (respondeu) anotarDatas(recentes) }, [respondeu, recentes])

  return (
    <Casca setor="inicio" irPara={irPara} irInicio={() => window.scrollTo({ top: 0, behavior: 'smooth' })} modo={modo} alternarModo={alternarModo}>
      <main>
        <div className="ms-cabeca">
          <div>
            <h1>{hoje[0].toUpperCase() + hoje.slice(1)}</h1>
            <p>{ate ? `${pregao ? `Último pregão em ${dataBR(pregao)}` : `Preços até ${ate}`}. Séries mensais e semanais mostram a própria data.` : 'Buscando os dados mais recentes'}</p>
          </div>
          <div className="ms-cabeca-lado"><span>Variação</span>
            <Pilula rotulo="Janela da variação" valor={janela} aoMudar={setJanela} opcoes={[['dia', 'Dia'], ['semana', 'Semana'], ['mes', 'Mês']]}/>
          </div>
        </div>

        <Novidades itens={recentes} pronto={respondeu} irPara={irPara}/>

        <Referencia.Provider value={ref}>
        <div className="ms-mosaico">
          <Bloco {...comum} area="a" setor="proteinas" classe="is-ancora" destino={CARTAO_BOI[medida]}
            precisa={[['beef_br', medida]]}
            lado={<Pilula rotulo="Medida do mosaico" valor={medida} aoMudar={setMedida} opcoes={MEDIDAS}/>}>
            {S => <Ancora key={medida} serie={S[medida]} janela={janela}/>}
          </Bloco>

          <Bloco {...comum} area="m" setor="macro" classe="is-cheio" destino={{ dataset: 'macro' }} precisa={[['macro', 'selic']]}>
            {S => {
              const u = S.selic.pontos.filter(p => !p.proj).at(-1)
              return <>
                <p className="ms-nome">Selic, média mensal</p>
                <p className="ms-valor">{num(u.v)}<small>% ao ano · {MES[u.mes - 1]}/{String(u.ano).slice(2)}</small></p>
                <Desenho de={degraus} series={[S.selic]}/>
              </>
            }}
          </Bloco>

          <Bloco {...comum} area="t" setor="transportes" classe="is-cheio is-estreito" destino={{ dataset: 'transportes', tab: 'fretes' }} precisa={[['transportes', 'frete']]}>
            {S => <>
              <div className="ms-linha"><div><p className="ms-miudo">Frete Sorriso–Santos</p><Valor serie={S.frete} dec={0}>R$/t · {dataBR(ultimo(S.frete)[0]).slice(0, 5)}</Valor></div><Variacao serie={S.frete} janela={janela}/></div>
              <Desenho de={semanas} series={[S.frete]}/>
            </>}
          </Bloco>

          <Bloco {...comum} area="g" setor="agro" destino={{ dataset: 'agro', tab: grao }} precisa={[['agro', grao]]}
            lado={<Pilula rotulo="Produto" valor={grao} aoMudar={setGrao} opcoes={GRAOS}/>}>
            {S => <>
              <div className="ms-linha"><div><p className="ms-nome">{S[grao].nome}</p><Valor serie={S[grao]}/></div><Variacao serie={S[grao]} janela={janela}/></div>
              <Desenho de={calendario} series={[S[grao]]}/>
            </>}
          </Bloco>

          <Bloco {...comum} area="f" setor="proteinas" classe="is-macio" titulo="Frango e porco" destino={{ dataset: 'poultry_br', tab: 'precos' }} precisa={[['poultry_br', 'frango'], ['poultry_br', 'porco']]}>
            {S => <>
              <div className="ms-linha is-topo">
                {[['frango', '--c'], ['porco', '--par']].map(([k, c]) => (
                  <div key={k}><p className="ms-valor is-medio" style={{ color: `var(${c})` }}>{num(ultimo(S[k])[1])}</p><p className="ms-miudo">{S[k].nome}, {S[k].un}<DataPropria serie={S[k]}/></p><Variacao serie={S[k]} janela={janela}/></div>
                ))}
              </div>
              <Desenho de={duasLinhas} series={[S.frango, S.porco]}/>
            </>}
          </Bloco>

          <Bloco {...comum} area="r" setor="rental" destino={{ dataset: 'rental', tab: 'peers' }} precisa={[['rental', 'localiza'], ['rental', 'movida'], ['rental', 'vamos']]}>
            {S => <>
              <p className="ms-miudo">Cada traço é um dia desde {dataBR((janelaLocadoras(S.localiza)[0] || ultimo(S.localiza))[0])}. O traço largo é o preço atual, em R$.</p>
              <Desenho de={desenhoLocadoras} series={[S.localiza, S.movida, S.vamos]} chave={janela}/>
            </>}
          </Bloco>

          <Bloco {...comum} area="s" setor="software" classe="is-macio is-estreito" destino={{ dataset: 'software', tab: 'peers' }} precisa={[['software', 'totvs']]}>
            {S => <>
              <div className="ms-linha"><div><p className="ms-nome">TOTVS</p><Valor serie={S.totvs}/></div><Variacao serie={S.totvs} janela={janela}/></div>
              <Desenho de={area} series={[S.totvs]}/>
            </>}
          </Bloco>

          <Bloco {...comum} area="w" setor="capitalgoods" destino={{ dataset: 'weg', tab: 'peers' }} precisa={[['weg', 'weg'], ['weg', 'trafo'], ['tupy', 'van']]}>
            {S => (
              <div className="ms-duplo">
                <div>
                  <div className="ms-linha"><div><p className="ms-nome">WEG</p><Valor serie={S.weg}/></div><Variacao serie={S.weg} janela={janela}/></div>
                  <Desenho de={faixaMensal} series={[S.weg]}/>
                </div>
                <div className="ms-lado">
                  <div className="ms-mini"><p className="ms-miudo">Transformadores, PPI EUA, {dataBR(ultimo(S.trafo)[0])}</p><b>{num(ultimo(S.trafo)[1], 1)}</b><Variacao serie={S.trafo} janela={janela}/></div>
                  <div className="ms-mini"><p className="ms-miudo">Frete van EUA, US$/milha, {dataBR(ultimo(S.van)[0]).slice(0, 5)}</p><b>{num(ultimo(S.van)[1])}</b><Variacao serie={S.van} janela={janela}/></div>
                </div>
              </div>
            )}
          </Bloco>
        </div>

        </Referencia.Provider>

        <Painel irPara={irPara}/>

        <details className="ms-planilhas">
          <summary>Dados por planilha<DataStatusSummary/><Icone nome="seta"/></summary>
          <DataStatusBoard onOpenDashboard={ds => irPara({ dataset: ds })}/>
        </details>
      </main>
    </Casca>
  )
}
