// Tamanho do desenho (viewBox) dos gráficos de largura fixa.
// No celular o desenho fica mais estreito e alto, para que eixos e rótulos
// continuem legíveis em vez de encolher junto com a tela.
export const CONSULTA_CELULAR = '(max-width: 719px)'

export const telaCelular = () => window.matchMedia(CONSULTA_CELULAR).matches

// Em "Meus gráficos" (página inicial) os cartões são estreitos como no celular
let compacto = false
export const definirCompacto = v => { compacto = v }
export const ehCelular = () => compacto || telaCelular()

export function tamanhoGrafico(altura = 260) {
  return ehCelular()
    ? { W: 520, H: Math.round(Math.max(330, altura * 1.15)) }
    : { W: 1000, H: altura }
}

// Tira marcas do eixo quando elas não cabem lado a lado. Mantém sempre a última.
// `espaco` é o comprimento do eixo e `minimo`, quanto cada rótulo ocupa.
export function rarear(marcas, espaco, minimo) {
  const passo = Math.max(1, Math.ceil(minimo * marcas.length / espaco))
  return marcas.filter((_, i) => (marcas.length - 1 - i) % passo === 0)
}
