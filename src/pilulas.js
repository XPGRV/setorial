// Grupo de opções (período, estilo, moeda): ao escolher outra, o fundo da opção
// marcada escorrega até ela. Só existe durante o movimento; parado, o fundo é o
// do próprio botão.
const GRUPO = '.seg, .year-seg, .currency-toggle, .seg-inline'
const calmo = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const marcado = g => { const m = g.querySelectorAll('.is-on'); return m.length === 1 && m[0].offsetWidth ? m[0] : null }
const lugar = (b, g) => { const a = b.getBoundingClientRect(), c = g.getBoundingClientRect(); return { x: a.left - c.left, y: a.top - c.top, w: a.width, h: a.height } }

function deslizar(g, de, b) {
  const ate = lugar(b, g)
  if (Math.abs(de.y - ate.y) > 4 || Math.abs(de.x - ate.x) < 2) return
  g.querySelector(':scope > .ms-desliza')?.remove()
  const i = document.createElement('i')
  i.className = 'ms-desliza'
  i.setAttribute('aria-hidden', 'true')
  Object.assign(i.style, { top: `${ate.y}px`, height: `${ate.h}px` })
  // o fundo leva os nomes na cor da opção marcada: por onde ele passa, o texto continua legível
  const nomes = document.createElement('span')
  for (const o of g.querySelectorAll('button')) {
    const l = lugar(o, g), s = document.createElement('span'), c = getComputedStyle(o)
    s.innerHTML = o.innerHTML
    Object.assign(s.style, { left: `${l.x}px`, top: `${l.y - ate.y}px`, width: `${l.w}px`, height: `${l.h}px`, font: c.font, letterSpacing: c.letterSpacing, textTransform: c.textTransform })
    nomes.append(s)
  }
  i.append(nomes)
  g.append(i)
  g.setAttribute('data-desliza', '')
  const fim = () => { if (!i.isConnected) return; i.remove(); g.removeAttribute('data-desliza') }
  // a posição anda sozinha, à parte da largura: não engasga enquanto o gráfico se redesenha
  const tempo = { duration: Math.min(620, 460 + Math.abs(de.x - ate.x) * .5), easing: 'cubic-bezier(.45, 0, .15, 1)', fill: 'forwards' }
  i.animate([{ width: `${de.w}px` }, { width: `${ate.w}px` }], tempo)
  nomes.animate([{ transform: `translateX(${-de.x}px)` }, { transform: `translateX(${-ate.x}px)` }], tempo)
  const a = i.animate([{ transform: `translateX(${de.x}px)` }, { transform: `translateX(${ate.x}px)` }], tempo)
  a.onfinish = a.oncancel = fim
}

export function ligarPilulas() {
  const clique = e => {
    const g = e.target.closest?.(GRUPO)
    if (!g || calmo() || !g.closest('#conteudo') || g.closest('.ms-tinta')) return
    const b = marcado(g)
    if (!b) return
    // interrompido no meio: sai de onde o fundo está
    const de = lugar(g.querySelector(':scope > .ms-desliza') || b, g), nome = b.textContent
    const id = g.closest('.card')?.dataset.cardId, nomes = [...g.children].filter(c => c.matches('button')).map(c => c.textContent).join('|')
    requestAnimationFrame(() => {
      // o cartão pode ter sido refeito (contínuo ↔ sazonal): vale o grupo com as mesmas opções
      const novo = g.isConnected ? g : id && [...document.querySelectorAll(`#conteudo .card[data-card-id="${id}"] :is(${GRUPO})`)]
        .find(x => !x.closest('.ms-tinta') && [...x.children].filter(c => c.matches('button')).map(c => c.textContent).join('|') === nomes)
      const alvo = novo && marcado(novo)
      if (alvo && alvo.textContent !== nome) deslizar(novo, de, alvo)
    })
  }
  window.addEventListener('click', clique, true)
  return () => window.removeEventListener('click', clique, true)
}
