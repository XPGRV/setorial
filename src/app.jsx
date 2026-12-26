import React from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Casca, useModo } from './casca.jsx'
import { DATASETS, FOLHAS, aplicarSetor, folhaAtual, guardarDestino, nomeSetor, retirarDestino, rotaDe, setorDe } from './setores.js'
import { CONSULTA_CELULAR } from './tamanho-grafico.js'
import { runRouteTransition } from './route-transition.js'
import { useSurgirCartoes } from './efeitos.jsx'
import { desistirDaAba, entrarDeLado, fecharNoBloco, subirPagina, virarAba } from './abertura.js'
import { topoDoCartao, useDestaque } from './destaque.js'
import { useTrechoNovo } from './trecho-novo.js'
import { THEMES, ThemePicker } from './reactive.js'
import { DataStatusCards } from './status-signal.jsx'
import { BeefUSTab, EdgebeeefChart, EdgebeeefControls } from './beef-us-tab.jsx'
import { PoultryBRTab } from './poultry-br-tab.jsx'
import { PoultryUSTab } from './poultry-us-tab.jsx'
import { MacroTab } from './macro-tab.jsx'
import { WegTab } from './weg-tab.jsx'
import { RentalTab } from './rental-tab.jsx'
import { TransportesTab } from './transportes-tab.jsx'
import { AgroTab } from './agro-tab.jsx'
import { SoftwareTab } from './software-tab.jsx'
import { TupyTab } from './tupy-tab.jsx'
import { CicloDoBoi } from './ciclo-boi.jsx'
import { EVENTS, MONTHS_PT, availableYears, fmt, latestNonNull } from './data-utils.jsx'
import { PriceCard, DailySeasonalCard } from './price-card.jsx'

// Main app — 2 tabs (Preços/Spreads, Abates)
const { useState, useEffect, useMemo, useRef, useCallback } = React;

const TYPE_STACKS = {
  modern:    { name: 'Moderno',    sans: '"Funnel Sans", "Segoe UI", system-ui, sans-serif', mono: '"Funnel Sans", "Segoe UI", system-ui, sans-serif' },
  editorial: { name: 'Editorial',  sans: '"Instrument Serif", Georgia, serif',    mono: '"JetBrains Mono", monospace' },
  swiss:     { name: 'Suíça',      sans: '"Space Grotesk", system-ui, sans-serif', mono: '"Space Mono", ui-monospace, monospace' },
  humanist:  { name: 'Humanista',  sans: '"Work Sans", system-ui, sans-serif',     mono: '"IBM Plex Mono", ui-monospace, monospace' },
};

// Fontes das tipografias alternativas — só o stack padrão (modern) vem no
// index.html; os demais são injetados aqui quando o usuário os seleciona.
const FONT_STACK_URLS = {
  editorial: 'https://fonts.googleapis.com/css2?family=Instrument+Serif&family=JetBrains+Mono:wght@400;500&display=swap',
  swiss:     'https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600&family=Space+Mono:wght@400&display=swap',
  humanist:  'https://fonts.googleapis.com/css2?family=Work+Sans:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500&display=swap',
};
function ensureFontStack(key) {
  const href = FONT_STACK_URLS[key];
  if (!href) return;
  const id = `rx-fonts-${key}`;
  if (document.getElementById(id)) return;
  const link = document.createElement('link');
  link.id = id;
  link.rel = 'stylesheet';
  link.href = href;
  document.head.appendChild(link);
}

function App({ data: propData, initialData, initialMeta, initialDataset = 'beef_us', dashboardSection = 'proteinas' }) {
  const TWEAK_DEFAULTS = { typography: 'modern', density: 'comfortable', theme: 'flux' };
  const routeNavigate = useNavigate();

  // ── Todos os hooks ANTES de qualquer return condicional ──────────────────────
  const [data, setData] = useState(propData || initialData);
  const [meta, setMeta] = useState(initialMeta || null);
  const [tweaks, setTweaks] = useState(TWEAK_DEFAULTS);
  const [editMode, setEditMode] = useState(false);
  // O endereço (?dataset=...&aba=...) diz qual aba está aberta: assim recarregar,
  // compartilhar e voltar/avançar no navegador funcionam.
  const [params] = useSearchParams();
  const dsUrl = params.get('dataset');
  const activeDataset = DATASETS.includes(dsUrl) && setorDe(dsUrl) === dashboardSection ? dsUrl : initialDataset;
  const folha = folhaAtual(activeDataset, params.get('aba'));
  const tab = folha.tab;
  const folhaAberta = useRef(folha);
  const abrirAba = useCallback((dataset, aba) => {
    const nova = folhaAtual(dataset, aba), destino = rotaDe({ dataset, tab: nova.tab });
    if (window.location.pathname + window.location.search === destino) { desistirDaAba(); return Promise.resolve(); }
    const aberta = folhaAberta.current;
    return virarAba(FOLHAS.indexOf(nova) < FOLHAS.indexOf(aberta) ? -1 : 1, () => routeNavigate(destino), () => folhaAberta.current !== aberta);
  }, [routeNavigate]);

  const [colorMode, cycleMode] = useModo();

  // Ao cruzar a largura de celular, redesenha: os gráficos leem o formato em
  // tamanho-grafico.js e mantêm os anos e períodos escolhidos.
  const [, setCelular] = useState(() => window.matchMedia(CONSULTA_CELULAR).matches);
  useEffect(() => {
    const mq = window.matchMedia(CONSULTA_CELULAR);
    const h = () => setCelular(mq.matches);
    mq.addEventListener('change', h);
    return () => mq.removeEventListener('change', h);
  }, []);

  // Aviso de dados offline (rede falhou → exibindo cache local)
  const [offline, setOffline] = useState(() => !!window.__dashboardOffline);

  useEffect(() => {
    const onUpload = (e) => {
      if (e.detail?.data) { setData(e.detail.data); setMeta(e.detail.meta || null); }
      setOffline(!!window.__dashboardOffline);
    };
    window.addEventListener('dashboard-data-updated', onUpload);
    // Sincroniza com o store global caso uma revalidação em background tenha
    // terminado entre o resolve da rota e o mount deste componente
    if (window.__dashboardData && window.__dashboardData !== (propData || initialData)) {
      setData(window.__dashboardData);
      setMeta(window.__dashboardMeta || null);
    }
    return () => window.removeEventListener('dashboard-data-updated', onUpload);
  }, []);

  // Cross-tab navigation from the ticker (clicking ABATES on Preços tab → switch
  // to Abates and let the ticker re-trigger the scroll once the card is mounted).
  useEffect(() => {
    const onGoto = (e) => {
      const t = e.detail?.target || '';
      const abatesCards  = ['card-abates','card-femeas','card-ciclo'];
      const poultryCards    = ['card-frango-mi','card-frango-me','card-feed-grain','card-spread-mi-frango','card-spread-me-frango','card-abates-frango','card-chick-placed','card-ipca-processados'];
      const poultryUSPrecos = ['us-frango-price','us-feed-grain','us-spread','us-poultry-beef','us-national-composite','us-usda-price','us-usda-feed','us-usda-spread'];
      const poultryUSProd   = ['us-broiler-production','us-broiler-annual','us-chicks-placed','us-abates-frango','us-producao','us-plantel-matrizes','us-produtividade-matrizes','us-ovos-incubados','us-hatchability','us-pintos-eclodiram','us-mortality','us-peso-medio'];
      if (poultryCards.includes(t)) {
        const newTab = ['card-abates-frango','card-chick-placed'].includes(t) ? 'abates'
                     : t === 'card-ipca-processados' ? 'ipca'
                     : 'precos';
        abrirAba('poultry_br', newTab);
      } else if (poultryUSPrecos.includes(t)) {
        abrirAba('poultry_us', 'precos');
      } else if (poultryUSProd.includes(t)) {
        abrirAba('poultry_us', 'producao');
      } else {
        abrirAba('beef_br', abatesCards.includes(t) ? 'abates' : 'precos');
      }
    };
    window.addEventListener('rx-goto-card', onGoto);
    return () => window.removeEventListener('rx-goto-card', onGoto);
  }, [abrirAba]);

  useEffect(() => {
    const onMsg = (e) => {
      const m = e.data;
      if (!m || typeof m !== 'object') return;
      if (m.type === '__activate_edit_mode') setEditMode(true);
      else if (m.type === '__deactivate_edit_mode') setEditMode(false);
    };
    window.addEventListener('message', onMsg);
    window.parent.postMessage({ type: '__edit_mode_available' }, '*');
    return () => window.removeEventListener('message', onMsg);
  }, []);

  const updateTweak = (key, val) => {
    setTweaks(prev => {
      const next = { ...prev, [key]: val };
      window.parent.postMessage({ type: '__edit_mode_set_keys', edits: { [key]: val } }, '*');
      return next;
    });
  };

  // Cor dos gráficos (linha do ano mais recente, barras) = cor do setor
  const accent = 'var(--accent)';
  const typeStack = TYPE_STACKS[tweaks.typography];

  useEffect(() => {
    document.documentElement.dataset.density = tweaks.density;
    document.documentElement.dataset.theme = tweaks.theme || 'flux';
    ensureFontStack(tweaks.typography);
    document.documentElement.style.setProperty('--font-sans', typeStack.sans);
    document.documentElement.style.setProperty('--font-mono', typeStack.mono);
  }, [typeStack, tweaks.density, tweaks.theme]);

  // Título e endereço acompanham a aba, para recarregar ou compartilhar o link
  useEffect(() => {
    aplicarSetor(dashboardSection);
    document.title = `${folha.grupo ? `${folha.grupo}, ` : ''}${folha.nome} · Dashboard Setorial`;
    const destino = rotaDe({ dataset: activeDataset, tab });
    // o endereço já pede outra aba (cliques seguidos): ela está a caminho, não desfaz
    const q = new URLSearchParams(window.location.search), pedido = q.get('dataset');
    if (DATASETS.includes(pedido) && setorDe(pedido) === dashboardSection && folhaAtual(pedido, q.get('aba')) !== folha) return;
    if (window.location.pathname + window.location.search !== destino && window.location.pathname === `/${dashboardSection}`) {
      routeNavigate(destino, { replace: true });
    }
  }, [dashboardSection, activeDataset, tab]);

  // Vindo da página inicial ou da busca, a página já abre no gráfico pedido.
  React.useLayoutEffect(() => {
    if (folhaAberta.current !== folha) { subirPagina(); return; }
    const pedido = retirarDestino(dashboardSection);
    const el = pedido && document.querySelector(`[data-card-id="${pedido.cardId}"]`);
    if (el) return segurarNoGrafico(el);
  }, [folha]);
  useSurgirCartoes(`${activeDataset}/${tab}`);
  useDestaque(`${activeDataset}/${tab}`);
  React.useLayoutEffect(() => {
    const antes = folhaAberta.current;
    folhaAberta.current = folha;
    if (antes !== folha) entrarDeLado(FOLHAS.indexOf(folha) < FOLHAS.indexOf(antes) ? -1 : 1);
  }, [folha]);
  useTrechoNovo(`${activeDataset}/${tab}`, data);

  const onUpload = (d, m) => { setData(d); setMeta(m); window.__dashboardData = d; window.__dashboardMeta = m; };

  // Navega para um destino da busca: troca dataset/aba e rola até o gráfico.
  const navigateTo = useCallback((dest) => {
    if (!dest) return;
    const targetSection = setorDe(dest.dataset);
    if (targetSection !== dashboardSection) {
      guardarDestino(dest);
      runRouteTransition(() => routeNavigate(rotaDe(dest)));
      return;
    }
    const virou = abrirAba(dest.dataset, dest.tab);
    let tries = 0;
    const go = () => {
      if (dest.cardId) {
        const el = document.querySelector(`[data-card-id="${dest.cardId}"]`);
        if (el) {
          window.scrollTo({ top: alturaDe(el), behavior: 'smooth' });
          rxHighlightCard(el);
          return;
        }
        if (tries++ < 12) { setTimeout(go, 80); return; }
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    virou.then(() => setTimeout(go, 70));
  }, [dashboardSection, routeNavigate, abrirAba]);

  const casca = {
    setor: dashboardSection, dataset: activeDataset, tab,
    irPara: navigateTo, irInicio: () => {
      const ir = () => routeNavigate('/home');
      if (!fecharNoBloco(dashboardSection, ir)) runRouteTransition(ir);
    },
    modo: colorMode, alternarModo: cycleMode,
    planilha: { onLoad: onUpload, dataset: activeDataset,
      lastUpdate: metaDoDataset(meta, activeDataset)?.updated, currentSource: metaDoDataset(meta, activeDataset)?.source },
  };

  if (!data) {
    return (
      <Casca {...casca}>
        <main className="main ms-vazio">
          <h1>Nenhum dado encontrado</h1>
          <p>Atualize os dados para buscar a versão mais recente.</p>
        </main>
      </Casca>
    );
  }

  return (
    <Casca {...casca}>
      <DataStatusCards/>
      <div className="ms-cabeca">
        <div>
          <p className="ms-trilha">{nomeSetor(dashboardSection)}</p>
          <h1>{folha.grupo || folha.nome}{folha.grupo && <span>{folha.nome}</span>}</h1>
        </div>
      </div>
      <div>
        {offline && (
          <div className="rx-offline-banner" role="status">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M12 9v4M12 17h.01M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z"/>
            </svg>
            Sem conexão com a base de dados — exibindo os últimos dados salvos neste navegador.
          </div>
        )}
        <TickerBar data={data} activeDataset={activeDataset}/>
        {activeDataset === 'beef_us' ? (
          <BeefUSTab data={data} accent={accent}/>
        ) : activeDataset === 'poultry_br' ? (
          <PoultryBRTab data={data} accent={accent} tab={tab}/>
        ) : activeDataset === 'poultry_us' ? (
          <PoultryUSTab data={data} accent={accent} tab={tab}/>
        ) : activeDataset === 'macro' ? (
          <MacroTab data={data} accent={accent}/>
        ) : activeDataset === 'weg' ? (
          <WegTab data={data} accent={accent} tab={tab}/>
        ) : activeDataset === 'rental' ? (
          <RentalTab data={data} accent={accent} tab={tab}/>
        ) : activeDataset === 'transportes' ? (
          <TransportesTab data={data} accent={accent} tab={tab}/>
        ) : activeDataset === 'agro' ? (
          <AgroTab data={data} accent={accent} tab={tab}/>
        ) : activeDataset === 'software' ? (
          <SoftwareTab data={data} accent={accent} tab={tab}/>
        ) : activeDataset === 'embraer' ? (
          <ComingSoon name="Embraer" icon={LOGOS.embraer}/>
        ) : activeDataset === 'marcopolo' ? (
          <ComingSoon name="Marcopolo" icon={LOGOS.marcopolo}/>
        ) : activeDataset === 'tupy' ? (
          <TupyTab data={data} accent={accent} tab={tab}/>
        ) : tab === 'precos' ? (
          <PrecosTab data={data} accent={accent}/>
        ) : (
          <AbatesTab data={data} accent={accent}/>
        )}
      </div>
      {editMode && <TweaksPanel tweaks={tweaks} updateTweak={updateTweak}/>}
    </Casca>
  );
}

// Logos das empresas ainda sem dados
const LOGOS = {
  embraer: <svg width="16" height="16" viewBox="0 0 1550 1550" fill="currentColor" xmlns="http://www.w3.org/2000/svg"><path d="m1239.6 0.6l-929.2 712.5h-186.1l-123.7 123.8h309.8l929.2 712.5h309.8l-619.7-712.5h616.6v-123.8h-616.6l619.7-712.5z"/></svg>,
  marcopolo: <svg width="16" height="16" viewBox="0 0 1495 1492" fill="currentColor" xmlns="http://www.w3.org/2000/svg"><path d="m745.6 1084.8c-187 0-338.1-151-338.1-337.8 0-186.8 151.1-337.8 338.1-337.8 187 0 338.1 151 338.1 337.8 0 186.8-151.1 337.8-338.1 337.8z"/><path d="m128.7 1164c77.9-100.7 256.6-143.7 396.6-71.2 148.8 77.1 214.2 250.3 168.5 391.3-134.2 17.9-426-93.6-565.1-320.1z"/><path d="m700.7 0.8c44.3 132.6-10 307-158.6 388.8-144.8 79.6-320.2 37.1-409.4-69.6 140-192.6 327.3-299.9 568-319.2z"/><path d="m810.2 8.1c200.9-3.7 457.7 149.5 557.3 328.6-63.6 86.6-245.9 151.2-405.2 59.8-137.2-78.7-206.2-254.2-152.1-388.4z"/><path d="m77.9 1069.9c-102-166.4-104.9-472.3-0.2-647.7 145.1 24.9 260.8 172.3 258 328.6-2.5 155.6-121.1 302.3-257.8 319.1z"/><path d="m1362.9 1168.8c-139.8 193.3-325.6 301.7-561.6 323-54.1-131.2 12.2-303.5 144-383.5 157.4-95.5 341.1-36.4 417.6 60.5z"/><path d="m1415.6 1076.4c-154.5-39.2-258.3-177.4-253.9-335.6 4-150.3 114.7-286.2 255.1-313.5 100.9 163.9 107 461.5-1.2 649.1z"/></svg>,
};

// Placeholder para empresas ainda sem dados (Capital Goods). Herda o accent
// da empresa ativa via var(--accent) — logo e textos ficam na cor da aba.
function ComingSoon({ name, icon }) {
  return (
    <main className="main" style={{display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',gap:16,minHeight:'60vh',color:'var(--fg-dim)'}}>
      <div className="coming-soon-logo" style={{color:'var(--accent)'}}>{icon}</div>
      <div style={{fontSize:16,fontWeight:600,color:'var(--fg)',textTransform:'uppercase',letterSpacing:'0.06em'}}>{name}</div>
      <div style={{fontSize:13,textAlign:'center',maxWidth:340}}>Em breve — dados e gráficos desta empresa serão adicionados aqui.</div>
    </main>
  );
}

// Rolagem que deixa o gráfico no alto da tela; o primeiro fica com o título da página
const alturaDe = el => (el === document.querySelector('#conteudo .main .card') ? 0 : topoDoCartao(el) - 80);

// Abre no gráfico e continua nele enquanto os cartões acertam a altura, até a
// pessoa mexer na página.
function segurarNoGrafico(el) {
  const ir = () => window.scrollTo({ top: alturaDe(el), behavior: 'instant' });
  const olho = new ResizeObserver(ir), gestos = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
  const soltar = () => { olho.disconnect(); clearTimeout(prazo); gestos.forEach(g => window.removeEventListener(g, soltar, true)); };
  const prazo = setTimeout(soltar, 1500);
  gestos.forEach(g => window.addEventListener(g, soltar, { capture: true, passive: true }));
  ir();
  if (alturaDe(el)) olho.observe(document.querySelector('#conteudo .main'));
  return soltar;
}

// Realça um card com pulso na cor de destaque (Web Animations API)
function rxHighlightCard(el) {
  if (!el) return;
  const accentRaw = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
  if (el._rxCardAnim) { try { el._rxCardAnim.cancel(); } catch (_) {} }
  el._rxCardAnim = el.animate([
    { boxShadow: `0 0 0 0 color-mix(in oklch, ${accentRaw} 60%, transparent)` },
    { boxShadow: `0 0 0 10px color-mix(in oklch, ${accentRaw} 0%, transparent)`, offset: 0.6 },
    { boxShadow: '0 0 0 0 transparent' },
  ], { duration: 1400, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)', fill: 'none' });
}

// Metadados (data e origem) da planilha de cada dataset
const META_KEYS = { beef_us: 'us', beef_br: 'br', macro: 'selic' };
const metaDoDataset = (meta, ds) =>
  meta?.[META_KEYS[ds] || ds] ?? (ds === 'beef_br' && meta?.updated ? meta : null);

// ---------------- Preços Tab ----------------
function PrecosTab({ data, accent }) {
  return (
    <main className="main">
      <DailySeasonalCard
        data={data} accent={accent}
        dailyKey="carne_mi_daily" usdDailyKey="carne_mi_usd_daily"
        cardId="card-carne-mi"
        title="Preço Carne · Mercado Interno" sub="Bloomberg · BAMTCACA Index"
        unit="R$/kg" usdUnit="US$/kg" decimals={2}
      />

      <PriceCard cardId="card-carne-me" title="Preço Carne · Mercado Externo" sub="SECEX · Preço Carne Exportação"
        accent={accent} data={data} dataset="beef"
        field="beef_me_brl_kg" usdField="beef_me_usd_kg"
        unit="R$/kg" usdUnit="US$/kg" hasUSD decimals={2}/>

      <DailySeasonalCard
        data={data} accent={accent}
        dailyKey="boi_gordo_daily" cardId="card-cattle"
        title="Preço Boi Gordo" sub="Bloomberg · BACAINDX Index"
        unit="R$/@" decimals={2}
      />

      <div className="section-header"><h2>Spreads</h2></div>

      <DailySeasonalCard
        data={data} accent={accent}
        dailyKey="spread_mi_daily" cardId="card-spread-mi"
        title="Spread MI" sub="Cálculo próprio · Preço Carne MI − Preço Boi"
        unit="R$/kg" decimals={2}
      />

      <div className="grid-spreads">
        <PriceCard cardId="card-spread-me" title="Spread ME" sub="Cálculo próprio · Preço Carne ME − Preço Boi"
          accent={accent} data={data} dataset="beef"
          field="spread_me" unit="R$/kg" decimals={2}/>
      </div>
    </main>
  );
}

// ---------------- Abates Tab ----------------
function AbatesTab({ data, accent }) {
  const [abatesSource, setAbatesSource] = useState('sidra');
  const [showEventsCiclo, setShowEventsCiclo] = useState(true);
  const abatesDataset = abatesSource === 'sidra' ? 'abates' : 'beef';
  const abatesField   = abatesSource === 'sidra' ? 'total'  : 'abates_total';
  const abatesSub     = abatesSource === 'sidra' ? 'SIDRA · Cabeças abatidas' : 'SIF · Cabeças abatidas';

  return (
    <main className="main">
      <PriceCard
        key={`abates-${abatesSource}`}
        cardId="card-abates"
        title="Abates Totais" sub={abatesSub}
        accent={accent} data={data}
        dataset={abatesDataset} field={abatesField}
        unit="cab." big fullWidth
        headerExtra={
          <div className="seg" style={{marginBottom: 4}}>
            <button className={`seg-btn ${abatesSource==='sidra'?'is-on':''}`} onClick={() => setAbatesSource('sidra')}>SIDRA</button>
            <button className={`seg-btn ${abatesSource==='sif'?'is-on':''}`} onClick={() => setAbatesSource('sif')}>SIF</button>
          </div>
        }
      />

      <section className="card card-full" data-card-id="card-ciclo">
        <div className="card-head">
          <div>
            <div className="card-eyebrow">SIF · Ciclo pecuário</div>
            <h3 className="card-title">Ciclo do Boi</h3>
            <div className="card-sub">Série mensal + média móvel 12 meses (MM12)</div>
          </div>
          <div className="card-controls" style={{alignSelf:'center'}}>
            <div className="ctrl-btn-group">
              <button className={`ctrl-btn ${showEventsCiclo ? 'is-on' : ''}`} onClick={() => setShowEventsCiclo(v => !v)}>Eventos</button>
            </div>
          </div>
        </div>
        <CicloDoBoi data={data} accent={accent} events={EVENTS || []} showEvents={showEventsCiclo} notas="card-ciclo"/>
      </section>

      <PriceCard
        cardId="card-femeas"
        title="% Fêmeas no Abate" sub="SIF · sazonal mês-a-mês"
        accent={accent} data={data}
        dataset="beef" field="pct_femeas"
        unit="%" decimals={0}/>

    </main>
  );
}

// ---------------- Toggle ----------------
function Toggle({ label, value, onChange, disabled }) {
  return (
    <label className="toggle" style={disabled ? {opacity: 0.3, cursor: 'not-allowed', pointerEvents: 'none'} : {}}>
      <span className={`toggle-box ${value && !disabled ? 'is-on' : ''}`}>
        {value && !disabled && <svg viewBox="0 0 10 10" width="10" height="10"><path d="M2,5 L4,7 L8,3" stroke="currentColor" strokeWidth="1.5" fill="none"/></svg>}
      </span>
      <input type="checkbox" checked={value && !disabled} onChange={e => onChange(e.target.checked)} disabled={disabled} style={{display:'none'}}/>
      <span>{label}</span>
    </label>
  );
}

// ---------------- TweaksPanel ----------------
function TweaksPanel({ tweaks, updateTweak }) {
  // Painel aberto → carrega as fontes alternativas p/ os previews de tipografia
  useEffect(() => { Object.keys(FONT_STACK_URLS).forEach(ensureFontStack); }, []);
  return (
    <aside className="tweaks">
      <div className="tweaks-head">
        <div className="tweaks-title">Tweaks</div>
        <div className="tweaks-sub">Ajustes em tempo real</div>
      </div>
      <div className="tweak-block">
        <div className="tweak-label">Tema</div>
        {ThemePicker && <ThemePicker value={tweaks.theme || 'refined'} onChange={(v) => updateTweak('theme', v)}/>}
      </div>
      <div className="tweak-block">
        <div className="tweak-label">Tipografia</div>
        <div className="type-list">
          {Object.entries(TYPE_STACKS).map(([k, t]) => (
            <button key={k} className={`type-btn ${tweaks.typography===k?'is-on':''}`}
              onClick={() => updateTweak('typography', k)} style={{fontFamily: t.sans}}>
              <span>{t.name}</span>
              <span className="type-sample" style={{fontFamily: t.mono}}>R$ 285,42</span>
            </button>
          ))}
        </div>
      </div>
      <div className="tweak-block">
        <div className="tweak-label">Densidade</div>
        <div className="seg-inline">
          {[['compact','Compacta'],['comfortable','Confortável']].map(([v, l]) => (
            <button key={v} className={`seg-btn ${tweaks.density===v?'is-on':''}`} onClick={() => updateTweak('density', v)}>{l}</button>
          ))}
        </div>
      </div>
    </aside>
  );
}

// ---------------- TickerBar ----------------
// Maps each ticker symbol → the data-card-id of the chart card it represents.
// The card itself sets that data-card-id (see PriceCard / AbatesTab below).
function TickerBar({ data, activeDataset }) {
  const trackRef = useRef(null);
  const hoveredRef = useRef(false);
  const posRef = useRef(0);
  const velRef = useRef(0.8);
  const requestRef = useRef();

  const items = useMemo(() => {
    if (activeDataset === 'macro' || activeDataset === 'rental' || activeDataset === 'transportes' || activeDataset === 'agro' || activeDataset === 'software' || activeDataset === 'embraer' || activeDataset === 'marcopolo' || activeDataset === 'tupy') return [];
    const ds = activeDataset === 'beef_us'    ? 'beef_us'
             : activeDataset === 'poultry_br'  ? 'frango'
             : activeDataset === 'poultry_us'  ? 'frango_us_daily'
             : activeDataset === 'weg'         ? 'weg_peers'
             : 'beef';
    if (!data[ds] || !data[ds].length) return [];
    // [sym, field, unit, cardTarget, dsOverride?]
    const fields = activeDataset === 'weg'
      ? [
          ['WEG',           'weg',          'US$',    'card-weg-peers'],
          ['WEG·P/E',       'weg_pe',       'x',      'card-weg-peers-pe'],
          ['TRANSFORM.',    'value',        'índice', 'card-weg-transformadores', 'weg_transformadores'],
          ['ABB',           'abb',          'US$',    'card-weg-peers'],
          ['EATON',         'eaton',        'US$',    'card-weg-peers'],
          ['SIEMENS',       'siemens',      'US$',    'card-weg-peers'],
          ['SCHNEIDER',     'schneider',    'US$',    'card-weg-peers'],
        ]
      : activeDataset === 'beef_us'
      ? [
          ['EDGEBEEF',    'edgebeef_value',       'US$/cwt',   'us-edgebeef'],
          ['%FÊMEAS',     'pct_femeas',           '%',       'us-ciclo'],
          ['USD/BRL',     'usdbrl',               'R$',      null],
          ['ABATES',      'abates_total',         'cab',     'us-production'],
          ['BOI',         'preco_boi',            'US¢/lb',    'us-ciclo'],
          ['BEZERRO',     'preco_bezerro',        'US¢/lb',    'us-ciclo'],
        ]
      : activeDataset === 'poultry_us'
      ? [
          ['BBG·PROXY',    'proxy',                 'US$/kg',  'us-frango-price'],
          ['BBG·FEED',     'feed_grain',            'US$/kg',  'us-feed-grain'],
          ['BBG·SPREAD',   'spread',                'US$/kg',  'us-spread'],
          ['BBG·PTY/BEEF', 'poultry_beef_ratio',    'x',       'us-poultry-beef'],
          ['CHICKS·PL',    'chicks_placed',         'mil cab.',     'us-chicks-placed'],
          ['SLAUGHTER',    'abates_frango',         'mil cab.',     'us-abates-frango'],
          ['PRODUÇÃO',     'producao',              'mil t',   'us-producao'],
        ]
      : activeDataset === 'poultry_br'
      ? [
          ['FRANGO·MI',   'frango_mi_brl_kg',     'R$/kg',   'card-frango-mi'],
          ['FRANGO·ME',   'frango_me_brl_kg',     'R$/kg',   'card-frango-me'],
          ['FEED·GRAIN',  'feed_grain_brl_kg',    'R$/kg',   'card-feed-grain'],
          ['SPREAD·MI',   'spread_mi',            'R$/kg',   'card-spread-mi-frango'],
          ['SPREAD·ME',   'spread_me',            'R$/kg',   'card-spread-me-frango'],
          ['ABATES·SIF',  'abates_sif',           'cab',     'card-abates-frango'],
          ['CHICK·PL',    'chick_placed',         'cab',     'card-chick-placed'],
          ['PROCESSADOS', 'ipca_base100',         'Base 100','card-ipca-processados', 'processados'],
        ]
      : [
          ['BOI',         'cattle_brl_kg',        'R$/kg',   'card-cattle'],
          ['CARNE·MI',    'beef_carcass_brl_kg',  'R$/kg',   'card-carne-mi'],
          ['CARNE·ME',    'beef_me_brl_kg',       'R$/kg',   'card-carne-me'],
          ['SPREAD·MI',   'spread_mi',            'R$/kg',   'card-spread-mi'],
          ['SPREAD·ME',   'spread_me',            'R$/kg',   'card-spread-me'],
          ['USD/BRL',     'usdbrl',               'R$',      null],
          ['ABATES',      'abates_total',         'cab',     'card-abates'],
          ['%FÊMEAS',     'pct_femeas',           '%',       'card-femeas'],
        ];
    return fields.map(([sym, f, u, target, dsOverride]) => {
      const rows = data[dsOverride || ds] || [];
      let last = null;
      for (let i = rows.length - 1; i >= 0; i--) {
        if (rows[i][f] != null) { last = rows[i]; break; }
      }
      if (!last) return null;
      const v = last[f];
      let prev = null;
      for (let i = rows.length - 1; i >= 0; i--) {
        if (rows[i][f] != null && rows[i].year === last.year - 1 && rows[i].month === last.month) {
          prev = rows[i]; break;
        }
      }
      const p = prev?.[f];
      const delta = (p == null || p === 0) ? null : (v - p) / Math.abs(p);
      return { sym, value: v, unit: u, delta, field: f, target };
    }).filter(Boolean);
  }, [data, activeDataset]);

  const COPIES = 4; // cópias suficientes para sempre ter buffer à direita
  const oneWidthRef = useRef(0); // largura de uma cópia, medida após mount

  // Reset posição e largura sempre que o dataset mudar — evita o "tilt"
  // causado por oneWidthRef desatualizado ao trocar de aba
  useEffect(() => {
    posRef.current = 0;
    oneWidthRef.current = 0;
  }, [activeDataset]);

  const animate = useCallback(() => {
    if (!trackRef.current) {
      requestRef.current = requestAnimationFrame(animate);
      return;
    }

    const targetVel = hoveredRef.current ? 0 : 0.8;
    velRef.current += (targetVel - velRef.current) * 0.04;
    if (hoveredRef.current && velRef.current < 0.001) velRef.current = 0;

    posRef.current -= velRef.current;

    // Mede a largura de uma cópia na primeira vez (ou após reset de dataset)
    if (oneWidthRef.current === 0 && trackRef.current.scrollWidth > 0) {
      oneWidthRef.current = trackRef.current.scrollWidth / COPIES;
    }
    // while em vez de if: corrige qualquer drift acumulado no mesmo frame
    while (oneWidthRef.current > 0 && posRef.current <= -oneWidthRef.current) {
      posRef.current += oneWidthRef.current;
    }

    trackRef.current.style.transform = `translateX(${posRef.current.toFixed(2)}px)`;
    requestRef.current = requestAnimationFrame(animate);
  }, []);

  useEffect(() => {
    // Usuário pediu menos movimento → ticker fica parado (conteúdo continua visível)
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // Fora da tela a faixa para, para não gastar processador enquanto se leem os gráficos
    const parar = () => { cancelAnimationFrame(requestRef.current); requestRef.current = null; };
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) parar();
      else if (!requestRef.current) requestRef.current = requestAnimationFrame(animate);
    });
    if (trackRef.current) io.observe(trackRef.current.parentElement);
    return () => { io.disconnect(); parar(); };
  }, [animate, items.length > 0]);

  const onMouseEnter = () => { hoveredRef.current = true; };
  const onMouseLeave = () => { hoveredRef.current = false; };

  const onItemClick = (target) => {
    if (!target) return;
    const el = document.querySelector(`[data-card-id="${target}"]`);
    if (el) {
      const top = topoDoCartao(el) - 80;
      window.scrollTo({ top, behavior: 'smooth' });
      // Web Animations API — sem manipular classes CSS, sem interferir com rx-fade-up
      const accentRaw = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
      if (el._rxCardAnim) { try { el._rxCardAnim.cancel(); } catch (_) {} }
      el._rxCardAnim = el.animate([
        { boxShadow: `0 0 0 0 color-mix(in oklch, ${accentRaw} 60%, transparent)` },
        { boxShadow: `0 0 0 10px color-mix(in oklch, ${accentRaw} 0%, transparent)`, offset: 0.6 },
        { boxShadow: '0 0 0 0 transparent' },
      ], { duration: 1400, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)', fill: 'none' });
    } else {
      window.dispatchEvent(new CustomEvent('rx-goto-card', { detail: { target } }));
      setTimeout(() => {
        const el2 = document.getElementById(target);
        if (el2) el2.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 300);
    }
  };

  if (!items.length) return null;
  const tape = Array.from({ length: COPIES }, () => items).flat();
  return (
    <div className="rx-ticker" onMouseEnter={onMouseEnter} onMouseLeave={onMouseLeave}>
      <div className="rx-ticker-track" ref={trackRef} style={{animation: 'none'}}>
        {tape.map((it, i) => {
          const fmt = (it.unit === 'cab' || it.unit === 'mil cab.' || it.unit === 'mil t')
                      ? Math.round(it.value).toLocaleString('pt-BR') :
                      it.unit === '%' ? it.value.toFixed(1).replace('.', ',') :
                      it.value.toFixed(2).replace('.', ',');
          const dir = it.delta == null ? '' : it.delta >= 0 ? 'is-up' : 'is-down';
          const arrow = it.delta == null ? '' : it.delta >= 0 ? '▲' : '▼';
          const pct = it.delta == null ? '' : ((it.delta >= 0 ? '+' : '') + (it.delta * 100).toFixed(2).replace('.', ',') + '%');
          return (
            <span className="rx-ticker-item" key={i}
                  onClick={() => onItemClick(it.target)}
                  title={it.target ? 'Ir para o gráfico' : ''}>
              <span className="rx-ticker-symbol">{it.sym}</span>
              <span className="rx-ticker-value">{fmt}</span>
              <span style={{color:'var(--fg-mute)', fontSize:10}}>{it.unit}</span>
              {it.delta != null && (
                <span className={`rx-ticker-delta ${dir}`}>{arrow} {pct}</span>
              )}
            </span>
          );
        })}
      </div>
    </div>
  );
}

export { App, PrecosTab, AbatesTab };
export default App;
