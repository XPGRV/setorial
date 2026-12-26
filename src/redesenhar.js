import { calmo } from './grafico.jsx'

// Mouse sobre um logo da legenda: ele se redesenha e a linha dele no gráfico também.
// Espera um instante parado, para não disparar em quem só está passando por cima.
export function ligarRedesenho() {
  let item = null, espera = 0, animas = []
  const parar = () => { clearTimeout(espera); animas.forEach(a => a.cancel()); animas = [] }
  const desenhar = alvo => {
    const logo = alvo.querySelector('.ms-logo'), cor = alvo.style.getPropertyValue('--serie').trim()
    if (logo) { logo.setAttribute('data-zera', ''); logo.getBoundingClientRect(); logo.removeAttribute('data-zera') }
    for (const p of alvo.closest('.card').querySelectorAll('svg[data-graf] path[fill=none]')) {
      if (p.getAttribute('stroke') !== cor) continue
      const n = p.getTotalLength()
      if (n) animas.push(p.animate([{ strokeDasharray: `${n} ${n}`, strokeDashoffset: n }, { strokeDasharray: `${n} ${n}`, strokeDashoffset: 0 }], { duration: 900, easing: 'cubic-bezier(.45, 0, .2, 1)' }))
    }
  }
  const passar = e => {
    const novo = e.pointerType === 'mouse' ? e.target.closest?.('.is-marcas .legend-year') : null
    if (novo === item) return
    parar()
    item = novo
    if (item && !calmo() && +getComputedStyle(item).opacity > .5) espera = setTimeout(() => item?.isConnected && desenhar(item), 130)
  }
  document.addEventListener('pointerover', passar)
  document.addEventListener('click', parar)
  return () => { parar(); document.removeEventListener('pointerover', passar); document.removeEventListener('click', parar) }
}
