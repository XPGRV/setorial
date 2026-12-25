// GET /api/resumo-home?dataset=agro — só o que a página inicial mostra.
// Lê o mesmo data-<dataset>.json publicado; não grava nada.
import { DATASET_OBJECTS, signObject } from './dashboard-data.js';
import { montarResumo } from '../src/resumo-home.js';
import { DATASETS_HOME } from '../src/datasets-home.js';
import { montarRecentes } from '../src/recentes.js';

function sendJson(res, status, body, cache = 'no-store, max-age=0') {
  res.status(status);
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', cache);
  res.end(JSON.stringify(body));
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return sendJson(res, 405, { error: 'Metodo nao permitido.' });
  }
  const dataset = String(req.query.dataset || '').trim();
  // Só o parâmetro previsto: outros serviriam para furar o cache.
  if (!DATASETS_HOME.includes(dataset) || Object.keys(req.query).length > 1) {
    return sendJson(res, 400, { error: 'Dataset sem resumo.' });
  }
  if (!process.env.SUPABASE_SERVICE_ROLE) {
    return sendJson(res, 500, { error: 'SUPABASE_SERVICE_ROLE nao configurada.' });
  }
  try {
    const url = await signObject(DATASET_OBJECTS[dataset]);
    if (!url) throw new Error('Falha ao assinar dados do Supabase.');
    const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(20000) });
    if (!response.ok) throw new Error(`HTTP ${response.status} ao ler ${dataset}`);
    const { data } = await response.json();
    // Cinco minutos de cache na borda: as bases mudam poucas vezes por dia.
    return sendJson(res, 200, { dataset, series: montarResumo(dataset, data), recentes: montarRecentes(dataset, data) },
      'public, max-age=0, s-maxage=300');
  } catch (error) {
    console.error(error);
    return sendJson(res, 502, { error: 'Falha ao montar o resumo.' });
  }
}
