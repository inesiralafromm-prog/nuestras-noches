// Alimentación complementaria (6 a 24 meses).
// Contenido basado en: Guía de alimentación complementaria del MSP (Uruguay),
// OMS (guía 2023 y nota descriptiva), AAP/HealthyChildren.org, CDC y NHS.
// Las fuentes completas están en FOOD_SOURCES y en cada guía.
// Es información general: no reemplaza la consulta con el pediatra.

export type FoodGroup =
  | 'verduras'
  | 'frutas'
  | 'cereales'
  | 'legumbres'
  | 'carnes'
  | 'pescados'
  | 'huevo'
  | 'lacteos'
  | 'grasas'
  | 'frutos secos y semillas';

export type Food = {
  id: string;
  name: string;
  group: FoodGroup;
  fromMonths: number;
  iron?: boolean;
  allergen?: string;
  choking?: string;
  prepare: string;
  tip?: string;
};

// ---------- Fuentes ----------

const SRC = {
  msp: {
    label: 'MSP Uruguay: Guía de alimentación complementaria para niños de entre 6 y 24 meses',
    url: 'https://www.gub.uy/ministerio-salud-publica/sites/ministerio-salud-publica/files/documentos/publicaciones/Gu%C3%ADa%20de%20alimentaci%C3%B3n%20complementaria%20para%20ni%C3%B1os%20de%20entre%206%20y%2024%20meses.pdf',
  },
  mspPrograma: {
    label: 'MSP Uruguay: Programa Nacional de la Salud de la Niñez (publicaciones)',
    url: 'https://www.gub.uy/ministerio-salud-publica/comunicacion/publicaciones/programa-nacional-de-la-salud-de-la-ninez',
  },
  who2023: {
    label: 'OMS (2023): Guideline for complementary feeding of infants and young children 6–23 months of age',
    url: 'https://www.who.int/publications/i/item/9789240081864',
  },
  whoResumen: {
    label: 'ENN (Field Exchange 72): resumen de la guía OMS 2023 de alimentación complementaria',
    url: 'https://ennonline.net/fex/72/who-guideline-for-complementary-feeding-of-infants-and-young-children',
  },
  whoFact: {
    label: 'OMS: Infant and young child feeding (nota descriptiva)',
    url: 'https://www.who.int/news-room/fact-sheets/detail/infant-and-young-child-feeding',
  },
  aapSolidos: {
    label: 'AAP / HealthyChildren.org: Starting Solid Foods',
    url: 'https://www.healthychildren.org/English/ages-stages/baby/feeding-nutrition/Pages/Starting-Solid-Foods.aspx',
  },
  aapAlergenos: {
    label: 'AAP / HealthyChildren.org: When to introduce egg, peanut butter and other common food allergens',
    url: 'https://www.healthychildren.org/English/healthy-living/nutrition/Pages/When-to-Introduce-Egg-Peanut-Butter-and-Other-Common-Food-Allergens-to-Your-Baby-Food-Allergy-Prevention-Tips.aspx',
  },
  aapAtragantamiento: {
    label: 'AAP / HealthyChildren.org: Choking Prevention',
    url: 'https://www.healthychildren.org/English/health-issues/injuries-emergencies/Pages/Choking-Prevention.aspx',
  },
  cdcAtragantamiento: {
    label: 'CDC: Choking hazards (infant and toddler nutrition)',
    url: 'https://www.cdc.gov/infant-toddler-nutrition/foods-and-drinks/choking-hazards.html',
  },
  cdcIntroducir: {
    label: 'CDC: When, what, and how to introduce solid foods',
    url: 'https://www.cdc.gov/infant-toddler-nutrition/foods-and-drinks/when-what-and-how-to-introduce-solid-foods.html',
  },
  nhsPrimeros: {
    label: 'NHS: Your baby’s first solid foods',
    url: 'https://www.nhs.uk/baby/weaning-and-feeding/babys-first-solid-foods/',
  },
  nhsEvitar: {
    label: 'NHS: Foods to avoid giving babies and young children',
    url: 'https://www.nhs.uk/baby/weaning-and-feeding/foods-to-avoid-giving-babies-and-young-children/',
  },
  nhsAlergias: {
    label: 'NHS: Food allergies in babies and young children',
    url: 'https://www.nhs.uk/baby/weaning-and-feeding/food-allergies-in-babies-and-young-children/',
  },
  nhsBebidas: {
    label: 'NHS: Drinks and cups for babies and young children',
    url: 'https://www.nhs.uk/baby/weaning-and-feeding/drinks-and-cups-for-babies-and-young-children/',
  },
  nhsArcada: {
    label: 'NHS Start for Life: Choking and gagging on food',
    url: 'https://www.nhs.uk/start-for-life/baby/weaning/safe-weaning/choking-and-gagging-on-food/',
  },
} as const;

// ---------- Alimentos ----------

const CARNE_PREP = 'Bien cocida (hervida, a la plancha o al horno) y después rallada o desmenuzada con tenedor, mezclada en el puré. El MSP sugiere no licuarla ni procesarla.';

export const FOODS: Food[] = [
  // Verduras
  {
    id: 'zapallo',
    name: 'Zapallo',
    group: 'verduras',
    fromMonths: 6,
    prepare: 'Hervido o al vapor hasta que esté bien tierno, en puré espeso.',
    tip: 'Es una base rica para sumar carne rallada y un chorrito de aceite crudo.',
  },
  {
    id: 'calabacin',
    name: 'Calabacín',
    group: 'verduras',
    fromMonths: 6,
    prepare: 'Al vapor o al horno, en puré o en bastones blandos que se aplasten fácil con los dedos.',
  },
  {
    id: 'boniato',
    name: 'Boniato',
    group: 'verduras',
    fromMonths: 6,
    prepare: 'Hervido o al horno, pisado en puré o en bastones blandos del tamaño de su puño.',
  },
  {
    id: 'papa',
    name: 'Papa',
    group: 'verduras',
    fromMonths: 6,
    prepare: 'Hervida y pisada con tenedor; combinala con verduras y carne.',
  },
  {
    id: 'mandioca',
    name: 'Mandioca',
    group: 'verduras',
    fromMonths: 6,
    prepare: 'Pelada y bien hervida hasta que esté muy blanda; sacale la fibra del centro y pisala.',
  },
  {
    id: 'zanahoria',
    name: 'Zanahoria',
    group: 'verduras',
    fromMonths: 6,
    choking: 'Cruda y dura es riesgo de atragantamiento. Ofrecela siempre cocida hasta que esté bien tierna.',
    prepare: 'Hervida o al vapor, en puré o en bastones bien cocidos que se aplasten con los dedos.',
  },
  {
    id: 'zapallito',
    name: 'Zapallito',
    group: 'verduras',
    fromMonths: 6,
    prepare: 'Al vapor o hervido, pisado o en gajos blandos.',
  },
  {
    id: 'zucchini',
    name: 'Zucchini',
    group: 'verduras',
    fromMonths: 6,
    prepare: 'Al vapor o al horno, pisado o en bastones blandos con cáscara para que sea más fácil agarrarlo.',
  },
  {
    id: 'brocoli',
    name: 'Brócoli',
    group: 'verduras',
    fromMonths: 6,
    prepare: 'Al vapor hasta que esté tierno; pisado, o en arbolitos con el tronquito como mango.',
  },
  {
    id: 'coliflor',
    name: 'Coliflor',
    group: 'verduras',
    fromMonths: 6,
    prepare: 'Al vapor bien tierna, pisada o en arbolitos blandos.',
  },
  {
    id: 'espinaca',
    name: 'Espinaca',
    group: 'verduras',
    fromMonths: 6,
    prepare: 'Cocida y mezclada en el puré. El MSP sugiere ofrecerla una vez al día y que sea como máximo la mitad del puré.',
    tip: 'Aunque tiene hierro, se absorbe poco: no la cuentes como fuente principal de hierro.',
  },
  {
    id: 'acelga',
    name: 'Acelga',
    group: 'verduras',
    fromMonths: 6,
    prepare: 'Cocida, picadita y mezclada en el puré.',
    tip: 'Su hierro se absorbe poco; las carnes siguen siendo la mejor fuente.',
  },
  {
    id: 'remolacha',
    name: 'Remolacha',
    group: 'verduras',
    fromMonths: 6,
    prepare: 'Hervida o al horno hasta que esté blanda, pisada o rallada en el puré.',
    tip: 'Puede teñir el pichí y la caca de rojo oscuro: es normal.',
  },
  {
    id: 'tomate',
    name: 'Tomate',
    group: 'verduras',
    fromMonths: 6,
    choking: 'Los tomates cherry enteros son riesgo de atragantamiento: cortalos en cuartos.',
    prepare: 'Pelado y sin semillas, cocido en salsa casera sin sal o maduro y pisado.',
    tip: 'Su vitamina C ayuda a absorber el hierro de lentejas y porotos. Puede dar una leve irritación alrededor de la boca, que en general no es alergia.',
  },
  {
    id: 'berenjena',
    name: 'Berenjena',
    group: 'verduras',
    fromMonths: 6,
    prepare: 'Al horno hasta que esté muy blanda, sin cáscara y pisada.',
  },
  {
    id: 'choclo',
    name: 'Choclo',
    group: 'verduras',
    fromMonths: 6,
    choking: 'Los granos enteros son chiquitos y redondos: ofrecelos pisados o procesados en crema.',
    prepare: 'Desgranado, hervido y pisado o en crema casera sin sal.',
  },
  {
    id: 'arvejas',
    name: 'Arvejas',
    group: 'verduras',
    fromMonths: 6,
    choking: 'Enteras pueden trabarse: aplastalas o hacelas puré.',
    prepare: 'Hervidas hasta que estén blandas y pisadas.',
  },
  {
    id: 'chauchas',
    name: 'Chauchas',
    group: 'verduras',
    fromMonths: 6,
    prepare: 'Hervidas o al vapor bien blandas, pisadas o enteras como bastón blando.',
  },

  // Frutas
  {
    id: 'banana',
    name: 'Banana',
    group: 'frutas',
    fromMonths: 6,
    prepare: 'Madura y pisada, o en un trozo grande para que la agarre con la mano.',
  },
  {
    id: 'manzana',
    name: 'Manzana',
    group: 'frutas',
    fromMonths: 6,
    choking: 'Cruda y en trozos duros es riesgo de atragantamiento. Ofrecela cocida y blanda, o rallada fina.',
    prepare: 'Cocida (al vapor, hervida o al horno) y pisada, o en gajos cocidos blandos.',
  },
  {
    id: 'pera',
    name: 'Pera',
    group: 'frutas',
    fromMonths: 6,
    choking: 'Si no está bien madura puede estar dura: cocinala hasta que se aplaste con los dedos.',
    prepare: 'Bien madura y pisada, o cocida en gajos blandos.',
  },
  {
    id: 'durazno',
    name: 'Durazno',
    group: 'frutas',
    fromMonths: 6,
    prepare: 'Maduro, pelado y pisado. Más adelante, algo pisado y después en trocitos.',
  },
  {
    id: 'pelon',
    name: 'Pelón',
    group: 'frutas',
    fromMonths: 6,
    choking: 'Sacale siempre el carozo.',
    prepare: 'Maduro, pelado, sin carozo y pisado. Más adelante, en trocitos blandos.',
  },
  {
    id: 'ciruela',
    name: 'Ciruela',
    group: 'frutas',
    fromMonths: 6,
    choking: 'Sacale siempre el carozo.',
    prepare: 'Madura, pelada, sin carozo y pisada.',
  },
  {
    id: 'frutilla',
    name: 'Frutilla',
    group: 'frutas',
    fromMonths: 6,
    choking: 'Entera puede ser riesgo: pisala o cortala en trocitos chiquitos.',
    prepare: 'Lavada y pisada, sola o mezclada con yogur natural.',
    tip: 'A veces irrita un poco alrededor de la boca por su acidez; en general no es una reacción alérgica.',
  },
  {
    id: 'arandanos',
    name: 'Arándanos',
    group: 'frutas',
    fromMonths: 6,
    choking: 'Enteros son chiquitos y redondos: aplastalos bien o cortalos en cuartos.',
    prepare: 'Aplastados con tenedor, solos o mezclados con yogur o avena.',
  },
  {
    id: 'uva',
    name: 'Uva',
    group: 'frutas',
    fromMonths: 6,
    choking: 'La uva entera es uno de los alimentos con más riesgo. Sacale las semillas y cortala siempre en cuartos (4 pedacitos).',
    prepare: 'Pelada, sin semillas y en cuartos, o pisada.',
  },
  {
    id: 'kiwi',
    name: 'Kiwi',
    group: 'frutas',
    fromMonths: 6,
    prepare: 'Maduro, pelado y pisado.',
    tip: 'Tiene mucha vitamina C, que ayuda a absorber el hierro de los vegetales.',
  },
  {
    id: 'melon',
    name: 'Melón',
    group: 'frutas',
    fromMonths: 6,
    choking: 'Evitá las bolitas de melón: ofrecelo pisado o en tiras finas bien maduras.',
    prepare: 'Bien maduro, sin semillas, pisado o en tiras blandas.',
  },
  {
    id: 'sandia',
    name: 'Sandía',
    group: 'frutas',
    fromMonths: 6,
    choking: 'Sacale todas las semillas.',
    prepare: 'Sin semillas, en tiras o pisada.',
  },
  {
    id: 'palta',
    name: 'Palta',
    group: 'frutas',
    fromMonths: 6,
    prepare: 'Madura y pisada, o en tiras gruesas bien maduras.',
    tip: 'Aporta grasa saludable y es fácil de preparar en el momento.',
  },
  {
    id: 'mandarina',
    name: 'Mandarina',
    group: 'frutas',
    fromMonths: 6,
    choking: 'Las semillas son riesgo de atragantamiento: sacalas todas, junto con la piel de los gajos.',
    prepare: 'Gajos sin semillas ni piel, pisados o en trocitos.',
  },
  {
    id: 'naranja',
    name: 'Naranja',
    group: 'frutas',
    fromMonths: 6,
    choking: 'Sacale las semillas y la piel de los gajos.',
    prepare: 'La pulpa sin piel ni semillas, pisada o en trocitos. Mejor la fruta que el jugo.',
  },

  // Cereales
  {
    id: 'avena',
    name: 'Avena',
    group: 'cereales',
    fromMonths: 6,
    prepare: 'Arrollada, cocida en agua o leche materna hasta que quede como papilla espesa.',
    tip: 'Es parte del grupo TACC (trigo, avena, cebada, centeno): el MSP recomienda incorporar el gluten a los 6 meses.',
  },
  {
    id: 'arroz',
    name: 'Arroz',
    group: 'cereales',
    fromMonths: 6,
    prepare: 'Bien cocido y pisado, mezclado con verduras y carne.',
  },
  {
    id: 'polenta',
    name: 'Polenta',
    group: 'cereales',
    fromMonths: 6,
    prepare: 'Cocida espesa sin sal; más adelante, fría y cortada en bastones blandos.',
  },
  {
    id: 'semola',
    name: 'Sémola',
    group: 'cereales',
    fromMonths: 6,
    allergen: 'trigo',
    prepare: 'Cocida en agua o leche materna hasta que quede espesa y suave.',
  },
  {
    id: 'fideos',
    name: 'Fideos',
    group: 'cereales',
    fromMonths: 6,
    allergen: 'trigo',
    prepare: 'Bien cocidos sin sal y pisados a los 6–8 meses; algo pisados a los 9–11.',
    tip: 'Los fideos fortificados aportan algo de hierro.',
  },
  {
    id: 'quinoa',
    name: 'Quinoa',
    group: 'cereales',
    fromMonths: 6,
    prepare: 'Bien lavada, cocida y pisada, mezclada con verduras.',
  },
  {
    id: 'tapioca',
    name: 'Tapioca',
    group: 'cereales',
    fromMonths: 6,
    prepare: 'Cocida en agua o leche materna hasta que quede espesa.',
  },
  {
    id: 'pan',
    name: 'Pan',
    group: 'cereales',
    fromMonths: 9,
    allergen: 'trigo',
    prepare: 'El MSP lo suma desde los 9 meses: pan flauta o casero, en trozos que pueda agarrar.',
  },

  // Legumbres
  {
    id: 'lentejas',
    name: 'Lentejas',
    group: 'legumbres',
    fromMonths: 6,
    iron: true,
    prepare: 'Remojadas y bien cocidas, pisadas o en puré con verduras.',
    tip: 'Su hierro se absorbe mejor si en la misma comida hay vitamina C (tomate, cítricos, kiwi).',
  },
  {
    id: 'garbanzos',
    name: 'Garbanzos',
    group: 'legumbres',
    fromMonths: 6,
    iron: true,
    choking: 'Enteros pueden trabarse: ofrecelos siempre bien pisados o en puré.',
    prepare: 'Remojados, muy bien cocidos, pelados y pisados (tipo hummus sin sal).',
  },
  {
    id: 'porotos',
    name: 'Porotos',
    group: 'legumbres',
    fromMonths: 6,
    iron: true,
    choking: 'Enteros pueden trabarse: pisalos bien.',
    prepare: 'Remojados, muy bien cocidos y pisados, sin caldos en cubo.',
  },

  // Carnes
  {
    id: 'carne-vacuna',
    name: 'Carne vacuna',
    group: 'carnes',
    fromMonths: 6,
    iron: true,
    choking: 'Los trozos grandes o duros son riesgo: a esta edad, rallada o desmenuzada.',
    prepare: CARNE_PREP,
    tip: 'Cualquier corte magro sirve, incluso los más económicos (nalga, paleta, aguja). Sacale la grasa visible.',
  },
  {
    id: 'carne-picada',
    name: 'Carne picada (vacuna)',
    group: 'carnes',
    fromMonths: 6,
    iron: true,
    prepare: 'Magra, bien cocida y desgranada con tenedor dentro del puré, o en palitos blandos al horno.',
  },
  {
    id: 'pollo',
    name: 'Pollo',
    group: 'carnes',
    fromMonths: 6,
    iron: true,
    choking: 'Los trozos grandes o secos son riesgo: desmenuzalo bien.',
    prepare: 'Sin piel, bien cocido y desmenuzado o rallado en el puré.',
    tip: 'Sacale la piel antes de cocinarlo.',
  },
  {
    id: 'cordero',
    name: 'Cordero',
    group: 'carnes',
    fromMonths: 6,
    iron: true,
    prepare: CARNE_PREP,
    tip: 'Elegí cortes magros y sacale la grasa visible.',
  },
  {
    id: 'cerdo',
    name: 'Cerdo',
    group: 'carnes',
    fromMonths: 6,
    iron: true,
    prepare: CARNE_PREP,
    tip: 'Elegí cortes magros. Los fiambres, chorizos y embutidos no van.',
  },
  {
    id: 'higado-vacuno',
    name: 'Hígado vacuno',
    group: 'carnes',
    fromMonths: 6,
    iron: true,
    prepare: 'Bien cocido y rallado o pisado dentro del puré.',
    tip: 'El MSP sugiere hígado o riñón al menos una vez por semana por su alto contenido de hierro.',
  },
  {
    id: 'higado-pollo',
    name: 'Hígado de pollo',
    group: 'carnes',
    fromMonths: 6,
    iron: true,
    prepare: 'Bien cocido (sin partes rosadas) y pisado con tenedor en el puré.',
    tip: 'Es de los alimentos con más hierro y se absorbe muy bien.',
  },
  {
    id: 'rinon',
    name: 'Riñón',
    group: 'carnes',
    fromMonths: 6,
    iron: true,
    prepare: 'Bien limpio y cocido, rallado o picado muy fino en el puré.',
  },
  {
    id: 'corazon-pollo',
    name: 'Corazón de pollo',
    group: 'carnes',
    fromMonths: 6,
    iron: true,
    choking: 'Entero es firme y redondo: siempre picado muy fino o rallado.',
    prepare: 'Bien cocido y picado muy fino o rallado en el puré.',
  },

  // Pescados
  {
    id: 'merluza',
    name: 'Merluza',
    group: 'pescados',
    fromMonths: 6,
    allergen: 'pescado',
    choking: 'Revisá con los dedos que no quede ninguna espina.',
    prepare: 'Al vapor, hervida o al horno, desmenuzada sin espinas y mezclada con puré.',
  },
  {
    id: 'palometa',
    name: 'Palometa',
    group: 'pescados',
    fromMonths: 6,
    allergen: 'pescado',
    choking: 'Sacale todas las espinas.',
    prepare: 'Bien cocida y desmenuzada en el puré.',
    tip: 'El MSP recomienda pescado 1 o 2 veces por semana, mejor los grasos (palometa, atún fresco, lisa, salmón) por el omega 3.',
  },
  {
    id: 'salmon',
    name: 'Salmón',
    group: 'pescados',
    fromMonths: 6,
    allergen: 'pescado',
    choking: 'Sacale todas las espinas.',
    prepare: 'Al horno o al vapor, bien cocido y desmenuzado.',
  },
  {
    id: 'atun-fresco',
    name: 'Atún fresco',
    group: 'pescados',
    fromMonths: 6,
    allergen: 'pescado',
    prepare: 'Bien cocido y desmenuzado en el puré.',
  },

  // Huevo
  {
    id: 'huevo',
    name: 'Huevo',
    group: 'huevo',
    fromMonths: 6,
    iron: true,
    allergen: 'huevo',
    prepare: 'Siempre bien cocido (yema y clara firmes): duro y pisado, o en tortilla al horno cortada en tiras.',
    tip: 'Va entero (yema y clara) desde los 6 meses. Nada de huevo crudo ni poco cocido, como mayonesa casera.',
  },

  // Lácteos
  {
    id: 'yogur-natural',
    name: 'Yogur natural',
    group: 'lacteos',
    fromMonths: 6,
    allergen: 'leche de vaca',
    prepare: 'Natural, sin azúcar; solo o con fruta pisada.',
    tip: 'Los postrecitos y yogures saborizados suelen tener azúcar agregada.',
  },
  {
    id: 'queso',
    name: 'Queso fresco (dambo, muzzarella)',
    group: 'lacteos',
    fromMonths: 6,
    allergen: 'leche de vaca',
    choking: 'Los cubos o trozos grandes de queso son riesgo: rallalo o derretilo en la comida.',
    prepare: 'Pasteurizado, rallado o derretido en el puré o los fideos.',
    tip: 'Evitá quesos de leche sin pasteurizar.',
  },
  {
    id: 'ricota',
    name: 'Ricota',
    group: 'lacteos',
    fromMonths: 6,
    allergen: 'leche de vaca',
    prepare: 'Pasteurizada, mezclada con fruta o verdura pisada.',
  },
  {
    id: 'leche-vaca',
    name: 'Leche de vaca (en preparaciones)',
    group: 'lacteos',
    fromMonths: 6,
    allergen: 'leche de vaca',
    prepare: 'Solo en pequeñas cantidades dentro de preparaciones caseras, como salsa blanca o cremas.',
    tip: 'Como bebida principal, no antes de los 12 meses.',
  },

  // Grasas
  {
    id: 'aceite-canola',
    name: 'Aceite de canola',
    group: 'grasas',
    fromMonths: 6,
    prepare: 'Crudo, una cucharadita por día agregada al puré ya servido (según el MSP para 6 a 11 meses).',
    tip: 'Aporta omega 3.',
  },
  {
    id: 'aceite-soja',
    name: 'Aceite de soja',
    group: 'grasas',
    fromMonths: 6,
    prepare: 'Crudo, agregado al puré servido; podés alternarlo con el de canola.',
    tip: 'Aporta omega 3.',
  },

  // Frutos secos y semillas
  {
    id: 'pasta-mani',
    name: 'Pasta de maní',
    group: 'frutos secos y semillas',
    fromMonths: 6,
    allergen: 'maní',
    choking: 'Nunca maní entero ni cucharadas de pasta espesa. Diluila en agua, leche materna, puré de fruta o yogur.',
    prepare: 'Sin azúcar ni sal, un poquito diluida y mezclada en la papilla o la fruta pisada.',
    tip: 'Si tu bebé tiene eczema severo o ya tuvo una reacción a algún alimento, hablalo con el pediatra antes.',
  },
  {
    id: 'nueces',
    name: 'Nueces molidas',
    group: 'frutos secos y semillas',
    fromMonths: 6,
    allergen: 'frutos secos',
    choking: 'Las nueces enteras o en pedazos no van (la NHS indica no darlas enteras antes de los 5 años). Solo molidas muy finas o en pasta diluida.',
    prepare: 'Molidas bien finas y mezcladas en la avena o el yogur.',
  },
  {
    id: 'almendras',
    name: 'Almendras molidas',
    group: 'frutos secos y semillas',
    fromMonths: 6,
    allergen: 'frutos secos',
    choking: 'Nunca enteras ni en trozos: solo molidas finas o en pasta diluida.',
    prepare: 'Molidas bien finas, espolvoreadas sobre la fruta pisada o la papilla.',
  },
  {
    id: 'tahini',
    name: 'Tahini (pasta de sésamo)',
    group: 'frutos secos y semillas',
    fromMonths: 6,
    allergen: 'sésamo',
    choking: 'No le des cucharadas de pasta espesa: mezclala o diluila.',
    prepare: 'Un poquito mezclado en el puré de garbanzos, verduras o yogur.',
  },
];

// ---------- Recetas ----------

export type Recipe = {
  id: string;
  title: string;
  fromMonths: number;
  minutes: number;
  foods: string[];
  ingredients: string[];
  steps: string[];
  texture: string;
  note?: string;
};

export const RECIPES: Recipe[] = [
  {
    id: 'pure-zapallo-carne',
    title: 'Puré de zapallo con carne rallada',
    fromMonths: 6,
    minutes: 30,
    foods: ['zapallo', 'carne-vacuna', 'aceite-canola'],
    ingredients: ['1 taza de zapallo en cubos', '1 bife chico de carne magra (nalga o cuadril)', '1 cucharadita de aceite de canola crudo'],
    steps: [
      'Hervé el zapallo sin sal hasta que esté bien tierno.',
      'Cociná la carne a la plancha o hervida hasta que no quede rosada.',
      'Pisá el zapallo con tenedor y rallá o desmenuzá la carne encima.',
      'Mezclá y agregá el aceite crudo al servir.',
    ],
    texture: 'Puré espeso, con la carne desmenuzada fina.',
    note: 'Una cucharada colmada de carne por día es lo que sugiere el MSP desde los 6 meses.',
  },
  {
    id: 'boniato-pollo',
    title: 'Boniato con pollo desmenuzado',
    fromMonths: 6,
    minutes: 30,
    foods: ['boniato', 'pollo', 'aceite-soja'],
    ingredients: ['1 boniato chico', '1 presa de pollo sin piel', '1 cucharadita de aceite de soja crudo'],
    steps: [
      'Hervé el boniato pelado y el pollo sin piel, sin sal.',
      'Pisá el boniato hasta que quede un puré espeso.',
      'Desmenuzá el pollo bien fino y mezclalo.',
      'Sumá el aceite crudo al servir.',
    ],
    texture: 'Puré espeso.',
  },
  {
    id: 'lentejas-zapallo-tomate',
    title: 'Lentejas con zapallo y tomate',
    fromMonths: 6,
    minutes: 40,
    foods: ['lentejas', 'zapallo', 'tomate', 'aceite-canola'],
    ingredients: ['1/2 taza de lentejas', '1 taza de zapallo en cubos', '1 tomate maduro pelado y sin semillas', '1 cucharadita de aceite de canola crudo'],
    steps: [
      'Remojá las lentejas unas horas y enjuagalas.',
      'Cocinalas en agua sin sal junto con el zapallo hasta que todo esté muy blando.',
      'Sumá el tomate picado en los últimos minutos.',
      'Pisá todo bien y agregá el aceite crudo al servir.',
    ],
    texture: 'Puré espeso y suave.',
    note: 'El tomate aporta vitamina C, que ayuda a absorber el hierro de las lentejas.',
  },
  {
    id: 'polenta-higado',
    title: 'Polenta blanda con hígado de pollo y zapallito',
    fromMonths: 6,
    minutes: 25,
    foods: ['polenta', 'higado-pollo', 'zapallito'],
    ingredients: ['3 cucharadas de polenta', '1 hígado de pollo', '1 zapallito', 'Agua'],
    steps: [
      'Hervé el zapallito y el hígado hasta que esté bien cocido, sin partes rosadas.',
      'Usá parte del agua de cocción para hacer la polenta, sin sal, bien espesa.',
      'Pisá el zapallito y el hígado con tenedor y mezclalos con la polenta.',
    ],
    texture: 'Papilla espesa.',
    note: 'El MSP sugiere hígado o riñón al menos una vez por semana.',
  },
  {
    id: 'huevo-palta',
    title: 'Huevo duro pisado con palta',
    fromMonths: 6,
    minutes: 15,
    foods: ['huevo', 'palta'],
    ingredients: ['1 huevo', '1/4 de palta madura'],
    steps: [
      'Hervé el huevo unos 10 minutos, hasta que yema y clara estén firmes.',
      'Pelalo y pisalo con la palta hasta que quede cremoso.',
    ],
    texture: 'Pisado y cremoso.',
    note: 'Si es la primera vez que prueba huevo, ofrecé una cantidad chica y no sumes otro alérgeno nuevo esos días.',
  },
  {
    id: 'merluza-papa-zanahoria',
    title: 'Merluza con papa y zanahoria',
    fromMonths: 6,
    minutes: 30,
    foods: ['merluza', 'papa', 'zanahoria', 'aceite-canola'],
    ingredients: ['1 filet chico de merluza', '1 papa', '1 zanahoria', '1 cucharadita de aceite de canola crudo'],
    steps: [
      'Hervé la papa y la zanahoria sin sal hasta que estén tiernas.',
      'Cociná la merluza al vapor o en la misma olla los últimos minutos.',
      'Desmenuzá el pescado y revisá con los dedos que no tenga espinas.',
      'Pisá todo junto y sumá el aceite crudo.',
    ],
    texture: 'Puré espeso.',
  },
  {
    id: 'avena-banana',
    title: 'Avena cocida con banana',
    fromMonths: 6,
    minutes: 10,
    foods: ['avena', 'banana'],
    ingredients: ['3 cucharadas de avena arrollada', 'Agua o leche materna', '1/2 banana madura'],
    steps: [
      'Cociná la avena en agua unos minutos, revolviendo, hasta que espese.',
      'Dejala entibiar y, si querés, sumá un poco de leche materna.',
      'Agregá la banana pisada y mezclá. Sin azúcar ni miel.',
    ],
    texture: 'Papilla espesa.',
  },
  {
    id: 'banana-mani',
    title: 'Banana pisada con pasta de maní diluida',
    fromMonths: 6,
    minutes: 5,
    foods: ['banana', 'pasta-mani'],
    ingredients: ['1/2 banana madura', '1/2 cucharadita de pasta de maní sin azúcar ni sal', 'Un chorrito de agua tibia o leche materna'],
    steps: [
      'Diluí la pasta de maní con el agua o la leche materna hasta que quede líquida.',
      'Pisá la banana y mezclala con la pasta diluida.',
    ],
    texture: 'Puré suave, sin grumos de pasta.',
    note: 'Nunca le des maní entero ni pasta espesa a cucharadas. Si tiene eczema severo o ya reaccionó a algún alimento, consultá antes con el pediatra.',
  },
  {
    id: 'bastones-boniato',
    title: 'Bastones de boniato al horno',
    fromMonths: 6,
    minutes: 35,
    foods: ['boniato', 'aceite-canola'],
    ingredients: ['1 boniato', 'Unas gotas de aceite de canola'],
    steps: [
      'Pelá el boniato y cortalo en bastones del largo de su puño, con un pedacito que sobresalga.',
      'Pincelalos apenas con aceite y horneá hasta que estén blandos por dentro.',
      'Probá que se aplasten fácil entre tus dedos antes de dárselos.',
    ],
    texture: 'Bastones blandos para agarrar con la mano.',
    note: 'Siempre sentada derecha y con vos al lado mientras come.',
  },
  {
    id: 'arbolitos-brocoli',
    title: 'Arbolitos de brócoli al vapor',
    fromMonths: 6,
    minutes: 15,
    foods: ['brocoli'],
    ingredients: ['Unos arbolitos de brócoli con su tronquito'],
    steps: [
      'Cociná el brócoli al vapor hasta que esté bien tierno.',
      'Dejá un tronquito largo para que lo use como mango.',
      'Verificá que se aplaste con los dedos.',
    ],
    texture: 'Blando, para agarrar con la mano; también se puede pisar.',
  },
  {
    id: 'tortilla-zapallito',
    title: 'Tortilla de zapallito al horno en tiras',
    fromMonths: 6,
    minutes: 30,
    foods: ['huevo', 'zapallito', 'queso'],
    ingredients: ['2 huevos', '1 zapallito rallado', '1 cucharada de queso rallado pasteurizado'],
    steps: [
      'Batí los huevos y mezclalos con el zapallito y el queso, sin sal.',
      'Volcá en una fuente chica aceitada y horneá hasta que esté firme en el centro.',
      'Dejá enfriar y cortá en tiras del largo de su puño.',
    ],
    texture: 'Tiras blandas y firmes, para agarrar con la mano.',
    note: 'Usala cuando ya probó huevo y leche sin problemas.',
  },
  {
    id: 'palitos-carne-avena',
    title: 'Palitos de carne con zanahoria y avena',
    fromMonths: 6,
    minutes: 35,
    foods: ['carne-picada', 'zanahoria', 'avena'],
    ingredients: ['150 g de carne picada magra', '1 zanahoria rallada fina', '2 cucharadas de avena'],
    steps: [
      'Mezclá la carne, la zanahoria y la avena, sin sal.',
      'Formá palitos alargados y finitos del largo de su puño.',
      'Horneá hasta que estén bien cocidos por dentro, sin partes rosadas, pero tiernos.',
    ],
    texture: 'Palitos tiernos para agarrar; también se pueden desmenuzar en el puré.',
    note: 'Si se ponen duros o secos, desmenuzalos en vez de darlos enteros.',
  },
  {
    id: 'yogur-durazno',
    title: 'Yogur natural con durazno',
    fromMonths: 6,
    minutes: 5,
    foods: ['yogur-natural', 'durazno'],
    ingredients: ['3 cucharadas de yogur natural sin azúcar', '1/2 durazno maduro'],
    steps: ['Pelá el durazno y pisalo.', 'Mezclalo con el yogur.'],
    texture: 'Cremoso.',
  },
  {
    id: 'pure-garbanzos-tahini',
    title: 'Puré suave de garbanzos con tahini',
    fromMonths: 6,
    minutes: 15,
    foods: ['garbanzos', 'tahini', 'aceite-canola'],
    ingredients: ['1/2 taza de garbanzos cocidos (sin sal)', '1/2 cucharadita de tahini', '1 cucharadita de aceite de canola', 'Agua de la cocción'],
    steps: [
      'Pelá los garbanzos cocidos.',
      'Procesalos o pisalos con el tahini, el aceite y un poco de agua hasta que quede bien liso.',
    ],
    texture: 'Puré liso, sin garbanzos enteros.',
    note: 'Si es la primera vez con sésamo, que sea el único alérgeno nuevo de esos días.',
  },
  {
    id: 'arroz-pollo-arvejas',
    title: 'Arroz con pollo y arvejas',
    fromMonths: 6,
    minutes: 35,
    foods: ['arroz', 'pollo', 'arvejas', 'zanahoria'],
    ingredients: ['3 cucharadas de arroz', '1 presa de pollo sin piel', '2 cucharadas de arvejas', '1/2 zanahoria'],
    steps: [
      'Cociná el pollo, la zanahoria y las arvejas en agua sin sal ni caldo en cubo.',
      'Usá ese caldo casero para cocinar el arroz hasta que esté bien blando.',
      'Desmenuzá el pollo, pisá las arvejas y la zanahoria, y mezclá todo.',
    ],
    texture: 'Pisado y espeso a los 6–8 meses; algo pisado desde los 9.',
  },
  {
    id: 'fideos-salsa-blanca',
    title: 'Fideos con salsa blanca y zapallito',
    fromMonths: 6,
    minutes: 25,
    foods: ['fideos', 'leche-vaca', 'zapallito', 'queso'],
    ingredients: ['1/2 taza de fideos chicos', '1 zapallito', '1/2 taza de leche', '1 cucharada de harina', '1 cucharadita de aceite', '1 cucharada de queso rallado pasteurizado'],
    steps: [
      'Hervé los fideos y el zapallito sin sal.',
      'Para la salsa, mezclá en frío la harina con la leche, sumá el aceite y cociná revolviendo hasta que espese.',
      'Pisá fideos y zapallito, y mezclá con la salsa y el queso.',
    ],
    texture: 'Fideos pisados a los 6–8 meses; algo pisados de 9 a 11.',
    note: 'Es una forma de usar leche de vaca en preparaciones, en poca cantidad, como sugiere el MSP.',
  },
  {
    id: 'pera-manzana-cocidas',
    title: 'Pera y manzana cocidas',
    fromMonths: 6,
    minutes: 15,
    foods: ['pera', 'manzana'],
    ingredients: ['1 pera', '1 manzana'],
    steps: [
      'Pelá y cortá las frutas en cubos.',
      'Cocinalas al vapor o con muy poca agua, sin azúcar, hasta que estén blandas.',
      'Pisalas o dejalas en gajos blandos para agarrar.',
    ],
    texture: 'Puré o gajos blandos.',
  },
  {
    id: 'salmon-papa-espinaca',
    title: 'Salmón con papa y espinaca',
    fromMonths: 6,
    minutes: 30,
    foods: ['salmon', 'papa', 'espinaca'],
    ingredients: ['1 trozo chico de salmón', '1 papa', 'Un puñadito de espinaca'],
    steps: [
      'Hervé la papa sin sal; sumá la espinaca los últimos minutos.',
      'Cociná el salmón al vapor o al horno y desmenuzalo, sin espinas.',
      'Pisá papa y espinaca, y mezclá con el pescado.',
    ],
    texture: 'Puré espeso.',
    note: 'La espinaca, una vez al día y como máximo la mitad del puré, según el MSP.',
  },
];

// ---------- Guías ----------

export type Guide = {
  id: string;
  title: string;
  summary: string;
  points: string[];
  sources: { label: string; url: string }[];
};

export const FEEDING_GUIDES: Guide[] = [
  {
    id: 'como-empezar',
    title: 'Cómo empezar',
    summary: 'Alrededor de los 6 meses la leche materna sola ya no alcanza, sobre todo para el hierro. La teta sigue, y la comida se suma de a poco.',
    points: [
      'Señales de que está lista: sostiene la cabeza, se mantiene sentada con poco apoyo, y puede llevar la comida hacia atrás y tragarla en vez de empujarla afuera.',
      'Empezá con poquito: 2 o 3 cucharadas por comida y aumentá de a poco, hasta llegar a alrededor de media taza (MSP).',
      'De 6 a 8 meses: 2 a 3 comidas al día. De 9 a 11 meses: 3 a 4 comidas al día, más 1 o 2 colaciones según su apetito (MSP y OMS).',
      'El horario lo eligen ustedes: la primera comida no tiene que ser al mediodía.',
      'Purés, alimentos para agarrar con la mano o una mezcla de los dos: todas son formas válidas. Algunos bebés arrancan con texturas y otros prefieren lo liso al principio.',
      'Desde el inicio, variedad: carnes, verduras, frutas, cereales, legumbres, huevo, lácteos y aceite crudo.',
      'Comida casera, sin sal ni azúcar agregadas.',
      'Las cantidades son orientativas: cada bebé es distinto y su apetito manda.',
    ],
    sources: [SRC.msp, SRC.whoFact, SRC.who2023, SRC.nhsPrimeros, SRC.aapSolidos],
  },
  {
    id: 'hierro',
    title: 'Hierro desde el primer día',
    summary: 'A los 6 meses casi todo el hierro que necesita tiene que venir de la comida. Por eso el MSP recomienda empezar con alimentos ricos en hierro.',
    points: [
      'Carne todos los días en al menos una comida: 1 cucharada colmada desde los 6 meses y 2 desde los 9 (MSP).',
      'Hígado o riñón al menos una vez por semana: tienen mucho hierro.',
      'La carne vacuna tiene más hierro que el pollo, el cerdo o el cordero, y mucho más que el pescado. Todas suman.',
      'Ofrecé la carne bien cocida, rallada o desmenuzada.',
      'Lentejas, porotos, garbanzos y la yema de huevo también aportan hierro, aunque se absorbe menos. Sumá vitamina C en la misma comida (tomate, cítricos, kiwi) para aprovecharlo mejor.',
      'El dulce de membrillo, la remolacha, la espinaca y la acelga no son buenas fuentes de hierro, aunque se diga lo contrario.',
      'El calcio de los lácteos frena la absorción del hierro; el té y el mate también.',
      'Sobre suplementos de hierro y vitamina D, seguí lo que indique tu pediatra.',
    ],
    sources: [SRC.msp, SRC.aapSolidos, SRC.whoResumen],
  },
  {
    id: 'alergenos',
    title: 'Alérgenos: cuándo y cómo',
    summary: 'Postergar el huevo, el pescado, el trigo o el maní no previene alergias, e incluso podría aumentar el riesgo. Se pueden ofrecer desde los 6 meses.',
    points: [
      'Los más comunes: huevo, leche de vaca, trigo (gluten), pescado, maní, frutos secos, sésamo, soja y mariscos.',
      'Empezá cuando ya tolere algunos alimentos de inicio (verduras, frutas, carne).',
      'De a uno por vez y en poca cantidad. El MSP sugiere esperar 3 a 5 días antes del siguiente alérgeno nuevo, para darte cuenta si algo le cae mal.',
      'Ofrecelo de mañana o al mediodía, así podés observarla el resto del día.',
      'Una vez que lo tolera, seguí dándoselo con regularidad: que quede como parte de su alimentación habitual.',
      'Maní y frutos secos: solo en pasta diluida o molidos finos, nunca enteros.',
      'Huevo siempre bien cocido.',
      'Si tiene eczema severo o persistente, o ya tuvo una reacción a algún alimento, hablá con el pediatra antes de empezar con alérgenos.',
      'La lactancia ayuda a que tolere mejor estos alimentos (MSP).',
    ],
    sources: [SRC.msp, SRC.aapAlergenos, SRC.nhsAlergias, SRC.nhsPrimeros, SRC.cdcIntroducir],
  },
  {
    id: 'atragantamiento',
    title: 'Arcada no es atragantamiento',
    summary: 'Las arcadas son un reflejo normal mientras aprende a masticar y tragar. El atragantamiento es raro, pero hay que saber reconocerlo y prevenirlo.',
    points: [
      'Arcada: es ruidosa. Le lloran los ojos, saca la lengua, hace como que vomita o vomita. Puede ponerse colorada. Quedate tranquila a su lado: suele resolverlo sola.',
      'Atragantamiento: es silencioso. No puede respirar, toser, llorar ni hacer ruido, y puede ponerse azulada (mirá encías, labios por dentro y uñas).',
      'Si se atraganta y no puede respirar: pedí ayuda y llamá al 911, sacala de la sillita, apoyala boca abajo sobre tu brazo sosteniéndole el pecho y la mandíbula, y dale 5 golpes firmes entre los omóplatos con el talón de la mano.',
      'Siempre sentada derecha y con un adulto mirando. Nunca comiendo acostada, caminando, jugando ni en el auto o el cochecito.',
      'Uvas y tomates cherry: siempre en cuartos. Arándanos, arvejas y choclo: aplastados.',
      'Verduras y frutas duras (zanahoria, manzana): cocidas hasta que se aplasten con los dedos.',
      'Carne rallada o desmenuzada, nunca en trozos duros. Queso rallado, no en cubos.',
      'Nada de frutos secos o maní enteros, pochoclo, caramelos, salchichas ni semillas de mandarina o uva.',
      'Pasta de maní o de sésamo: diluida, nunca a cucharadas.',
      'Alimentos para agarrar: del tamaño de su puño con un pedacito que sobresalga.',
    ],
    sources: [SRC.nhsArcada, SRC.nhsPrimeros, SRC.cdcAtragantamiento, SRC.aapAtragantamiento, SRC.msp],
  },
  {
    id: 'que-evitar',
    title: 'Qué evitar antes del año',
    summary: 'Algunas cosas esperan. No es para preocuparse: es para cuidarla mientras aprende a comer.',
    points: [
      'Miel: nada antes de los 12 meses, porque puede tener esporas de botulismo. Tampoco en preparaciones.',
      'Sal: no agregues sal ni caldos en cubo o sopas instantáneas. Evitá fiambres, chorizos, salchichas, patés y snacks.',
      'Azúcar y edulcorantes: el MSP recomienda evitarlos durante los dos primeros años, igual que golosinas, galletitas, alfajores, gelatinas y postres industrializados.',
      'Jugos: ni de paquete ni en polvo. La fruta, mejor entera o pisada que en jugo.',
      'Leche de vaca como bebida principal: no antes de los 12 meses. En poca cantidad dentro de preparaciones, sí.',
      'Té, café, mate y refrescos cola. Tampoco infusiones de yuyos, especialmente anís estrellado.',
      'Bebidas de arroz como reemplazo de la leche materna.',
      'Huevo, carne o pescado crudos o poco cocidos, y lácteos sin pasteurizar.',
      'Tiburón y pez espada, por el mercurio.',
      'Alimentos con riesgo de atragantamiento (mirá la guía de arcada y atragantamiento).',
    ],
    sources: [SRC.msp, SRC.nhsEvitar, SRC.nhsBebidas, SRC.aapSolidos, SRC.whoResumen],
  },
  {
    id: 'alimentacion-perceptiva',
    title: 'Alimentación perceptiva: sin forzar',
    summary: 'Ella sabe cuánto necesita. Tu tarea es ofrecer comida rica y segura; la de ella, decidir cuánto come.',
    points: [
      'Prestá atención a sus señales de hambre y de saciedad, y respondé a ellas.',
      'Dale de comer con paciencia, animándola pero sin forzarla nunca.',
      'Comé con ella cuando puedas: aprende mirándolos.',
      'Un momento tranquilo, sin pantallas, sentada cómoda y de frente a quien le da de comer.',
      'Su estómago es chiquito (más o menos 30 ml por kilo de peso): no esperes que coma platos grandes.',
      'Si rechaza algo, ofrecé otro alimento del mismo grupo y volvé a probar otro día, con otra preparación o combinación.',
      'Pueden hacer falta 10 intentos o más para que acepte un alimento o una textura nueva.',
      'No uses golosinas ni premios para que coma: refuerzan el rechazo a lo saludable.',
      'Dejala explorar con las manos: ensuciarse es parte de aprender.',
    ],
    sources: [SRC.msp, SRC.whoFact, SRC.whoResumen, SRC.nhsPrimeros],
  },
  {
    id: 'agua-y-leche',
    title: 'Agua y teta',
    summary: 'La leche materna sigue siendo la base de su alimentación. La OMS recomienda seguir amamantando hasta los 2 años o más.',
    points: [
      'Seguí dándole la teta como hasta ahora: la comida se suma, no la reemplaza.',
      'Ofrecé agua en vasito durante o después de las comidas, en pequeños sorbos. Si toma teta, gran parte del agua que necesita la recibe de ahí.',
      'Hasta el año, el MSP recomienda hervir el agua (de la canilla o embotellada sin gas).',
      'Vasito abierto mejor que mamadera.',
      'El agua es la mejor bebida. Nada de jugos, refrescos, té ni mate.',
      'Si está enferma, ofrecé más teta y más agua, y comidas más frecuentes cuando vuelva el apetito.',
    ],
    sources: [SRC.whoFact, SRC.whoResumen, SRC.msp, SRC.nhsBebidas, SRC.aapSolidos],
  },
  {
    id: 'cuando-consultar',
    title: 'Cuándo consultar y señales de alarma',
    summary: 'La mayoría de las veces todo va bien. Igual, conviene saber cuándo consultar y cuándo llamar al 911.',
    points: [
      'Llamá al 911 si: no puede respirar, toser ni llorar; se pone azulada; queda floja o no responde; tiene dificultad para respirar, hinchazón de lengua o garganta, o una erupción que aparece rápido junto con otros síntomas.',
      'Consultá con el pediatra si después de un alimento nuevo tiene ronchas o sarpullido, labios o cara hinchados, ojos rojos y llorosos, vómitos, diarrea, dolor de panza o el eczema empeora. Suspendé ese alimento hasta consultar.',
      'Un enrojecimiento leve alrededor de la boca con frutilla, tomate, cítricos o kiwi suele ser por la acidez y no una alergia.',
      'Consultá antes de los alérgenos si tiene eczema severo o ya reaccionó a algún alimento.',
      'Consultá si cerca de los 10 meses todavía no acepta comidas con grumos o trocitos.',
      'Si está enferma y no quiere comer, ofrecé teta y líquidos más seguido; consultá si notás que no toma líquidos.',
    ],
    sources: [SRC.nhsAlergias, SRC.aapAlergenos, SRC.aapAtragantamiento, SRC.nhsArcada, SRC.msp],
  },
  {
    id: 'texturas',
    title: 'Texturas según la edad',
    summary: 'Avanzar en las texturas ayuda a masticar, tragar y también al habla. Se va de lo pisado a los trocitos.',
    points: [
      '6 a 8 meses: puré espeso y consistente (no sopas ni caldos, que llenan y nutren poco). Carne desmenuzada o rallada; fideos pisados; durazno pisado.',
      'Los alimentos blandos para agarrar con la mano también se pueden ofrecer desde el inicio, si está lista.',
      'Entre los 7 y 9 meses empieza a masticar: andá dejando la comida menos triturada.',
      '9 a 11 meses: algo pisado y trocitos pequeños y blandos que pueda agarrar. Carne en trozos pequeños.',
      'Desde los 12 meses: la comida de la familia en trocitos, sin sal agregada.',
      'Si a los 10 meses no come grumos ni trocitos, le puede costar más incorporarlos después: consultalo.',
    ],
    sources: [SRC.msp, SRC.nhsPrimeros, SRC.cdcIntroducir],
  },
];

// ---------- Plan para alimentos nuevos ----------

export const INTRO_PLAN: { title: string; points: string[] } = {
  title: 'Un plan tranquilo para alimentos nuevos',
  points: [
    'Ofrecé un alimento nuevo por vez, así es más fácil darte cuenta si algo le cae mal.',
    'Con los alérgenos (huevo, pescado, trigo, maní, sésamo, frutos secos), el MSP sugiere esperar 3 a 5 días entre uno nuevo y el siguiente.',
    'Para los demás alimentos las fuentes varían: algunas sugieren 3 a 5 días y otras al menos un día. Elegí el ritmo que les resulte cómodo.',
    'Ofrecé los alimentos nuevos temprano en el día para poder observarla.',
    'Cuando un alérgeno le cae bien, mantenelo en su menú con regularidad.',
    'Si rechaza algo, no pasa nada: volvé a ofrecerlo otro día. Pueden hacer falta 10 intentos o más.',
    'Meta de variedad: que en pocas semanas coma de todos los grupos, con carne todos los días, verduras y frutas de distintos colores cada día y pescado 1 o 2 veces por semana.',
    'Todo sin sal, sin azúcar y sin miel, y con la teta como base.',
  ],
};

// ---------- Todas las fuentes ----------

export const FOOD_SOURCES: { label: string; url: string }[] = Object.values(SRC).map((s) => ({
  label: s.label,
  url: s.url,
}));
