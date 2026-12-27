import React from 'react'

// "Meus gráficos": os marcados com a estrela, na ordem em que foram marcados.
// Ficam só neste navegador. Cada um: { id: cartão, ds: planilha, tab: aba }
const CHAVE = 'ms-painel'
const ler = () => { try { const v = JSON.parse(localStorage.getItem(CHAVE) || '[]'); return Array.isArray(v) ? v.filter(f => f?.id && f.ds) : [] } catch { return [] } }

let lista = ler()
const ouvintes = new Set()
const mudar = nova => { lista = nova; try { localStorage.setItem(CHAVE, JSON.stringify(nova)) } catch {}; ouvintes.forEach(f => f()) }
window.addEventListener('storage', e => { if (e.key === CHAVE) { lista = ler(); ouvintes.forEach(f => f()) } }) // outra janela do site

const igual = (a, b) => a.id === b.id && a.ds === b.ds
export const favorito = f => lista.some(x => igual(x, f))
export const alternarFavorito = f => mudar(favorito(f) ? lista.filter(x => !igual(x, f)) : [...lista, { id: f.id, ds: f.ds, tab: f.tab || null }])
export const useFavoritos = () => React.useSyncExternalStore(f => { ouvintes.add(f); return () => ouvintes.delete(f) }, () => lista)
