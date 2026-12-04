const normalize = value => (value || '')
  .toLowerCase()
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/\s+/g, ' ')
  .trim()

const DATASET_LABELS = {
  beef_br: 'Beef BR', beef_us: 'Beef US',
  poultry_br: 'Poultry BR', poultry_us: 'Poultry US',
  macro: 'Macro', weg: 'WEG', rental: 'Rental', transportes: 'Transportes',
  agro: 'Agro', software: 'Software', tupy: 'Tupy',
}

const TAB_LABELS = {
  precos: 'Preços & Spreads', abates: 'Produção',
  ipca: 'Processados', producao: 'Produção',
  graos: 'Grãos', fretes: 'Fretes',
  soja: 'Soja', milho: 'Milho', algodao: 'Algodão',
  transformadores: 'Transformadores', eie: 'EIE', peers: 'Peers', eua: 'EUA',
}

const DATASET_KEYWORDS = {
  beef_br: 'beef boi carne gado bovino brasil br',
  beef_us: 'beef boi carne gado bovino eua usa us estados unidos america',
  poultry_br: 'poultry frango chicken aves ave brasil br',
  poultry_us: 'poultry frango chicken aves ave eua usa us estados unidos america',
  macro: 'macro cenario',
  weg: 'weg capital goods bens de capital industria equipamentos transformadores motores',
  rental: 'rental locadoras carros automoveis veiculos pesados peers mobilidade',
  transportes: 'transportes logistica frete fretes graos soja milho exportacao secex',
  agro: 'agro agricultura agronegocio commodities agricolas soja milho algodao cotton soybean corn',
  software: 'software erp tecnologia ti totvs sap sage oracle salesforce adobe microsoft igv soxx peers',
  tupy: 'tupy tupy3 capital goods caminhoes caminhao trucks classe 8 class 8 act eua fundicao blocos',
}

const RAW_ITEMS = [
  ['beef_br','precos',null,'Beef BR · Preços & Spreads','preco precos spread'],
  ['beef_br','abates',null,'Beef BR · Produção','producao abate abates ciclo femeas slaughter'],
  ['beef_us',null,null,'Beef US','producao abate edgebeef ciclo forecast preco'],
  ['poultry_br','precos',null,'Poultry BR · Preços & Spreads','preco precos spread'],
  ['poultry_br','abates',null,'Poultry BR · Produção','producao abate abates pintos chick'],
  ['poultry_br','ipca',null,'Poultry BR · Processados','processados ipca growth nielsen industrializados inflacao'],
  ['poultry_us','precos',null,'Poultry US · Preços & Spreads','preco precos spread'],
  ['poultry_us','producao',null,'Poultry US · Produção','producao production broiler matrizes ovos pintos'],
  ['macro',null,null,'Macro · CDI','cdi selic juros taxa banco central bcb cenario macro'],
  ['weg',null,null,'WEG','capital goods bens de capital industria equipamentos transformadores motores peers'],
  ['weg','transformadores',null,'WEG · Transformadores','transformador transformadores transformer ppi secex exportacao'],
  ['weg','eie',null,'WEG · EIE','eie motores automacao exportacao exportacoes secex sh6 brasil santa catarina sc'],
  ['tupy','eua',null,'Tupy · EUA','caminhoes caminhao trucks classe 8 act eua pedidos'],
  ['tupy','eua','card-tupy-freight','Tupy · Frete Linehaul','frete spot van dat wkdtvnrt trucchar diesel linehaul eua caminhoes'],
  ['tupy','eua','card-tupy-builds','Tupy · Builds','builds producao caminhoes classe 8 act sazonal historico anual'],
  ['tupy','eua','card-tupy-book-to-bill','Tupy · Book-to-Bill','book to bill pedidos producao razao mm3m mm12m caminhoes act'],
  ['tupy','eua','card-tupy-backlog','Tupy · Backlog','backlog carteira pedidos builds caminhoes act'],
  ['tupy','eua','card-tupy-inventory','Tupy · Inventory','inventory estoque vendas sales inventory sales caminhoes act'],
  ['tupy','eua','card-tupy-truck-cycle','Tupy · Projeção do Ciclo do Caminhão','ciclo caminhao projecao ltm net orders builds sales cancelamento act'],
  ['tupy','eua','card-tupy-net-orders','Tupy · Net Orders','net orders pedidos liquidos caminhoes classe 8 act sazonal historico anual ciclo epa frete'],
  ['rental','precos',null,'Rental · Carros','rental carros automoveis veiculos precos spreads'],
  ['rental','precos','card-rental-car-prices','Preços e Spreads · Carros','automovel novo usado spread preco indice'],
  ['rental','peers','card-rental-peers','Peers · Comparação de Preço','localiza movida vamos rent3 movi3 vamo3 cotacao preco base 100'],
  ['rental','peers','card-rental-peers-pe','Peers · Comparação de P/E','localiza movida vamos rent3 movi3 vamo3 pe price earnings multiplo'],
  ['software','peers',null,'Software · Peers','software erp non-erp totvs sap sage oracle salesforce adobe microsoft igv soxx tots3'],
  ['software','peers','card-software-peers','Peers · Comparação de Preço','totvs tots3 sap sage sge oracle salesforce adobe microsoft igv soxx indice software semicondutores cotacao preco base 100 erp non-erp'],
  ['software','peers','card-software-peers-pe','Peers · Comparação de P/E','totvs tots3 sap sage oracle salesforce adobe microsoft pe price earnings multiplo forward erp non-erp'],
  ['transportes','fretes',null,'Transportes · Fretes','frete fretes logistica imea mato grosso santos sorriso rondonopolis'],
  ['transportes','fretes','card-transport-freights','Preços de Frete','frete fretes rota rotas sorriso santos rondonopolis rs ton'],
  ['transportes','graos',null,'Transportes · Grãos','soja milho exportacao secex volume'],
  ['transportes','graos','card-transport-soy-volume','Exportação Soja','soja volume exportado exportacao 1000 toneladas'],
  ['transportes','graos','card-transport-soy-mt-volume','Exportação Soja · MT','soja mato grosso mt volume exportado exportacao 1000 toneladas'],
  ['transportes','graos','card-transport-corn-volume','Exportação Milho','milho volume exportado exportacao 1000 toneladas'],
  ['transportes','graos','card-transport-corn-mt-volume','Exportação Milho · MT','milho mato grosso mt volume exportado exportacao 1000 toneladas'],
  ['agro','soja',null,'Agro · Soja','soja soybean cbot paranagua sorriso preco desconto'],
  ['agro','soja','card-agro-soy-price','Preço da Soja','soja soybean cbot paranagua sorriso basmsbpa basmsbso preco diario usd brl bushel saca'],
  ['agro','soja','card-agro-soy-discount','Desconto da Soja','soja soybean desconto discount basis paranagua cbot nominal percentual sazonal continuo'],
  ['agro','soja','card-agro-soy-futures','Futuros da Soja','soja soybean futuros futures curva contratos vencimento curve'],
  ['agro','algodao','card-agro-cotton-futures','Futuros do Algodão','algodao cotton futuros futures curva contratos vencimento curve'],
  ['agro','soja','card-agro-soy-dollar-futures','Futuros do Dólar · Soja','dolar usd brl cambio futuros futures curva contratos vencimento'],
  ['agro','algodao','card-agro-cotton-dollar-futures','Futuros do Dólar · Algodão','dolar usd brl cambio futuros futures curva contratos vencimento'],
  ['agro','milho',null,'Agro · Milho','milho corn cbot campinas sorriso preco desconto'],
  ['agro','milho','card-agro-corn-price','Preço do Milho','milho corn cbot campinas sorriso baincorn bacnsorr preco diario usd brl bushel saca'],
  ['agro','milho','card-agro-corn-discount','Desconto do Milho','milho corn desconto discount basis campinas cbot nominal percentual sazonal continuo'],
  ['agro','milho','card-agro-corn-futures','Futuros do Milho','milho corn futuros futures curva contratos vencimento curve'],
  ['agro','milho','card-agro-corn-dollar-futures','Futuros do Dólar · Milho','dolar usd brl cambio futuros futures curva contratos vencimento'],
  ['agro','algodao',null,'Agro · Algodão','algodao cotton cbot barreiras preco desconto'],
  ['agro','algodao','card-agro-cotton-price','Preço do Algodão','algodao cotton cbot barreiras ct1 bacrbarr preco diario usd brl pluma'],
  ['agro','algodao','card-agro-cotton-discount','Desconto do Algodão','algodao cotton desconto discount basis barreiras cbot nominal percentual sazonal continuo'],
  ['weg','transformadores','card-weg-transformadores','Preço de Transformadores','transformador transformadores transformer ppi electric power specialty manufacturing'],
  ['weg','transformadores','card-weg-transformadores-preco-secex','Preço Transformadores - SECEX','transformador transformadores preco secex us unid'],
  ['weg','transformadores','card-weg-transformadores-volume-unitario','Volume Unitário Transformadores - SECEX','transformador transformadores volume unitario unidades secex'],
  ['weg','transformadores','card-weg-transformadores-exportacoes','Exportações de Transformadores','transformador transformadores exportacao exportacoes secex sh6 brasil santa catarina sc'],
  ['weg','eie','card-weg-eie-exportacoes','Exportações EIE','eie motores automacao exportacao exportacoes secex sh6 brasil santa catarina sc'],
  ['weg','peers','card-weg-peers','Peers · Comparação de Preço','peers cotacao preco price weg abb nidec regal rexnord eaton siemens schneider ge vernova hitachi hyosung eie gtd'],
  ['weg','peers','card-weg-peers-pe','Peers · Comparação de P/E','peers pe price earnings valuation multiplo weg abb nidec regal rexnord eaton siemens schneider ge vernova hitachi hyosung eie gtd'],
  ['beef_br','precos','card-carne-mi','Preço Carne · Mercado Interno','carne mercado interno mi domestic price'],
  ['beef_br','precos','card-carne-me','Preço Carne · Mercado Externo','carne mercado externo me exportacao export'],
  ['beef_br','precos','card-cattle','Preço Boi Gordo','boi gordo arroba cattle live bacaindx'],
  ['beef_br','precos','card-spread-mi','Spread MI','spread mercado interno mi'],
  ['beef_br','precos','card-spread-me','Spread ME','spread mercado externo me'],
  ['beef_br','abates','card-abates','Abates Totais','abate abates totais slaughter cabecas sidra sif'],
  ['beef_br','abates','card-ciclo','Ciclo do Boi','ciclo femeas boi bezerro cattle cycle'],
  ['beef_us',null,'us-edgebeef','EdgeBeef','edgebeef edge margem frigorifico margin packer'],
  ['beef_us',null,'us-ciclo','Ciclo do Boi','ciclo femeas boi bezerro cattle cycle'],
  ['beef_us',null,'us-production','Revisão de Forecast','producao forecast revisao usda trimestral quarterly'],
  ['beef_us',null,'us-annual','Revisão de Forecast · Anual','producao forecast anual annual usda'],
  ['poultry_br','precos','card-frango-mi','Preço Frango · Mercado Interno','frango mercado interno mi'],
  ['poultry_br','precos','card-frango-me','Preço Frango · Mercado Externo','frango mercado externo me exportacao secex'],
  ['poultry_br','precos','card-feed-grain','Feed Grain','feed grain racao milho soja corn soybean custo'],
  ['poultry_br','precos','card-porco-mi','Preço Porco · Mercado Interno','porco suino suinos carne suina pork hog swine mercado interno preco'],
  ['poultry_br','precos','card-spread-mi-frango','Spread MI','spread mercado interno mi'],
  ['poultry_br','precos','card-spread-me-frango','Spread ME','spread mercado externo me'],
  ['poultry_br','abates','card-abates-frango','Abates de Frango','abate abates slaughter sidra sif'],
  ['poultry_br','abates','card-chick-placed','Chick Placed','chick placed pintos alojados apinco'],
  ['poultry_br','ipca','card-ipca-processados','IPCA Processados','ipca processados industrializados inflacao'],
  ['poultry_br','ipca','card-growth-px','Growth Like-for-Like Pricing','growth pricing preco nielsen brf seara'],
  ['poultry_br','ipca','card-growth-vol','Growth Volume','growth volume nielsen brf seara'],
  ['poultry_us','precos','us-frango-price','Preço Frango','frango preco price'],
  ['poultry_us','precos','us-feed-grain','Feed Grain','feed grain racao milho soja corn soybean custo'],
  ['poultry_us','precos','us-spread','Spread · Frango - Ração','spread frango racao feed'],
  ['poultry_us','precos','us-poultry-beef','Poultry / Beef','poultry beef ratio razao frango boi'],
  ['poultry_us','precos','us-national-composite','National Composite','national composite whole bird wogs atacado wholesale'],
  ['poultry_us','precos','us-usda-price','Broilers · Preço','broilers preco price usda'],
  ['poultry_us','precos','us-usda-feed','Broilers · Feed Costs','broilers feed costs racao usda'],
  ['poultry_us','precos','us-usda-spread','Broilers · Spread','broilers spread usda'],
  ['poultry_us','producao','us-broiler-production','Revisão de Forecast','producao forecast broiler usda trimestral'],
  ['poultry_us','producao','us-broiler-annual','Revisão de Forecast · Anual','producao forecast anual broiler usda'],
  ['poultry_us','producao','us-plantel-matrizes','Plantel de Matrizes','plantel matrizes breeder hatching layers'],
  ['poultry_us','producao','us-produtividade-matrizes','Produtividade das Matrizes','produtividade matrizes eggs per layer'],
  ['poultry_us','producao','us-ovos-incubados','Ovos Incubados','ovos incubados eggs set incubacao'],
  ['poultry_us','producao','us-ovos-quebrados','Ovos Quebrados','ovos quebrados eggs broken'],
  ['poultry_us','producao','us-hatchability','Hatchability','hatchability eclodibilidade eclosao'],
  ['poultry_us','producao','us-chicks-placed','Chicks Placed','chicks placed pintos alojados'],
  ['poultry_us','producao','us-mortality','Mortality','mortality mortalidade'],
  ['poultry_us','producao','us-abates-frango','Abates de Frango','abate abates slaughter'],
  ['poultry_us','producao','us-peso-medio','Peso Médio','peso medio average weight'],
  ['poultry_us','producao','us-producao','Produção de Frango','producao production output'],
]

const INDEX = RAW_ITEMS.map(([dataset, tab, cardId, label, keywords]) => {
  const breadcrumb = DATASET_LABELS[dataset] + (tab && TAB_LABELS[tab] ? ` · ${TAB_LABELS[tab]}` : '')
  return {
    dataset, tab, cardId, label, breadcrumb,
    _text: normalize(`${label} ${breadcrumb} ${keywords} ${DATASET_KEYWORDS[dataset]}`),
  }
})

export function searchDestinations(query) {
  const tokens = normalize(query).split(' ').filter(Boolean)
  if (!tokens.length) return []
  return INDEX.map(item => {
    let score = item.cardId ? 0 : 1.2
    for (const token of tokens) {
      const index = item._text.indexOf(token)
      if (index < 0) return null
      score += (item._text.startsWith(token) ? 3 : 1) + Math.max(0, 4 - index / 12)
    }
    return { item, score }
  }).filter(Boolean).sort((a, b) => b.score - a.score).map(result => result.item)
}

export function dashboardPathForDataset(dataset) {
  if (dataset === 'macro') return '/macro'
  if (dataset === 'weg' || dataset === 'tupy') return '/capitalgoods'
  if (dataset === 'rental') return '/rental'
  if (dataset === 'transportes') return '/transportes'
  if (dataset === 'agro') return '/agro'
  if (dataset === 'software') return '/software'
  return '/proteinas'
}
