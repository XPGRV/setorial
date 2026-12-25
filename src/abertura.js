import { calmo } from './grafico.jsx'
import { decolar, voar } from './viagem.js'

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
  const de = recorte(bloco), viagem = decolar(bloco)
  ultimo = { setor, bloco: bloco.dataset.bloco, topo: bloco.getBoundingClientRect().top }
  bloco.style.viewTransitionName = 'ms-bloco'
  transicao('ms-abrindo', {
    trocar: async () => {
      navegar()
      await esperar(() => !document.querySelector('.ms-mosaico'))
      window.scrollTo(0, 0)
      voar(viagem)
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
// anterior sai pela esquerda; ao voltar, o contrário. Menu, topo e barra ficam parados.
const PASSO = 30
const paginas = () => [['ms-aba-t', '.ms-cabeca'], ['ms-aba', '.main']].map(([nome, s]) => [nome, document.querySelector(`#conteudo ${s}`)])
const ENTRA = { duration: 380, easing: 'cubic-bezier(.22, .8, .25, 1)', fill: 'backwards' }
const entrada = s => [{ transform: `translateX(${PASSO * s}px)`, opacity: 0 }, { opacity: 1, offset: .6 }, { transform: 'none', opacity: 1 }]
// os cartões já chegam com a página: não sobem de novo por conta própria
const semSubir = () => document.querySelectorAll('#conteudo .main > .card:not([data-surgindo])').forEach(c => { c.style.animation = 'none' })

// `montada` diz se a aba nova já está na página. Devolve uma promessa que termina
// com ela no lugar.
let pendente = null // troca pedida que o navegador ainda não começou
// voltou atrás antes de a página virar: fica onde está
export const desistirDaAba = () => { if (pendente) Object.assign(pendente, { trocar: () => {}, montada: () => true }) }
export function virarAba(sentido, trocar, montada) {
  // outro clique antes de a página virar: vale o último
  if (pendente) { Object.assign(pendente, { trocar, montada }); return pendente.fim }
  if (!pode()) { trocar(); return Promise.resolve() }
  const minha = pendente = { trocar, montada }
  return minha.fim = new Promise(ok => {
    const antes = paginas().map(([, el]) => el?.getBoundingClientRect().top || 0)
    let desvio = []
    transicao('ms-virando-aba', {
      trocar: async () => {
        pendente = null
        minha.trocar()
        await esperar(minha.montada)
        window.scrollTo({ top: 0, behavior: 'instant' })
        semSubir()
        // a página que sai continua na altura em que estava na tela
        desvio = paginas().map(([, el], i) => antes[i] - (el?.getBoundingClientRect().top || 0))
      },
      mover: () => {
        const raiz = document.documentElement
        const animas = paginas().flatMap(([nome], i) => [
          raiz.animate([{ transform: `translate(0, ${desvio[i]}px)`, opacity: 1 }, { transform: `translate(${-PASSO * sentido}px, ${desvio[i]}px)`, opacity: 0 }],
            { duration: 170, easing: 'ease-in', fill: 'both', pseudoElement: `::view-transition-old(${nome})` }),
          raiz.animate(entrada(sentido), { ...ENTRA, delay: 70, pseudoElement: `::view-transition-new(${nome})` }),
        ])
        return { cancel: () => animas.forEach(a => a.cancel()) }
      },
      fim: () => { if (pendente === minha) pendente = null; ok() },
    })
  })
}

// Voltar e avançar do navegador trocam a aba sem passar por aqui: só a entrada
export function entrarDeLado(sentido) {
  if (calmo() || emCurso) return
  semSubir()
  for (const [, el] of paginas()) el?.animate(entrada(sentido), ENTRA)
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
