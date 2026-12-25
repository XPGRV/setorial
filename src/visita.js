// O que já foi visto neste navegador. Nada sai daqui: só o armazenamento local.
//   ms-visita   datas dos últimos dados na visita anterior, para a página inicial
//   ms-vistos   data do último ponto visto em cada cartão, para o trecho novo
const PAUSA = 4 * 3600e3 // horas sem abrir a página inicial para contar outra visita

const ler = k => { try { return JSON.parse(localStorage.getItem(k) || 'null') } catch { return null } }
const gravar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch {} }

// Só no computador de quem desenvolve: ?visita=teste finge que os dois últimos
// dados de cada série são novos, sem gravar nada
export const TESTE = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && new URLSearchParams(location.search).get('visita') === 'teste'

let visita = null
export function abrirVisita() {
  if (visita) return visita
  const r = ler('ms-visita'), agora = Date.now()
  visita = !r?.datas ? { em: agora, datas: {}, base: null, baseEm: null }
    : agora - r.em > PAUSA ? { em: agora, datas: { ...r.datas }, base: r.datas, baseEm: r.em } : { ...r, em: agora }
  if (TESTE) return (visita = { ...visita, base: {}, baseEm: agora - 7 * 864e5 })
  gravar('ms-visita', visita)
  return visita
}
export function anotarDatas(itens) {
  const v = abrirVisita()
  if (TESTE) return
  for (const i of itens) v.datas[i.id] = i.data
  gravar('ms-visita', v)
}
// Série que não estava na visita anterior não conta como novidade
export const ehNovo = (item, base) => TESTE || (!!base?.[item.id] && item.data > base[item.id])

export const vistoEm = card => (ler('ms-vistos') || {})[card] || null
export function anotarVisto(card, data) {
  if (TESTE) return
  const v = ler('ms-vistos') || {}
  if (v[card] === data) return
  v[card] = data
  gravar('ms-vistos', v)
}
