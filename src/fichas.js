// Ficha de cada gráfico: frequência e forma de cálculo, conferidas nas fórmulas das
// planilhas e no código da coleta em 25/12/2026. Mudou a conta na planilha, mude aqui.
// A origem e a última data vêm de data-status.js e do /api/status.
//   f  frequência do que está no gráfico
//   c  como é calculado; função quando depende da série escolhida (lê a linha da fonte)
//   s  fontes, só quando o gráfico não está em CARD_SOURCES
const DIARIA = 'Diária. Dia sem pregão repete o último preço'
const MENSAL = 'Mensal'
const PURO = 'Sem conta: é o preço publicado pela fonte'
const FUTUROS = 'Três fotos da curva: hoje, 1 semana atrás e 1 mês atrás'
const CURVA = 'Preço atual de cada contrato, na ordem do vencimento'
const PE = 'Preço dividido pelo lucro que os analistas esperam para os próximos 12 meses (BEst P/E)'
const BASE100 = 'Cada ação vira 100 no início do período escolhido. Mudar o período muda a base'
const LDP = 'Projeções do relatório mensal Livestock, Dairy, and Poultry Outlook. Cada edição fica guardada, para comparar as revisões'
const SECEX_VOL = 'Peso líquido exportado no mês, em mil toneladas'

export const FICHAS = {
  // Beef BR
  'card-carne-mi': { f: DIARIA, c: 'Preço da carcaça em R$/kg, como a fonte publica' },
  'card-carne-me': { f: MENSAL, c: 'Preço médio de exportação em US$/kg vezes o câmbio do mês. O mês mais recente pode vir da balança comercial preliminar e ser revisado' },
  'card-cattle': { f: DIARIA, c: PURO },
  'card-spread-mi': { f: DIARIA, c: 'Carne no mercado interno (R$/kg) menos o boi gordo dividido por 15, para passar de arroba a quilo' },
  'card-spread-me': { f: MENSAL, c: 'Carne exportada (R$/kg) menos a média do boi gordo no mês dividida por 15' },
  'card-abates': { f: 'Mensal. O IBGE divulga por trimestre', c: 'Cabeças abatidas. SIDRA é a pesquisa do IBGE; SIF conta só os frigoríficos com inspeção federal' },
  'card-ciclo': { f: MENSAL, c: 'Fêmeas divididas pelo total abatido no SIF. A linha MM12 é a média dos últimos 12 meses', s: ['col:beefbr_sif'] },
  'card-femeas': { f: MENSAL, c: 'Fêmeas divididas pelo total abatido no SIF' },
  // Beef US
  'us-edgebeef': { f: DIARIA, c: 'Sem conta: margem publicada pela fonte, em US$ por 100 libras' },
  'us-ciclo': { f: MENSAL, c: 'Fêmeas: vacas e novilhas divididas pelo abate total. Boi/Bezerro: preço do boi (CATLLSPT) dividido pelo do bezerro (USDA), em média de 12 meses' },
  'us-production': { f: 'Trimestral, revisada todo mês', c: LDP },
  'us-annual': { f: 'Anual, revisada todo mês', c: LDP },
  // Frango BR
  'card-frango-mi': { f: DIARIA, c: PURO },
  'card-frango-me': { f: MENSAL, c: 'Preço médio de exportação convertido para R$/kg pelo câmbio do mês. O mês mais recente pode vir da balança preliminar e ser revisado' },
  'card-porco-mi': { f: DIARIA, c: PURO },
  'card-feed-grain': { f: DIARIA, c: 'Custo da ração por quilo de frango: 3 kg de ração, com 2/3 de milho (BAINCORN) e 1/3 de soja (BASMSBPA). O valor de cada dia usa os grãos de 60 dias antes' },
  'card-spread-mi-frango': { f: DIARIA, c: 'Frango no mercado interno menos o Feed Grain, que usa os grãos de 60 dias antes' },
  'card-spread-me-frango': { f: MENSAL, c: 'Frango exportado (R$/kg) menos o Feed Grain de 2 meses antes' },
  'card-abates-frango': { f: 'Mensal. O IBGE divulga por trimestre', c: 'Cabeças abatidas. SIDRA é a pesquisa do IBGE; SIF conta só os frigoríficos com inspeção federal' },
  'card-chick-placed': { f: MENSAL, c: 'Sem conta: pintos alojados informados pela APINCO e preenchidos à mão' },
  'card-ipca-processados': { f: MENSAL, c: 'Seis itens do IPCA acumulados em índice e somados com pesos: linguiça 52,3%, presunto 15,8%, margarina 14,9%, mortadela 8,4%, salsicha 7,2% e salame 1,4%' },
  'card-growth-px': { f: 'Bimestral', c: 'Variação do preço contra o mesmo bimestre do ano anterior. Preenchida à mão' },
  'card-growth-vol': { f: 'Bimestral', c: 'Variação do volume contra o mesmo bimestre do ano anterior. Preenchida à mão' },
  // Frango US
  'us-frango-price': { f: DIARIA, c: t => /CHIC/.test(t) ? 'Preço do corte em Chicago, convertido de centavos por libra para US$/kg' : 'Proxy XPG: 41% peito sem osso, 48% coxa e sobrecoxa e 11% asa, convertidos de centavos por libra para US$/kg' },
  'us-feed-grain': { f: DIARIA, c: '65% milho e 35% soja, em US$/kg, vezes 1,9 (quilos de ração por quilo de frango)' },
  'us-spread': { f: DIARIA, c: 'Proxy XPG menos o Feed Grain do mesmo dia' },
  'us-poultry-beef': { f: DIARIA, c: 'Proxy XPG dividido pelo preço da carne bovina no atacado (BOXBBC9V). A planilha converte a carne de 100 libras para quilo com o divisor 50,8' },
  'us-usda-price': { f: MENSAL, c: 'Sem conta: índice do USDA, com 100 na média de 1998 a 2000' },
  'us-usda-feed': { f: MENSAL, c: 'Sem conta: custo da ração por libra de frango vivo, em índice do USDA com 100 na média de 1998 a 2000' },
  'us-usda-spread': { f: MENSAL, c: 'Preço no atacado menos o custo da ração, calculado pelo próprio USDA em índice' },
  'us-national-composite': { f: 'Mensal ou semanal, conforme o botão', c: 'Preço médio do frango inteiro. Enquanto o USDA não fecha o mês, vale a média das semanas já publicadas' },
  'us-price-comparison': { f: MENSAL, c: 'As três medidas em US$/kg. O Proxy XPG entra pela média do mês' },
  'us-broiler-production': { f: 'Trimestral, revisada todo mês', c: LDP },
  'us-broiler-annual': { f: 'Anual, revisada todo mês', c: LDP },
  'us-plantel-matrizes': { f: MENSAL, c: 'Sem conta: galinhas matrizes no país, em mil cabeças' },
  'us-produtividade-matrizes': { f: MENSAL, c: 'Sem conta: ovos por 100 matrizes no mês' },
  'us-ovos-quebrados': { f: MENSAL, c: 'Parte dos ovos botados (plantel vezes produtividade) que não chegou às incubadoras' },
  'us-ovos-incubados': { f: 'Mensal, a partir de dado semanal', c: 'Soma do mês, com cada semana repartida pelos seus dias' },
  'us-hatchability': { f: 'Mensal, a partir de dado semanal', c: 'Média do mês da taxa de eclosão' },
  'us-chicks-placed': { f: 'Mensal, a partir de dado semanal', c: 'Soma do mês, com cada semana repartida pelos seus dias' },
  'us-mortality': { f: MENSAL, c: 'Pintos alojados menos frangos abatidos no mês, dividido pelos alojados do mês anterior' },
  'us-abates-frango': { f: 'Mensal, a partir de dado semanal', c: 'Soma do mês, com cada semana repartida pelos seus dias' },
  'us-peso-medio': { f: 'Mensal, a partir de dado semanal', c: 'Média do mês do peso vivo no abate, em libras' },
  'us-producao': { f: MENSAL, c: 'Frangos abatidos no mês vezes o peso médio em quilos' },
  // Macro
  'card-macro-cdi': { f: 'Mensal. A cada mês entra uma edição nova', c: 'Realizado: média do mês da taxa diária BZDIOVRA mais 0,10 ponto. Projeção: a curva da edição, também com 0,10 ponto' },
  // WEG
  'card-weg-peers': { f: DIARIA, c: `Preços convertidos para dólar. ${BASE100}` },
  'card-weg-peers-pe': { f: DIARIA, c: PE },
  'card-weg-transformadores': { f: MENSAL, c: 'Índice de preços ao produtor dos EUA (série PCU335311335311), refeito para 100 no início do período escolhido' },
  'card-weg-transformadores-exportacoes': { f: MENSAL, c: 'Valor exportado (FOB) em mil dólares, por tipo de produto e estado' },
  'card-weg-eie-exportacoes': { f: MENSAL, c: 'Valor exportado (FOB) em mil dólares, por tipo de produto e estado' },
  'card-weg-transformadores-preco-secex': { f: MENSAL, c: 'Preço médio por unidade exportada do produto 850423, no Brasil todo' },
  'card-weg-transformadores-volume-unitario': { f: MENSAL, c: 'Valor exportado do produto 850423 dividido pelo preço por unidade' },
  // Rental
  'card-rental-car-prices': { f: MENSAL, c: 'Variações mensais do IPCA acumuladas. O novo começa em 100 e o usado em 80, no fim de 2001. O usado soma 0,2 ponto por mês, o ajuste da XP. Spread: usado dividido pelo novo, menos 1' },
  'card-rental-peers': { f: DIARIA, c: BASE100 },
  'card-rental-peers-pe': { f: DIARIA, c: PE },
  // Transportes
  'card-transport-freights': { f: 'Semanal', c: 'Sem conta: preço do frete de grãos por rota, em R$ por tonelada. Semana sem cotação fica em branco' },
  'card-transport-soy-volume': { f: MENSAL, c: SECEX_VOL },
  'card-transport-soy-mt-volume': { f: MENSAL, c: `${SECEX_VOL}. Só Mato Grosso` },
  'card-transport-corn-volume': { f: MENSAL, c: SECEX_VOL },
  'card-transport-corn-mt-volume': { f: MENSAL, c: `${SECEX_VOL}. Só Mato Grosso` },
  // Agro
  'card-agro-cotton-price': { f: DIARIA, c: 'Primeiro contrato futuro em Nova York e preço à vista em Barreiras, na mesma unidade' },
  'card-agro-cotton-discount': { f: DIARIA, c: 'Barreiras menos Nova York. Em %, a diferença dividida pelo preço de Nova York' },
  'card-agro-cotton-futures': { f: FUTUROS, c: CURVA },
  'card-agro-cotton-dollar-futures': { f: FUTUROS, c: CURVA },
  'card-agro-soy-price': { f: DIARIA, c: 'Primeiro contrato futuro em Chicago e preços à vista em Paranaguá e Sorriso. 1 saca equivale a 2,2046 bushels' },
  'card-agro-soy-discount': { f: DIARIA, c: 'Paranaguá menos Chicago. Em %, a diferença dividida pelo preço de Chicago' },
  'card-agro-soy-futures': { f: FUTUROS, c: CURVA },
  'card-agro-soy-dollar-futures': { f: FUTUROS, c: CURVA },
  'card-agro-corn-price': { f: DIARIA, c: 'Primeiro contrato futuro em Chicago e preços à vista em Campinas e Sorriso, na mesma unidade' },
  'card-agro-corn-discount': { f: DIARIA, c: 'Campinas menos Chicago. Em %, a diferença dividida pelo preço de Chicago' },
  'card-agro-corn-futures': { f: FUTUROS, c: CURVA },
  'card-agro-corn-dollar-futures': { f: FUTUROS, c: CURVA },
  // Software
  'card-software-peers': { f: DIARIA, c: `Preços na moeda de cada bolsa. ${BASE100}` },
  'card-software-peers-pe': { f: DIARIA, c: PE },
  // Tupy
  'card-tupy-net-orders': { f: MENSAL, c: 'Pedidos novos menos cancelamentos, caminhões Classe 8' },
  'card-tupy-builds': { f: MENSAL, c: 'Sem conta: caminhões Classe 8 produzidos no mês' },
  'card-tupy-book-to-bill': { f: MENSAL, c: 'Pedidos líquidos divididos pela produção do mês, com médias de 3 e 12 meses. Acima de 1, entram mais pedidos do que saem caminhões' },
  'card-tupy-backlog': { f: MENSAL, c: 'Carteira de pedidos dividida pela produção média mensal de todo o histórico, desde 1982' },
  'card-tupy-inventory': { f: MENSAL, c: 'Estoque dividido pela venda média dos últimos 12 meses' },
  'card-tupy-truck-cycle': { f: MENSAL, c: 'Somas de 12 meses. Os pedidos líquidos aparecem 6 meses à frente e a produção 1 mês à frente. Cancelamento: cancelados divididos pelos pedidos novos' },
  'card-tupy-freight': { f: 'Semanal', c: 'Frete bruto por milha (WKDTVNRT) menos o diesel por milha (TRUCCHAR)' },
}

// Página pública de onde a coleta lê cada fonte
const ERS = 'https://www.ers.usda.gov/publications?series=LDPM', NASS = 'https://quickstats.nass.usda.gov/', COMEX = 'https://comexstat.mdic.gov.br/'
const sidra = n => `https://sidra.ibge.gov.br/tabela/${n}`
const SIF = 'https://dados.agricultura.gov.br/dataset/062166e3-b515-4274-8e7d-68aadd64b820'
export const PAGINAS = {
  'col:beefbr_px_exp': COMEX, 'col:beefbr_sif': SIF, 'col:beefbr_sidra': sidra(1092),
  'col:beefus_abates': 'https://www.ers.usda.gov/data-products/livestock-and-meat-domestic-data', 'col:beefus_bezerro': NASS, 'col:beefus_ldp': ERS,
  'col:frangobr_px_exp': COMEX, 'col:frangobr_sif': SIF, 'col:frangobr_sidra': sidra(1094), 'col:frangobr_ipca': sidra(7060),
  'col:frangous_usda': 'https://www.ers.usda.gov/data-products/livestock-and-meat-domestic-data',
  'col:frangous_nc_px': 'https://www.ers.usda.gov/data-products/livestock-and-meat-domestic-data', 'col:frangous_nc': 'https://mymarketnews.ams.usda.gov/viewReport/3646',
  'col:frangous_ldp': ERS, 'col:frangous_plantel': NASS, 'col:frangous_lay': NASS, 'col:frangous_hatched': NASS,
  'col:weg_secex_tr': COMEX, 'col:weg_secex_mot': COMEX, 'col:weg_ppi': 'https://fred.stlouisfed.org/series/PCU335311335311',
  'col:rental_ipca': sidra(7060), 'col:transp_secex': COMEX, 'col:transp_imea': 'https://portal.imea.com.br',
}
