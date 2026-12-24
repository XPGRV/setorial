// GET /api/resumo-home?dataset=agro — só o que a página inicial mostra.
// Lê o mesmo data-<dataset>.json publicado; não grava nada.
import { DATASET_OBJECTS, signObject } from './dashboard-data.js';
import { DATASETS_RESUMO, montarResumo } from '../src/resumo-home.js';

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
  if (!DATASETS_RESUMO.includes(dataset)) {
    return sendJson(res, 400, { error: 'Dataset sem resumo.' });
  }
  if (!process.env.SUPABASE_SERVICE_ROLE) {
    return sendJson(res, 500, { error: 'SUPABASE_SERVICE_ROLE nao configurada.' });
  }
  try {
    const url = await signObject(DATASET_OBJECTS[dataset]);
    if (!url) throw new Error('Falha ao assinar dados do Supabase.');
    const response = await fetch(url, { cache: 'no-store' });
    if (!response.ok) throw new Error(`HTTP ${response.status} ao ler ${dataset}`);
    const { data } = await response.json();
    // Um minuto de cache na borda: alivia aberturas seguidas sem atrasar a publicacao.
    return sendJson(res, 200, { dataset, series: montarResumo(dataset, data) },
      'public, max-age=0, s-maxage=60');
  } catch (error) {
    console.error(error);
    return sendJson(res, 502, { error: 'Falha ao montar o resumo.' });
  }
}
