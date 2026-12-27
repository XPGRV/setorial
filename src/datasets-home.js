// Planilhas que a página inicial consulta: as dos blocos e as das novidades
import { DATASETS_RESUMO } from './resumo-home.js'
import { DATASETS_RECENTES } from './recentes.js'

export const DATASETS_HOME = [...new Set([...DATASETS_RESUMO, ...DATASETS_RECENTES])]
