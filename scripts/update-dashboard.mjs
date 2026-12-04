// Atualização diária da dashboard SEM navegador.
// Lê as planilhas .xlsm, usa o MESMO parser do front (src/parse-workbook.js) e
// sobe um data-<dataset>.json por planilha direto pro Supabase Storage.
// (O front lê esses arquivos separados; o data.json combinado antigo fica
// apenas como fallback de leitura para datasets nunca atualizados.)
//
// Pré-requisitos:
//   - Node 18+ (fetch global)
//   - npm install   (instala o SheetJS — ver package.json)
//
// Variáveis de ambiente (NÃO commitar a service_role):
//   SUPABASE_SERVICE_ROLE  (obrigatória)  — chave service_role do Supabase
//   SUPABASE_URL           (opcional)     — default abaixo
//   SETORIAL_DIR           (opcional)     — pasta das planilhas; default abaixo
//
// Uso:
//   SUPABASE_SERVICE_ROLE=xxxxx node scripts/update-dashboard.mjs
//   (ou definir a env var no agendador/sistema e rodar `npm run update`)

import fs from 'node:fs';
import path from 'node:path';
import * as XLSX from 'xlsx';
import { parseWorkbookData } from '../src/parse-workbook.js';
import { validateDashboardPayload } from '../src/dashboard-validation.js';
import { summarizeLastDates } from '../src/data-status.js';

const PASTA    = process.env.SETORIAL_DIR || 'G:\\Meu Drive\\Arquivos\\Setorial - Proteínas';
const DB_DIR   = process.env.DATABASE_DIR || 'G:\\.shortcut-targets-by-id\\11q1ngdqbySnDMCQSP4fiwPztT6ju2F4Z\\Arquivos\\Setorial - Database';
// Cada item: { dir, nome }. As planilhas de proteína vêm da pasta Proteínas;
// as de "base de dados" (ex: WEG) vêm da pasta Database.
const ARQUIVOS = [
  { dir: PASTA,  nome: 'FrangoUS.xlsm' },
  { dir: PASTA,  nome: 'BeefBR.xlsm' },
  { dir: PASTA,  nome: 'BeefUS.xlsm' },
  { dir: PASTA,  nome: 'FrangoBR.xlsm' },
  { dir: PASTA,  nome: 'Planilha - Selic.xlsm' },
  { dir: DB_DIR, nome: 'WEG - Setorial.xlsm' },
  { dir: DB_DIR, nome: 'CarRental.xlsm' },
  { dir: DB_DIR, nome: 'Transportes.xlsm' },
  { dir: DB_DIR, nome: 'Agro.xlsm' },
  { dir: DB_DIR, nome: 'TOTVS - Setorial.xlsm' },
  { dir: DB_DIR, nome: 'Caminhões.xlsm' },
];
const SB_URL   = process.env.SUPABASE_URL || 'https://wmxjdveucxbousoquwmc.supabase.co';
const SB_KEY   = process.env.SUPABASE_SERVICE_ROLE;

// Mesma detecção por nome de arquivo usada no front (upload.jsx)
function flagsFor(nome) {
  const lc = nome.toLowerCase();
  const forceUS        = lc.includes('beefus');
  const forcePoultryBR = lc.includes('frango') && !lc.includes('us');
  const forcePoultryUS = lc.includes('frangous') || (lc.includes('frango') && lc.includes('us'));
  const forcePoultry   = forcePoultryBR || forcePoultryUS;
  const forceSelic     = lc.includes('selic');
  const forceWeg       = lc.includes('weg');
  const forceRental    = lc.includes('carrental');
  const forceTransportes = lc.includes('transportes');
  const forceAgro      = lc.includes('agro');
  const forceSoftware  = lc.includes('totvs');
  const forceTupy      = lc.normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes('caminhoes');
  const metaKey = forceTupy ? 'tupy' : forceSoftware ? 'software' : forceAgro ? 'agro' : forceTransportes ? 'transportes' : forceRental ? 'rental' : forceWeg ? 'weg' : forceSelic ? 'selic' : forceUS ? 'us' : forcePoultryUS ? 'poultry_us' : forcePoultryBR ? 'poultry_br' : 'br';
  // Nome do dataset = nome do arquivo no Storage (data-<dataset>.json)
  const dataset = { tupy: 'tupy', software: 'software', agro: 'agro', transportes: 'transportes', rental: 'rental', weg: 'weg', selic: 'macro', us: 'beef_us', poultry_us: 'poultry_us', poultry_br: 'poultry_br', br: 'beef_br' }[metaKey];
  return {
    opts: {
      parseBR: !forceUS && !forcePoultry && !forceSelic && !forceWeg && !forceRental && !forceTransportes && !forceAgro && !forceSoftware && !forceTupy,
      parseUS: forceUS,
      parsePoultryUS: forcePoultryUS,
      parseSelic: forceSelic,
      parseRental: forceRental,
      parseTransportes: forceTransportes,
      parseAgro: forceAgro,
      parseSoftware: forceSoftware,
      parseTupy: forceTupy,
    },
    metaKey,
    dataset,
  };
}

async function uploadObject(objectName, payload) {
  const body = JSON.stringify(payload);
  const res = await fetch(`${SB_URL}/storage/v1/object/dashboard/${objectName}`, {
    method: 'POST',
    headers: {
      // O apikey nao e redundante: a chave nova do Supabase (sb_secret_...)
      // nao e um JWT, e sem este cabecalho o Storage tenta decodificar o
      // Bearer como JWT e responde "Invalid Compact JWS".
      Authorization: `Bearer ${SB_KEY}`,
      apikey: SB_KEY,
      'Content-Type': 'application/json',
      'x-upsert': 'true',
    },
    body,
  });
  if (!res.ok) throw new Error(`upload HTTP ${res.status} ${await res.text()}`);
  return body.length;
}

async function main() {
  if (!SB_KEY) {
    console.error('ERRO: defina a variável de ambiente SUPABASE_SERVICE_ROLE.');
    process.exit(1);
  }

  let okCount = 0;

  for (const { dir, nome } of ARQUIVOS) {
    const caminho = path.join(dir, nome);
    if (!fs.existsSync(caminho)) {
      console.warn(`! não encontrado, mantendo dados anteriores: ${caminho}`);
      continue;
    }
    try {
      const buf = fs.readFileSync(caminho);
      const wb = XLSX.read(buf, { type: 'buffer', cellDates: true, cellStyles: true });
      const { opts, metaKey, dataset } = flagsFor(nome);
      const parsed = parseWorkbookData(wb, XLSX, opts);
      const validation = validateDashboardPayload(dataset, parsed);
      if (!validation.ok) throw new Error(validation.message);
      const meta = { [metaKey]: { source: nome, updated: new Date().toISOString() } };
      const bytes = await uploadObject(`data-${dataset}.json`, { data: parsed, meta });
      // Resumo de datas usado pelo /api/status (ver src/data-status.js).
      await uploadObject(`status-${dataset}.json`, {
        dataset, publishedAt: meta[metaKey].updated, lastDates: summarizeLastDates(parsed),
      }).catch(e => console.warn(`! status-${dataset}.json não gravado: ${e.message}`));
      okCount++;
      console.log(`✓ ${nome} → data-${dataset}.json (${(bytes / 1024).toFixed(0)} KB · ${Object.keys(parsed).join(', ')})`);
    } catch (e) {
      console.error(`✗ ${nome} — ERRO: ${e.message} (mantendo dados anteriores)`);
    }
  }

  if (okCount === 0) {
    console.error('Nenhuma planilha processada com sucesso.');
    process.exit(1);
  }
  console.log(`\n☁ ${okCount}/${ARQUIVOS.length} planilhas atualizadas no Supabase.`);
}

main().catch(e => { console.error(e); process.exit(1); });
