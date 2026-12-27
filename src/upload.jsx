import React from 'react'

function formatRelative(iso) {
  try {
    const d = new Date(iso);
    const diff = (Date.now() - d.getTime()) / 1000;
    if (diff < 60) return 'agora';
    if (diff < 3600) return Math.floor(diff/60) + ' min atrás';
    if (diff < 86400) return Math.floor(diff/3600) + ' h atrás';
    const days = Math.floor(diff/86400);
    if (days < 30) return days + ' d atrás';
    return d.toLocaleDateString('pt-BR');
  } catch { return ''; }
}

async function refreshDashboard(onLoad, dataset) {
  const res = await fetch(`/api/update-dashboard?dataset=${encodeURIComponent(dataset || 'beef_br')}`, {
    method: 'POST',
    cache: 'no-store',
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json?.ok) {
    throw new Error(json?.error || `Falha ao atualizar (${res.status})`);
  }
  const metaKeys = {
    beef_us: 'us', beef_br: 'br', poultry_us: 'poultry_us',
    poultry_br: 'poultry_br', macro: 'selic', weg: 'weg',
    rental: 'rental', transportes: 'transportes', agro: 'agro', software: 'software',
    tupy: 'tupy',
  };
  const metaKey = metaKeys[dataset] || 'br';
  const expectedUpdate = json.meta?.[metaKey]?.updated;
  let result = null;

  // O Storage pode levar um instante para servir a nova versao do arquivo.
  // Confirma o timestamp antes de redesenhar os graficos.
  for (let attempt = 0; attempt < 6; attempt++) {
    result = await window.refreshDashboardData(dataset);
    if (!expectedUpdate || result.meta?.[metaKey]?.updated === expectedUpdate) break;
    await new Promise(resolve => setTimeout(resolve, 500 * (attempt + 1)));
  }
  const { data, meta } = result;
  if (expectedUpdate && meta?.[metaKey]?.updated !== expectedUpdate) {
    throw new Error('A nova versao ainda nao esta disponivel.');
  }
  if (onLoad) onLoad(data, meta);
  return { data, meta };
}

const RefreshIcon = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <path d="M20 11a8 8 0 0 0-14.6-4.5M4 5v5h5M4 13a8 8 0 0 0 14.6 4.5M20 19v-5h-5"
      stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
);

// Tempo relativo "vivo": re-renderiza a cada 30s para o rótulo acompanhar o
// relógio ("agora" → "1 min atrás" → ...), só enquanto o widget está montado.
function useRelativeTime(iso) {
  const [, tick] = React.useReducer(n => n + 1, 0);
  React.useEffect(() => {
    if (!iso) return;
    const id = setInterval(tick, 30000);
    return () => clearInterval(id);
  }, [iso]);
  return iso ? formatRelative(iso) : '';
}

// Sub-abas que ainda não têm planilha (tela "Em breve"): não há o que atualizar.
const NO_SPREADSHEET = new Set(['embraer', 'marcopolo']);

// O andamento mora fora do painel: fechar o painel não perde a mensagem.
export function useAtualizar(planilha) {
  const { onLoad, dataset, lastUpdate } = planilha || {};
  const noSheet = NO_SPREADSHEET.has(dataset);
  const [status, setStatus] = React.useState(null);
  const relativeTime = useRelativeTime(lastUpdate);

  const handleRefresh = async () => {
    setStatus({ kind: 'loading', msg: 'Buscando planilha...' });
    try {
      await refreshDashboard(onLoad, dataset);
      window.dispatchEvent(new CustomEvent('dashboard-refresh-success'));
      setStatus({ kind: 'ok', msg: 'Planilha atualizada' });
      setTimeout(() => setStatus(null), 3500);
    } catch (e) {
      // Mostra o motivo real. O texto generico de antes escondia coisas como
      // "series criticas vazias; upload anterior preservado" -- que nao e
      // falha de busca, e sim a validacao recusando dado incompleto -- e
      // mandava procurar o problema no lugar errado.
      setStatus({ kind: 'err', msg: e?.message || 'Erro ao buscar planilha' });
      setTimeout(() => setStatus(null), 12000);
    }
  };

  return { status, relativeTime, noSheet, handleRefresh };
}

export const PlanilhaDaAba = ({ planilha, atualizar }) => {
  const { status, relativeTime, noSheet, handleRefresh } = atualizar;
  return (
    <div className="ms-planilha">
      <div className="ms-planilha-texto">
        <strong>{noSheet ? 'Esta aba ainda não tem planilha' : planilha.currentSource || 'Planilha desta aba'}</strong>
        <span role="status" className={status ? `upload-status is-${status.kind}` : undefined}>
          {status ? status.msg : noSheet ? 'Nada para atualizar' : relativeTime ? `Atualizada ${relativeTime.replace(/(.+) atrás$/, 'há $1')}` : 'Buscar a versão do Drive'}
        </span>
      </div>
      <button type="button" className="upload-btn" onClick={handleRefresh} disabled={noSheet || status?.kind === 'loading'}>
        <RefreshIcon/><span>Atualizar planilha</span>
      </button>
    </div>
  );
};

const ALL_DATASETS = [
  { key: 'beef_us',    label: 'BeefUS'   },
  { key: 'beef_br',   label: 'BeefBR'   },
  { key: 'poultry_us', label: 'FrangoUS' },
  { key: 'poultry_br', label: 'FrangoBR' },
  { key: 'macro',     label: 'Macro'    },
  { key: 'weg',       label: 'WEG'      },
  { key: 'rental',    label: 'Rental'   },
  { key: 'transportes', label: 'Transportes' },
  { key: 'agro',      label: 'Agro'     },
  { key: 'software',  label: 'Software' },
  { key: 'tupy',      label: 'Tupy'     },
];

// O andamento fica fora do componente: trocar de página no meio não perde a
// mensagem nem deixa começar outra atualização por cima.
let andamentoGeral = null;
const ouvintes = new Set();
const setStatus = s => { andamentoGeral = s; ouvintes.forEach(f => f()); };
const ouvir = f => { ouvintes.add(f); return () => ouvintes.delete(f); };

// "Atualizar tudo", sempre no pé do menu. Cada planilha que chega já avisa a página
// aberta (evento dashboard-data-updated); no fim, dashboard-refresh-success.
const SidebarRefresh = () => {
  const status = React.useSyncExternalStore(ouvir, () => andamentoGeral);

  const handleRefresh = async () => {
    if (andamentoGeral?.kind === 'loading') return;
    let chegou = false, failed = [];
    for (let i = 0; i < ALL_DATASETS.length; i++) {
      const { key, label } = ALL_DATASETS[i];
      setStatus({ kind: 'loading', msg: `${label} (${i + 1}/${ALL_DATASETS.length})…` });
      try {
        await refreshDashboard(null, key);
        chegou = true;
      } catch (e) {
        failed.push({ label, reason: e?.message || 'falhou' });
      }
    }
    if (chegou) window.dispatchEvent(new CustomEvent('dashboard-refresh-success'));
    if (failed.length) {
      // Com uma so' falhando, cabe o motivo na linha; com varias, os nomes.
      // O title leva a lista completa com os motivos nos dois casos.
      const msg = failed.length === 1
        ? `${failed[0].label}: ${failed[0].reason}`
        : `Erro: ${failed.map(f => f.label).join(', ')}`;
      setStatus({
        kind: 'err',
        msg,
        detail: failed.map(f => `${f.label}: ${f.reason}`).join('\n'),
      });
      setTimeout(() => setStatus(null), 12000);
    } else {
      setStatus({ kind: 'ok', msg: 'Todas as planilhas atualizadas' });
      setTimeout(() => setStatus(null), 3500);
    }
  };

  return (
    <div className="sidebar-upload-zone">
      <button type="button" className="sidebar-upload-btn" onClick={handleRefresh} disabled={status?.kind === 'loading'} data-andamento={status?.kind}
        aria-label="Atualizar tudo" title={status?.detail || status?.msg || 'Atualizar todas as planilhas'}>
        <RefreshIcon size={15}/>
        <span>Atualizar tudo</span>
      </button>
      {status && (
        <div className="sidebar-upload-hint" role="status">
          <span className={`upload-status is-${status.kind}`} title={status.detail || status.msg}>{status.msg}</span>
        </div>
      )}
    </div>
  );
};

export { SidebarRefresh };
