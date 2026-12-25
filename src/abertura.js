import { calmo } from './grafico.jsx'

// O bloco da página inicial se abre até virar a página do setor. Na volta ao
// início, a página se fecha no bloco de onde saiu. Usa a transição nativa do
// navegador; sem ela, ou com movimento reduzido, fica a troca comum.

const CURVA = 'cubic-bezier(.45, .05, .15, 1)'
let ultimo = null // { setor, bloco, topo } aberto pela última vez

const recorte = el => {
  const b = el.getBoundingClientRect()
  const w = document.documentElement.clientWidth, h = window.innerHeight
  return `inset(${Math.max(0, b.top)}px ${Math.max(0, w - b.right)}px ${Math.max(0, h - b.bottom)}px ${Math.max(0, b.left)}px round ${getComputedStyle(el).borderTopLeftRadius})`
}
const visivel = el => {
  const b = el?.getBoundingClientRect()
  return !!b && b.height > 0 && b.bottom > 80 && b.top < window.innerHeight - 80
}
// A página nova pode levar alguns instantes para entrar no lugar da antiga
const esperar = pronto => new Promise(ok => {
  const limite = performance.now() + 600
  const ver = () => (pronto() || performance.now() > limite ? ok() : setTimeout(ver, 8))
  ver()
})

let emCurso = false
export const emAbertura = () => emCurso // quem anima cuida da rolagem
export function transicao(classe, { antes, trocar, depois, mover, fim }) {
  const raiz = document.documentElement
  emCurso = true
  raiz.classList.add(classe)
  antes?.()
  const vt = document.startViewTransition(async () => { await trocar(); depois?.() })
  let anima
  vt.ready.then(() => { anima = mover() }).catch(() => {})
  vt.finished.catch(() => {}).finally(() => { anima?.cancel(); raiz.classList.remove(classe); emCurso = false; fim?.() })
}
export const podeAnimar = () => pode()
const pode = () => !!document.startViewTransition && !calmo() && !emCurso

// Devolve false quando não dá para animar; quem chamou faz a troca comum
export function abrirBloco(bloco, setor, navegar) {
  if (!pode() || !visivel(bloco)) return false
  bloco.style.transform = 'none'
  const de = recorte(bloco)
  ultimo = { setor, bloco: bloco.dataset.bloco, topo: bloco.getBoundingClientRect().top }
  bloco.style.viewTransitionName = 'ms-bloco'
  transicao('ms-abrindo', {
    trocar: async () => {
      navegar()
      await esperar(() => !document.querySelector('.ms-mosaico'))
      window.scrollTo(0, 0)
    },
    mover: () => document.documentElement.animate({ clipPath: [de, 'inset(0px 0px 0px 0px round 0px)'] },
      { duration: 560, easing: CURVA, fill: 'both', pseudoElement: '::view-transition-new(root)' }),
  })
  return true
}

export function fecharNoBloco(setor, navegar) {
  if (!pode()) return false
  let alvo = null
  transicao('ms-fechando', {
    trocar: async () => {
      navegar()
      await esperar(() => document.querySelector('.ms-mosaico'))
      const mesmo = ultimo?.setor === setor
      const chave = mesmo ? `[data-bloco="${ultimo.bloco}"]` : `[data-setor="${setor}"]`
      const el = document.querySelector(`.ms-mosaico > ${chave}`)
      // retoma o ponto de onde saiu: o bloco na mesma altura da tela
      window.scrollTo(0, mesmo && el ? el.getBoundingClientRect().top + window.scrollY - ultimo.topo : 0)
      alvo = visivel(el) ? recorte(el) : null
    },
    mover: () => {
      const quadros = alvo
        ? [{ clipPath: 'inset(0px 0px 0px 0px round 0px)', opacity: 1 }, { opacity: 1, offset: .8 }, { clipPath: alvo, opacity: 0 }]
        : { opacity: [1, 0] }
      return document.documentElement.animate(quadros, { duration: alvo ? 520 : 200, easing: CURVA, fill: 'both', pseudoElement: '::view-transition-old(root)' })
    },
  })
  return true
}

// Troca de aba dentro do setor: a aba que vem depois no menu entra pela direita e a
// anterior sai pela esquerda; ao voltar, o contrário. A saída começa no clique e corre
// fora do código da página, então a montagem da aba nova não a trava. Menu, topo e
// barra ficam parados.
const SAI = 120, TROCA = 60, ENTRA = 440 // ms; TROCA é quando a aba nova começa a ser montada
const passo = () => (window.innerWidth < 720 ? 14 : 24) // cabe na margem: não cria rolagem lateral
const paginas = () => [...document.querySelectorAll('#conteudo .ms-cabeca, #conteudo .rx-ticker, #conteudo .main')]
let indo = null // { sentido, trocar, montada, fim, prazo } antes de a aba nova ser pedida
let saidas = []
let pedida = false // a troca veio de um clique, e não do voltar do navegador
const largarSaidas = () => { saidas.forEach(a => a.cancel()); saidas = [] }

// Devolve uma promessa que termina com a aba nova no lugar
export function virarAba(sentido, trocar, montada) {
  // outro clique antes de a página virar: vale o último
  if (indo) { Object.assign(indo, { trocar, montada }); return indo.fim }
  const minha = { trocar, montada }
  const pedir = async () => {
    indo = null
    pedida = true
    minha.trocar()
    await esperar(minha.montada)
    pedida = false
    largarSaidas() // a aba não mudou: volta ao que era
  }
  if (calmo()) return pedir()
  largarSaidas()
  saidas = paginas().map(el => el.animate([{ transform: 'none', opacity: 1 }, { transform: `translateX(${-passo() * sentido}px)`, opacity: 0 }],
    { duration: SAI, easing: 'cubic-bezier(.4, 0, .9, .6)', fill: 'forwards' }))
  indo = minha
  minha.fim = new Promise(ok => {
    minha.acabar = ok
    minha.prazo = setTimeout(() => pedir().then(ok), TROCA)
  })
  return minha.fim
}
// voltou atrás antes de a página virar: fica onde está
export function desistirDaAba() {
  if (!indo) return
  const { prazo, acabar } = indo
  indo = null
  clearTimeout(prazo)
  saidas.forEach(a => a.reverse())
  acabar()
}

// Chamar com a aba nova já na página, antes de ela ser pintada
export function subirPagina() {
  if (pedida) window.scrollTo({ top: 0, behavior: 'instant' })
}
export function entrarDeLado(sentido) {
  largarSaidas()
  if (calmo()) return
  const cartoes = [...document.querySelectorAll('#conteudo .main > .card:not([data-surgindo])')]
  // os cartões já chegam com a página: não sobem de novo por conta própria
  cartoes.forEach(c => { c.style.animation = 'none' })
  for (const el of paginas()) {
    el.animate({ transform: [`translateX(${passo() * sentido}px)`, 'none'] }, { duration: ENTRA, easing: 'cubic-bezier(.16, 1, .3, 1)', fill: 'backwards' })
    el.animate({ opacity: [0, 1] }, { duration: 260, easing: 'ease-out', fill: 'backwards' })
  }
  // o gráfico se desenha quando a página já está quase parada
  cartoes.forEach(c => c.getAnimations({ subtree: true }).forEach(a => {
    const { iterations, fill } = a.effect.getTiming()
    if (!(a instanceof CSSAnimation) || a.effect.target === c || iterations !== 1) return
    // enquanto espera, fica como no começo: sem isso a área aparecia pronta e sumia
    a.effect.updateTiming({ fill: fill === 'none' || fill === 'auto' ? 'backwards' : fill === 'forwards' ? 'both' : fill })
    a.currentTime = (a.currentTime || 0) - 180
  }))
}

// Claro/escuro: o modo novo se abre em círculo a partir do botão
export function virarModo(botao, trocar) {
  if (!pode() || !botao) { trocar(); return }
  const r = botao.getBoundingClientRect()
  const x = r.left + r.width / 2, y = r.top + r.height / 2
  const raio = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y))
  transicao('ms-virando', {
    trocar,
    mover: () => document.documentElement.animate({ clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${raio}px at ${x}px ${y}px)`] },
      { duration: 620, easing: 'cubic-bezier(.45, .05, .25, 1)', fill: 'both', pseudoElement: '::view-transition-new(root)' }),
  })
}
