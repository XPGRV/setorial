import { flushSync } from 'react-dom'
import { definirCheio, soLeitura } from './cursor.jsx'
import { calmo } from './grafico.jsx'
import { telaCelular } from './tamanho-grafico.js'
import { alternarFavorito, favorito } from './favoritos.js'
import { transicao, podeAnimar } from './abertura.js'
import { abrirNumeros, temTabela } from './tabela.js'
import { abrirLapis, fecharLapis, ouvirNotas, verNotas } from './notas.js'

// Botões em cada cartão com gráfico, ao lado do selo "Atualizado": medir entre
// dois pontos (a régua está em interacao.js), copiar como imagem e tela cheia.

const traco = d => `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`
const IC = {
  lapis: traco('<path d="M4 20l1-4L16.500 4.500a2.100 2.100 0 0 1 3 3L8 19l-4 1zM14.500 6.500l3 3"/>'),
  copiar: traco('<rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M5 15V6.5A2.5 2.5 0 0 1 7.500 4H15"/>'),
  certo: traco('<path d="M5 12.500l4.500 4.500L19 7.500"/>'),
  abrir: traco('<path d="M14 5h5v5M19 5l-6 6M10 19H5v-5M5 19l6-6"/>'),
  opcoes: traco('<path d="M4 8h9M19 8h1M4 16h1M11 16h9"/><circle cx="16" cy="8" r="2.500"/><circle cx="8" cy="16" r="2.500"/>'),
  estrela: traco('<path d="M12 3.600l2.600 5.300 5.800.8-4.200 4.100 1 5.800-5.200-2.700-5.200 2.700 1-5.800-4.200-4.100 5.800-.8z"/>'),
  fechar: traco('<path d="M6 6l12 12M18 6L6 18"/>'),
}
const esperar = ms => new Promise(r => setTimeout(r, ms))

// ── Botões ───────────────────────────────────────────────────────────────────
function botao(acao, rotulo) {
  const b = document.createElement('button')
  b.type = 'button'
  b.dataset.acao = acao
  b.innerHTML = IC[acao]
  rotular(b, rotulo)
  return b
}
function rotular(b, rotulo) { b.setAttribute('aria-label', rotulo); b.title = rotulo }

// Que gráfico é este: na aba, o endereço diz; em "Meus gráficos", o próprio item
function fichaDe(card) {
  const id = card.dataset.cardId, item = card.closest('.ms-painel-item')
  if (!id) return null
  if (item) return { id, ds: item.dataset.ds, tab: item.dataset.tab }
  const q = new URLSearchParams(location.search)
  return q.get('dataset') ? { id, ds: q.get('dataset'), tab: q.get('aba') } : null
}
function marcarEstrela(b, sim) {
  b.setAttribute('aria-pressed', sim)
  rotular(b, sim ? 'Tirar de Meus gráficos' : 'Pôr em Meus gráficos, na página inicial')
}

// O gráfico que aceita anotações diz o nome com que elas são guardadas
const nomeNotas = card => card?.querySelector('.ms-notas')?.dataset.nome
// O lápis acompanha a barrinha e avisa quando há anotações escondidas
function marcarLapis(b) {
  const { graf, ocultos, notas } = verNotas(), id = nomeNotas(b.closest('.card')), some = ocultos.includes(id) && notas.some(n => n.graf === id)
  b.setAttribute('aria-pressed', !!id && graf === id)
  b.toggleAttribute('data-ocultas', some)
  rotular(b, some ? 'Anotar no gráfico (há anotações escondidas)' : 'Anotar no gráfico')
}

// Os números ficam atrás do botão de copiar: aparecem com o cursor (ou o foco) nele,
// para a barra não ganhar mais um ícone
function caixaCopiar() {
  const s = document.createElement('span'), b = document.createElement('button')
  s.className = 'ms-copiar'
  b.type = 'button'
  b.dataset.acao = 'numeros'
  b.textContent = 'Ver números'
  s.append(botao('copiar', 'Copiar gráfico como imagem'), b)
  return s
}

function porBotoes() {
  document.querySelectorAll('#conteudo .main .card').forEach(card => {
    const tem = card.querySelector('[data-graf]')
    let caixa = card.querySelector('.ms-acoes')
    if (!tem) { caixa?.closest('.ms-acoes-canto')?.remove(); caixa?.remove(); return }
    if (!caixa) {
      caixa = document.createElement('span')
      caixa.className = 'ms-acoes'
      caixa.append(botao('estrela', ''), botao('lapis', ''), caixaCopiar(), botao('abrir', 'Ver em tela cheia'))
    }
    const estrela = caixa.querySelector('[data-acao=estrela]'), ficha = fichaDe(card)
    estrela.hidden = !ficha
    if (ficha) marcarEstrela(estrela, favorito(ficha))
    // junto do selo de status; sem ele, no mesmo canto
    const selo = card.querySelector('.ds-card-host')
    if (selo) {
      const canto = caixa.closest('.ms-acoes-canto')
      if (caixa.parentElement !== selo) selo.prepend(caixa)
      canto?.remove()
    } else if (!caixa.isConnected) {
      const canto = document.createElement('span')
      canto.className = 'ms-acoes-canto'
      canto.append(caixa)
      card.append(canto)
    }
    caixa.querySelector('[data-acao=numeros]').hidden = !temTabela(card)
    const lapis = caixa.querySelector('[data-acao=lapis]')
    lapis.hidden = !nomeNotas(card) // sem anotações, também não há o que medir
    marcarLapis(lapis)
  })
}

// No celular só o período fica à vista; o resto abre neste botão (mosaico.css)
function porOpcoes() {
  document.querySelectorAll('#conteudo .main .card > .card-head .card-controls').forEach(c => {
    const linha = c.querySelector(':scope > .card-ctrl-row'), periodo = linha?.querySelector(':scope > .year-seg')
    let b = c.querySelector('.ms-opcoes')
    const sobra = periodo && (c.querySelectorAll(':scope > .card-ctrl-row').length > 1 || [...linha.children].some(e => e !== periodo && e !== b))
    if (!sobra) { b?.remove(); c.classList.remove('is-enxuto', 'is-aberto'); return }
    if (!c.classList.contains('is-enxuto')) c.classList.add('is-enxuto')
    if (b?.parentElement === linha) return
    b ??= botao('opcoes', 'Mais opções do gráfico')
    b.className = 'ms-opcoes'
    b.setAttribute('aria-expanded', c.classList.contains('is-aberto'))
    linha.append(b)
  })
}

// ── Tela cheia ───────────────────────────────────────────────────────────────
let aberto = null // { card, vago, foco }

function medirCheio(card) {
  const svgs = [...card.querySelectorAll('[data-graf]')]
  if (!svgs.length) return null
  card.style.height = 'max-content'
  const natural = card.offsetHeight
  card.style.height = ''
  const linhas = new Map()
  svgs.forEach(s => { const r = s.getBoundingClientRect(), t = Math.round(r.top / 40); linhas.set(t, Math.max(linhas.get(t) || 0, r.height)) })
  const usado = [...linhas.values()].reduce((a, b) => a + b, 0)
  const px = Math.max(240, Math.min((card.clientHeight - natural + usado) / linhas.size, svgs[0].getBoundingClientRect().width * 1.5))
  const larg = svgs[0].getBoundingClientRect().width
  const largura = telaCelular() ? 520 : Math.max(1000, Math.round(larg / 1.12))
  return { card, largura, altura: Math.floor(px * largura / larg), px: Math.floor(px) }
}

function ajustarCheio() {
  if (!aberto) return
  flushSync(() => definirCheio(medirCheio(aberto.card)))
  // a legenda e os avisos podem mudar de altura com o gráfico maior: uma segunda conta acerta
  flushSync(() => definirCheio(medirCheio(aberto.card)))
}
function trocarBotao(card, cheio) {
  const b = card.querySelector('.ms-acoes [data-acao=abrir], .ms-acoes [data-acao=fechar]')
  if (!b) return
  b.dataset.acao = cheio ? 'fechar' : 'abrir'
  b.innerHTML = cheio ? `${IC.fechar}<span>Fechar</span>` : IC.abrir
  rotular(b, cheio ? 'Fechar tela cheia' : 'Ver em tela cheia')
}

function animar(card, trocar) {
  const raiz = document.documentElement
  raiz.setAttribute('data-ampliando', '')
  const fim = () => { card.style.viewTransitionName = ''; raiz.removeAttribute('data-ampliando') }
  if (!podeAnimar()) { trocar(); fim(); return }
  card.style.viewTransitionName = 'ms-cheio'
  transicao('ms-ampliando', { trocar, mover: () => {}, fim })
}

function abrir(card) {
  if (aberto) return
  animar(card, () => {
    if (aberto || !card.isConnected) return // dois cliques seguidos
    const vago = document.createElement('div')
    vago.className = 'ms-vago'
    vago.style.height = `${card.offsetHeight}px`
    vago.style.gridColumn = getComputedStyle(card).gridColumn
    vago.style.marginBottom = getComputedStyle(card).marginBottom
    aberto = { card, vago }
    document.documentElement.setAttribute('data-cheio', '')
    card.after(vago)
    card.setAttribute('data-cheio', '')
    card.setAttribute('role', 'dialog')
    card.setAttribute('aria-modal', 'true')
    card.setAttribute('aria-label', card.querySelector('.card-title')?.textContent || 'Gráfico')
    // camada de cima do navegador: nada da página fica na frente
    if (card.showPopover) { card.setAttribute('popover', 'manual'); card.showPopover() }
    trocarBotao(card, true)
    ajustarCheio()
    card.querySelector('.ms-acoes [data-acao=fechar]')?.focus({ preventScroll: true })
  })
}

function limpar() {
  if (!aberto) return
  const { card, vago } = aberto
  aberto = null
  vago.remove()
  for (const a of ['data-cheio', 'role', 'aria-modal', 'aria-label', 'popover']) card.removeAttribute(a)
  document.documentElement.removeAttribute('data-cheio')
  flushSync(() => definirCheio(null))
  trocarBotao(card, false)
  window.dispatchEvent(new Event('resize')) // topo e faixa medem de novo
}
function fechar() {
  if (!aberto) return
  const { card } = aberto
  animar(card, () => { limpar(); card.querySelector('.ms-acoes [data-acao=abrir]')?.focus({ preventScroll: true }) })
}

// ── Copiar como imagem ───────────────────────────────────────────────────────
const FONTES = 'https://fonts.googleapis.com/css2?family=Funnel+Display:wght@600&family=Funnel+Sans:wght@400;500;600;700&display=swap'
let fontes = null
// Uma imagem não enxerga as fontes da página: elas vão dentro do desenho
const buscarFontes = () => fontes ||= (async () => {
  const css = await (await fetch(FONTES)).text()
  const partes = css.split('/*').filter(b => /^ latin \*\//.test(b)).map(b => b.slice(b.indexOf('@font-face')))
  // os pesos de uma família costumam vir no mesmo arquivo: cada arquivo entra uma vez só
  const arquivos = new Map()
  for (const b of partes) {
    const url = b.match(/url\(([^)]+)\)/)[1], peso = +b.match(/font-weight:\s*(\d+)/)[1]
    const a = arquivos.get(url) || arquivos.set(url, { b, familia: b.match(/font-family:\s*'([^']+)'/)[1], pesos: [] }).get(url)
    a.pesos.push(peso)
  }
  const css2 = await Promise.all([...arquivos].map(async ([url, { b, pesos }]) => {
    const blob = await (await fetch(url)).blob()
    const dado = await new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(blob) })
    return b.replace(url, dado).replace(/font-weight:\s*\d+/, `font-weight: ${[...new Set([Math.min(...pesos), Math.max(...pesos)])].join(' ')}`)
  }))
  return { css: css2.join('\n'), provas: [...arquivos.values()].map(a => ({ familia: a.familia, peso: a.pesos[0] })) }
})().catch(() => { fontes = null; return { css: '', provas: [] } }) // sem rede, sai com a fonte do sistema

const ESTILOS = ['fill', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-dasharray', 'stroke-linecap', 'stroke-linejoin', 'opacity', 'visibility', 'display', 'font-family', 'font-size', 'font-weight', 'letter-spacing', 'text-anchor', 'dominant-baseline', 'stop-color', 'stop-opacity', 'paint-order']
const texto = el => (el ? [...el.childNodes].filter(n => !n.classList?.contains('ms-rola')).map(n => n.textContent).join('') : '').replace(/\s+/g, ' ').trim()
const xml = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

function copiarDesenho(svg, x, y, larg, alt, z = 1) {
  // copiado no meio de uma troca: vai para a imagem o gráfico já no lugar
  svg.getAnimations({ subtree: true }).forEach(a => a.id === 'ms-mov' && a.finish())
  const c = svg.cloneNode(true), orig = [svg, ...svg.querySelectorAll('*')], nov = [c, ...c.querySelectorAll('*')]
  orig.forEach((o, i) => {
    const e = getComputedStyle(o)
    nov[i].removeAttribute('class')
    nov[i].setAttribute('style', ESTILOS.map(p => `${p}:${e.getPropertyValue(p)}`).join(';').replace(/"/g, "'"))
  })
  orig.forEach((o, i) => { if (o.matches('.ms-cursor, .ms-fantasma, .ms-nota-apoio, .ms-nota-alvo')) nov[i].remove() })
  if (!c.getAttribute('viewBox')) c.setAttribute('viewBox', `0 0 ${larg} ${alt}`)
  for (const [k, v] of Object.entries({ x, y, width: larg * z, height: alt * z })) c.setAttribute(k, v)
  c.style.overflow = 'visible'
  return new XMLSerializer().serializeToString(c)
}

// quadro da régua redesenhado em SVG, sem a instrução de clique; dx e dy levam da tela à imagem
// sem espaço ao lado do trecho (celular), o quadro vai para cima do gráfico, na folga `alto`
function copiarMedida(card, dx, dy) {
  const painel = card.querySelector('.ms-medida'), trecho = card.querySelector('.ms-medida-faixa')
  const cobre = (a, b) => a.left < b.right && b.left < a.right
  const alto = cobre(painel.getBoundingClientRect(), trecho.getBoundingClientRect()) ? painel.offsetHeight + 4 : 0
  const f = trecho.getBoundingClientRect(), ef = getComputedStyle(trecho), acento = getComputedStyle(card).getPropertyValue('--accent').trim()
  const antes = `<rect x="${f.left + dx}" y="${f.top + dy + alto}" width="${f.width}" height="${f.height}" fill="${ef.backgroundColor}"/>`
    + [f.left, f.right].map(x => `<rect x="${x + dx - .5}" y="${f.top + dy + alto}" width="1" height="${f.height}" fill="${acento}" opacity=".7"/>`).join('')
  const pontos = [...card.querySelectorAll('.ms-medida-ponto:not([hidden])')].map(p => {
    const r = p.getBoundingClientRect(), e = getComputedStyle(p)
    return `<circle cx="${r.left + r.width / 2 + dx}" cy="${r.top + r.height / 2 + dy + alto}" r="4.5" fill="${e.backgroundColor}" stroke="${e.borderTopColor}" stroke-width="2.5"/>`
  })
  if (alto) dy -= painel.getBoundingClientRect().top - card.querySelector('svg[data-mede]').getBoundingClientRect().top
  const lapis = document.createElement('canvas').getContext('2d'), nos = document.createTreeWalker(painel, NodeFilter.SHOW_TEXT), letras = []
  let base = -Infinity
  while (nos.nextNode()) {
    const no = nos.currentNode, e = getComputedStyle(no.parentElement)
    if (no.parentElement.closest('.ms-medida-ato, .ms-medida-fixar')) continue
    // uma entrada por linha de texto, para respeitar as quebras da tela
    const linhas = []
    for (const p of no.data.matchAll(/\S+\s*/g)) {
      const trecho = document.createRange()
      trecho.setStart(no, p.index); trecho.setEnd(no, p.index + p[0].length)
      const r = trecho.getClientRects()[0], ult = linhas.at(-1)
      if (!r) continue
      if (ult && Math.abs(ult.r.top - r.top) < 3) ult.s += p[0]; else linhas.push({ s: p[0], r })
    }
    lapis.font = `${e.fontWeight} ${e.fontSize} ${e.fontFamily}`
    const sobe = lapis.measureText('0').fontBoundingBoxAscent
    for (const { s, r } of linhas) {
      base = Math.max(base, r.bottom)
      letras.push(`<text x="${r.left + dx}" y="${r.top + sobe + dy}" font-family="${e.fontFamily.replace(/"/g, "'")}" font-size="${e.fontSize}" font-weight="${e.fontWeight}" fill="${e.color}" style="font-variant-numeric:${e.fontVariantNumeric}">${xml(s.trimEnd())}</text>`)
    }
  }
  const q = painel.getBoundingClientRect(), e = getComputedStyle(painel)
  const caixa = `<rect x="${q.left + dx}" y="${q.top + dy}" width="${q.width}" height="${base - q.top + parseFloat(e.paddingBottom)}" rx="${parseFloat(e.borderTopLeftRadius)}" fill="${e.backgroundColor}" stroke="${getComputedStyle(card).color}" stroke-opacity=".12" style="filter:drop-shadow(0 6px 14px rgb(0 0 0 / .18))"/>`
  return { alto, antes, depois: pontos.join('') + caixa + letras.join('') }
}

// logo em branco, para a faixa escura do alto (o arquivo é preto)
let logoBranco = null
const buscarLogo = () => logoBranco ||= (async () => {
  const img = new Image()
  img.src = '/xp-asset-logo.svg'
  await img.decode()
  const t = document.createElement('canvas')
  t.width = 791; t.height = 250
  const c = t.getContext('2d')
  c.drawImage(img, 0, 0, t.width, t.height)
  const d = c.getImageData(0, 0, t.width, t.height)
  for (let i = 0; i < d.data.length; i += 4) for (let k = 0; k < 3; k++) d.data[i + k] = 255 - d.data[i + k]
  c.putImageData(d, 0, 0)
  return t
})().catch(() => { logoBranco = null; return null }) // sem o logo, a imagem sai assim mesmo

async function imagem(card) {
  // com uma medida pronta, a imagem leva o quadro da régua e os outros anos mais claros;
  // só com a régua ligada, sem medida, leva o gráfico normal
  const regua = card.hasAttribute('data-regua'), medida = regua && !!card.querySelector('.ms-medida[data-preso]')
  if (medida) card.setAttribute('data-copiando', ''); else card.removeAttribute('data-regua')
  // termina as animações em curso para não fotografar uma linha pela metade
  card.getAnimations({ subtree: true }).forEach(a => { if (a.effect.getComputedTiming().endTime !== Infinity) try { a.finish() } catch { /* segue */ } })
  const cor = n => getComputedStyle(card).getPropertyValue(n).trim()
  const fundo = getComputedStyle(card).backgroundColor, tinta = cor('--tinta') || cor('--fg'), fraca = cor('--tinta2') || cor('--fg-dim')
  const cab = card.querySelector(':scope > .card-head')
  const M = 40, LOGO = [120, 38], svgs = [...card.querySelectorAll('[data-graf]')]
  const caixas = svgs.map(s => s.getBoundingClientRect())
  const x0 = Math.min(...caixas.map(r => r.left)), larg = Math.max(...caixas.map(r => r.right)) - x0
  const L = Math.max(larg, 480) + 2 * M
  // cores do cabeçalho em destaque, mesmo que na tela ele esteja claro
  const tinha = card.hasAttribute('data-destaque'), trocava = card.hasAttribute('data-troca')
  card.setAttribute('data-troca', ''); card.setAttribute('data-destaque', '')
  const noCab = n => getComputedStyle(cab || card).getPropertyValue(n).trim()
  const faixa = noCab('--ancora'), cabFraca = noCab('--tinta2'), cabSinal = { up: noCab('--up'), down: noCab('--down') }
  const coresAtuais = new Map([...(cab?.querySelectorAll('.rental-latest-item') || [])].map(el => [el, getComputedStyle(el).color]))
  card.toggleAttribute('data-destaque', tinha)
  void card.offsetWidth
  card.toggleAttribute('data-troca', trocava)
  const partes = []
  let y = M + 4
  const escrever = (s, x, t, peso, c, extra = '') => partes.push(`<text x="${x}" y="${y}" font-family="${extra || 'Funnel Sans'}, sans-serif" font-size="${t}" font-weight="${peso}" fill="${c}">${xml(s)}</text>`)
  const sobre = texto(cab?.querySelector('.card-eyebrow')) || texto(cab?.querySelector('.card-sub'))

  const lapis = document.createElement('canvas').getContext('2d')
  const mede = (s, t, peso, f = 'Funnel Sans') => { lapis.font = `${peso} ${t}px "${f}"`; return lapis.measureText(s).width }
  // em cima, setor e aba; a fonte vai no rodapé
  const noPainel = texto(card.closest('.ms-painel-item')?.querySelector('.ms-painel-onde'))
  const onde = noPainel ? noPainel.split(', ') : [...document.querySelectorAll('#conteudo .ms-cabeca .ms-trilha, #conteudo .ms-cabeca:has(.ms-trilha) h1')]
    .flatMap(e => (e.matches('h1') ? [...e.childNodes].map(n => n.textContent.trim()) : [texto(e)])).filter(Boolean)
  if (onde.length) { escrever([...new Set(onde)].join(' · '), M, 13, 500, cabFraca); y += 29 } else y += 14
  const titulo = texto(cab?.querySelector('.card-title')) || 'Gráfico', cabe = L - 2 * M - LOGO[0] - 24
  escrever(titulo, M, Math.min(25, Math.floor(25 * cabe / mede(titulo, 25, 600, 'Funnel Display'))), 600, '#fff', 'Funnel Display')

  // número do cabeçalho com variações e data
  const itens = [...(cab?.querySelectorAll('.card-price > *, .rental-latest-item') || [])].map(el => [el, el.matches('.rental-latest-item') || (el.children.length > 1 && !el.querySelector(':scope > .ms-rola') && ![...el.childNodes].some(n => n.nodeType === 3 && n.data.trim())) ? [...el.children].map(texto).join(' ') : texto(el)]).filter(([, s]) => s)
  if (itens.length) {
    y += 40
    let x = M
    for (const [el, s] of itens) {
      const grande = el.matches('.card-value'), selo = el.matches('.card-delta'), t = grande ? 38 : 14, f = grande ? 'Funnel Display' : 'Funnel Sans', folga = selo ? 10 : 0, w = mede(s, t, 600, f) + 2 * folga
      if (x + w > L - M && x > M) { x = M; y += 24 }
      const sinal = selo ? cabSinal[el.classList.contains('is-down') ? 'down' : 'up'] : coresAtuais.get(el)
      if (selo) partes.push(`<rect x="${x}" y="${y - 19}" width="${w}" height="27" rx="9" fill="#fff" fill-opacity=".12"/>`)
      escrever(s, x + folga, t, 600, grande ? '#fff' : sinal || cabFraca, f)
      x += w + (grande ? 10 : selo ? 8 : 16)
    }
  }
  y += 24
  partes.unshift(`<path d="M0 0H${L}V${y - 22}a22 22 0 0 1-22 22H22a22 22 0 0 1-22-22Z" fill="${faixa}"/>`)
  y += 20
  const topo = Math.min(...caixas.map(r => r.top))
  const quadro = medida ? copiarMedida(card, M - x0, y - topo) : null
  if (quadro) { partes.push(quadro.antes); y += quadro.alto }
  // tela estreita: o gráfico cresce até a largura da imagem
  const z = medida ? 1 : (L - 2 * M) / larg
  svgs.forEach((s, i) => { const r = caixas[i]; partes.push(copiarDesenho(s, M + (r.left - x0) * z, y + (r.top - topo) * z, r.width, r.height, z)) })
  if (quadro) partes.push(quadro.depois)
  y += (Math.max(...caixas.map(r => r.bottom)) - topo) * z + 30

  // legenda: o que está visível, com a cor de cada série
  let x = M
  for (const el of card.querySelectorAll('.ciclo-legend .legend-year, [data-legenda]')) {
    const s = texto(el), risco = el.querySelector('.legend-line, .legend-dot, line, rect') || el.firstElementChild
    if (!s || el.closest('.ms-tinta') || +getComputedStyle(el).opacity < .5) continue
    const forca = medida ? getComputedStyle(el).opacity : 1
    const e = risco && getComputedStyle(risco), c = !e ? fraca : risco.namespaceURI.endsWith('svg') ? (e.stroke !== 'none' ? e.stroke : e.fill) : e.backgroundColor
    // com o logo da empresa, como na tela; o nome só entra quando o logo não o traz escrito
    const logo = el.querySelector('.ms-logo'), nome = el.querySelector('.ms-nome-marca'), eLogo = logo && getComputedStyle(logo)
    const wLogo = logo ? parseFloat(eLogo.width) : 0, hLogo = logo ? parseFloat(eLogo.height) : 0, escrito = !logo || nome
    const w = 24 + wLogo + (logo && nome ? 7 : 0) + (escrito ? mede(s, 13, 600) : 0)
    // séries tracejadas são desenhadas com a borda
    const traco = e && parseFloat(e.borderTopWidth) && e.borderTopStyle === 'dashed' ? e.borderTopColor : null
    if (x + w > L - M && x > M) { x = M; y += logo ? 27 : 22 }
    partes.push(`<g opacity="${forca}">${traco ? `<path d="M${x} ${y - 4}h18" stroke="${traco}" stroke-width="3" stroke-dasharray="5 3"/>` : `<rect x="${x}" y="${y - 6}" width="18" height="4" rx="2" fill="${e && parseFloat(e.borderTopWidth) && !e.height.replace(/^0px$/, '') ? e.borderTopColor : c}"/>`}`)
    if (logo) partes.push(`<svg x="${x + 24}" y="${y - 4 - hLogo / 2}" width="${wLogo}" height="${hLogo}" viewBox="${logo.getAttribute('viewBox')}" overflow="visible">${[...logo.querySelectorAll('.ms-logo-tinta')].map(p => `<path d="${p.getAttribute('d')}" fill="${getComputedStyle(p).fill}"/>`).join('')}</svg>`)
    if (escrito) escrever(s, x + 24 + (logo ? wLogo + 7 : 0), 13, 600, nome ? getComputedStyle(nome).color : tinta)
    partes.push('</g>')
    x += w + 18
  }
  if (x > M) y += 30
  partes.push(`<rect x="${M}" y="${y - 18}" width="${L - 2 * M}" height="1" fill="${fraca}" opacity=".25"/>`)
  y += 6
  const hoje = new Date().toLocaleDateString('pt-BR')
  // fonte à esquerda, quebrando a linha se precisar; origem e data à direita
  const marca = `Dashboard Setorial · ${hoje}`, wMarca = mede(marca, 12, 500), linhas = []
  for (const p of (sobre ? `Fonte: ${sobre}` : '').split(' ')) {
    const junto = linhas.length ? `${linhas.at(-1)} ${p}` : p
    if (linhas.length && mede(junto, 12, 500) > L - 2 * M - wMarca - 32) linhas.push(p); else linhas[Math.max(0, linhas.length - 1)] = junto
  }
  partes.push(`<text x="${L - M}" y="${y}" text-anchor="end" font-family="Funnel Sans, sans-serif" font-size="12" font-weight="500" fill="${fraca}">${xml(marca)}</text>`)
  linhas.forEach((s, i) => { if (i) y += 18; escrever(s, M, 12, 500, fraca) })
  const A = Math.ceil(y + M - 8)

  card.removeAttribute('data-copiando')
  if (regua) card.setAttribute('data-regua', '')
  const [{ css, provas }, logo] = await Promise.all([buscarFontes(), buscarLogo()])
  // desenhada já no tamanho final, com sobra para ampliar no e-mail ou no slide
  const N = Math.min(4, Math.max(3, 3600 / L))
  // As fontes embutidas assentam depois do carregamento. Uma linha de prova por fonte,
  // abaixo do que é copiado, diz quando a letra certa já está no desenho.
  const PROVA = 'WiWiWimmmll', AT = A + 40 * provas.length
  const linhasProva = provas.map((p, i) => `<text x="0" y="${A + 40 * i + 28}" font-family="${p.familia}, monospace" font-weight="${p.peso}" font-size="24" fill="#000">${PROVA}</text>`).join('')
  const doc = `<svg xmlns="http://www.w3.org/2000/svg" width="${L * N}" height="${AT * N}" viewBox="0 0 ${L} ${AT}"><style>${css}</style><rect width="100%" height="${A}" fill="${fundo}"/>${partes.join('')}${linhasProva}</svg>`
  const img = new Image()
  await new Promise((ok, erro) => { img.onload = ok; img.onerror = erro; img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(doc)}` })
  await img.decode?.().catch(() => {})
  const p = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  p.canvas.width = 400; p.canvas.height = 40
  const assentou = ({ familia, peso }, i) => {
    p.clearRect(0, 0, 400, 40)
    p.drawImage(img, 0, (A + 40 * i) * N, 400 * N, 40 * N, 0, 0, 400, 40)
    const d = p.getImageData(0, 0, 400, 40).data
    let fim = 0
    for (let k = 3; k < d.length; k += 4) if (d[k] > 60) fim = Math.max(fim, (k >> 2) % 400)
    return Math.abs(fim - mede(PROVA, 24, peso, familia)) < 5
  }
  for (let t = 0; t < 40 && !provas.every(assentou); t++) await esperar(50)
  const tela = document.createElement('canvas')
  tela.width = Math.round(L * N); tela.height = Math.round(A * N)
  const ctx = tela.getContext('2d')
  ctx.drawImage(img, 0, 0)
  ctx.scale(N, N)
  if (logo) { ctx.imageSmoothingQuality = 'high'; ctx.drawImage(logo, L - M - LOGO[0], M - 8, ...LOGO) }
  return new Promise((ok, erro) => tela.toBlob(b => (b ? ok(b) : erro(new Error('imagem vazia'))), 'image/png'))
}

let ultimoAviso = 0
async function avisar(b, aviso) {
  const este = ++ultimoAviso
  b.dataset.aviso = aviso
  await esperar(1600)
  if (este === ultimoAviso) delete b.dataset.aviso
}

// O que foi copiado aparece pequeno no canto por um instante, como o print do celular
let mini = null
// Com texto longo embaixo, o lápis fica longe do gráfico: a página sobe até ele
function mostrarGrafico(card) {
  const g = card.querySelector('.ms-notas')?.ownerSVGElement, r = g?.getBoundingClientRect()
  if (r && (r.top < 70 || r.top + Math.min(r.height, 200) > window.innerHeight)) g.scrollIntoView({ block: 'center', behavior: calmo() ? 'instant' : 'smooth' })
}

function miniatura(png, aviso) {
  mini?.()
  const url = URL.createObjectURL(png), el = document.createElement('button')
  el.type = 'button'
  el.className = 'ms-copiada'
  el.setAttribute('aria-label', `${aviso}. Fechar`)
  el.innerHTML = `<img src="${url}" alt=""><span>${IC.certo}${aviso}</span>`
  // na camada de cima, para aparecer também com o gráfico em tela cheia
  el.popover = 'manual'
  document.body.append(el)
  el.showPopover?.()
  let saiu = false
  const tirar = () => { if (saiu) return; saiu = true; el.remove(); URL.revokeObjectURL(url); mini = null }
  const sair = () => {
    if (calmo()) return tirar()
    el.animate({ opacity: [1, 0], transform: ['none', 'translateY(14px) scale(.97)'] }, { duration: 240, easing: 'ease-in', fill: 'forwards' }).finished.then(tirar, tirar)
  }
  let prazo = setTimeout(sair, 3200)
  el.onpointerenter = () => clearTimeout(prazo)
  el.onpointerleave = () => { prazo = setTimeout(sair, 900) }
  el.onclick = () => { clearTimeout(prazo); sair() }
  mini = () => { clearTimeout(prazo); tirar() }
}

async function copiar(card, b) {
  if (b.dataset.estado) return
  b.dataset.estado = 'indo'
  const png = imagem(card)
  let aviso = 'Imagem copiada', falhou = false
  try {
    // o navegador só aceita a cópia se ela for pedida já no clique
    try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]) } catch {
      const a = document.createElement('a')
      a.href = URL.createObjectURL(await png)
      a.download = `${texto(card.querySelector('.card-title')) || 'grafico'}.png`
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 4000)
      aviso = 'Imagem baixada'
    }
    b.innerHTML = IC.certo
    miniatura(await png, aviso)
  } catch { aviso = 'Não deu para copiar'; falhou = true }
  b.dataset.estado = 'feito'
  if (falhou) b.dataset.aviso = aviso
  rotular(b, aviso)
  await esperar(1800)
  b.innerHTML = IC.copiar
  delete b.dataset.estado; delete b.dataset.aviso
  rotular(b, 'Copiar gráfico como imagem')
}

// ── Liga e desliga ───────────────────────────────────────────────────────────
export function ligarAcoes() {
  const conteudo = document.getElementById('conteudo')
  let quadro = 0
  const varrer = () => { quadro = 0; if (aberto && !aberto.card.isConnected) limpar(); porBotoes(); porOpcoes() }
  const olho = new MutationObserver(ms => { if (!quadro && ms.some(m => !soLeitura(m) && !m.target.closest?.('.ms-acoes, .ms-tinta, .ms-lapis, .ms-nota-ed'))) quadro = requestAnimationFrame(varrer) })
  olho.observe(conteudo, { childList: true, subtree: true })
  varrer()

  const clique = e => {
    const o = e.target.closest?.('.ms-opcoes')
    if (o) { o.setAttribute('aria-expanded', o.closest('.card-controls').classList.toggle('is-aberto')); return }
    const b = e.target.closest?.('.ms-acoes button')
    if (!b) return
    const card = b.closest('.card')
    if (b.dataset.acao === 'estrela') {
      const ficha = fichaDe(card)
      if (!ficha) return
      if (aberto) fechar() // na página inicial o cartão some ao ser tirado
      alternarFavorito(ficha)
      if (!b.isConnected) return
      const sim = favorito(ficha)
      marcarEstrela(b, sim)
      avisar(b, sim ? 'Em Meus gráficos' : 'Tirado de Meus gráficos')
    } else if (b.dataset.acao === 'lapis') { const id = nomeNotas(card); if (verNotas().graf === id) fecharLapis(); else { abrirLapis(id); mostrarGrafico(card) } }
    else if (b.dataset.acao === 'copiar') copiar(card, b)
    else if (b.dataset.acao === 'numeros') abrirNumeros(card)
    else if (b.dataset.acao === 'abrir') abrir(card)
    else if (b.dataset.acao === 'fechar') fechar()
  }
  // clique fora do cartão aberto
  const fora = e => {
    if (!aberto || e.target !== aberto.card) return
    const r = aberto.card.getBoundingClientRect()
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) fechar()
  }
  const tecla = e => {
    if (!aberto) return
    if (e.key === 'Escape') { e.preventDefault(); fechar() }
    if (e.key !== 'Tab') return
    const f = [...aberto.card.querySelectorAll('button, a[href], input, select, textarea, [tabindex]')].filter(x => x.tabIndex >= 0 && !x.disabled && x.offsetParent && !x.closest('.ms-tinta'))
    const i = f.indexOf(document.activeElement), vai = e.shiftKey ? (i <= 0 ? f.length - 1 : -1) : (i === f.length - 1 || i < 0 ? 0 : -1)
    if (vai >= 0) { e.preventDefault(); f[vai]?.focus() }
  }
  let prazo
  const tamanho = () => { if (aberto) { clearTimeout(prazo); prazo = setTimeout(ajustarCheio, 80) } }
  const semNotas = ouvirNotas(() => document.querySelectorAll('.ms-acoes [data-acao=lapis]').forEach(marcarLapis))
  document.addEventListener('click', clique)
  document.addEventListener('pointerdown', fora)
  document.addEventListener('keydown', tecla)
  window.addEventListener('resize', tamanho)
  return () => {
    if (aberto) limpar()
    olho.disconnect()
    semNotas()
    cancelAnimationFrame(quadro)
    clearTimeout(prazo)
    document.removeEventListener('click', clique)
    document.removeEventListener('pointerdown', fora)
    document.removeEventListener('keydown', tecla)
    window.removeEventListener('resize', tamanho)
  }
}

// O cursor chegou no botão de copiar: já busca as fontes e o logo, para o clique sair na hora
document.addEventListener('pointerover', e => { if (e.target.closest?.('[data-acao=copiar]')) { buscarFontes(); buscarLogo() } }, { passive: true })
