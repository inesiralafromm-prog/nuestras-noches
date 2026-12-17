// Un ícono por alimento, para reconocerlos de un vistazo.
const BY_ID: Record<string, string> = {
  zapallo: '🎃', calabacin: '🎃', boniato: '🍠', papa: '🥔', mandioca: '🥔', zanahoria: '🥕', zapallito: '🥒', zucchini: '🥒',
  brocoli: '🥦', coliflor: '🥦', espinaca: '🥬', acelga: '🥬', remolacha: '🫜', tomate: '🍅', berenjena: '🍆', choclo: '🌽',
  arvejas: '🫛', chauchas: '🫛', banana: '🍌', manzana: '🍎', pera: '🍐', durazno: '🍑', pelon: '🍑', ciruela: '🍑', frutilla: '🍓',
  arandanos: '🫐', uva: '🍇', kiwi: '🥝', melon: '🍈', sandia: '🍉', palta: '🥑', mandarina: '🍊', naranja: '🍊',
  avena: '🥣', arroz: '🍚', polenta: '🌽', semola: '🥣', fideos: '🍝', quinoa: '🌾', tapioca: '🥣', pan: '🍞',
  lentejas: '🫘', garbanzos: '🫘', porotos: '🫘', 'carne-vacuna': '🥩', 'carne-picada': '🥩', pollo: '🍗', cordero: '🍖',
  cerdo: '🍖', 'higado-vacuno': '🥩', 'higado-pollo': '🍗', rinon: '🥩', 'corazon-pollo': '🍗', merluza: '🐟', palometa: '🐟',
  salmon: '🐟', 'atun-fresco': '🐟', huevo: '🥚', 'yogur-natural': '🥛', queso: '🧀', ricota: '🧀', 'leche-vaca': '🥛',
  'aceite-canola': '🫒', 'aceite-soja': '🫒', 'pasta-mani': '🥜', nueces: '🌰', almendras: '🌰', tahini: '🫙',
};
const BY_GROUP: Record<string, string> = { verduras: '🥕', frutas: '🍎', cereales: '🥣', legumbres: '🫘', carnes: '🥩', pescados: '🐟', huevo: '🥚', lacteos: '🥛', grasas: '🫒', 'frutos secos y semillas': '🥜' };
export const emoji = (f: { id: string; group: string } | undefined) => (f ? BY_ID[f.id] || BY_GROUP[f.group] || '🍽️' : '🍽️');
