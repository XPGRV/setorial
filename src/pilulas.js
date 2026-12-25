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
  g.append(i)
  g.setAttribute('data-desliza', '')
  const fim = () => { if (!i.isConnected) return; i.remove(); g.removeAttribute('data-desliza') }
  const a = i.animate([{ left: `${de.x}px`, width: `${de.w}px` }, { left: `${ate.x}px`, width: `${ate.w}px` }], { duration: 260, easing: 'cubic-bezier(.3, .7, .2, 1)', fill: 'forwards' })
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
