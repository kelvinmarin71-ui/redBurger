export const categories = [
  'Burgers & Sandwiches',
  'Hot Dogs',
  'Grills',
  'Salchipapas',
  'Kids',
  'Extras',
  'Drinks',
]

export const hotDogCategory = categories.indexOf('Hot Dogs')
export const salchipapaCategory = categories.indexOf('Salchipapas')
export const grillCategory = categories.indexOf('Grills')
export const kidsCategory = categories.indexOf('Kids')
export const extrasCategory = categories.indexOf('Extras')
export const drinksCategory = categories.indexOf('Drinks')

export interface Dish {
  id: string
  name: string
  spanish: string
  price: number
  category: number
  photo: string
}

function dish(
  id: string,
  name: string,
  spanish: string,
  price: number,
  category: number,
  photo = category === grillCategory ? 'platter-' + id : id,
): Dish {
  return {
    id,
    name,
    spanish,
    price,
    category,
    photo: '/assets/' + photo + '.webp',
  }
}

export const menu = [
  dish(
    'burger',
    'Triple-Protein Grilled Burger',
    'Hamburguesa parrillera triple',
    18.72,
    0,
  ),
  dish('pepito', 'Triple-Protein Pepito Sandwich', 'Pepito triple', 22.88, 0),
  dish('choripan', 'Choripán', 'Choripán', 10.40, 0),
  dish('duo', 'Two Hot Dogs', 'Combo Perros Calientes', 15.60, 1),
  dish('hotdog', 'Grilled Hot Dog', 'Perro Parrillero', 10.40, 1),
  dish('skewers', 'Two Mixed Skewers', '2 Pinchos Mixtos', 15.60, 2),
  dish('grill', 'Personal Mixed Grill', 'Parrilla Personal', 22.88, 2),
  dish('double', 'Mixed Grill for Two', 'Parrilla Para Dos', 41.60, 2),
  dish('family', 'Family Mixed Grill', 'Parrilla Familiar', 83.20, 2),
  dish(
    'regular',
    'Regular Loaded Fries',
    'Salchipapa Regular',
    16.64,
    salchipapaCategory,
  ),
  dish(
    'fries',
    'Special Loaded Fries',
    'Salchipapa Especial',
    21.84,
    salchipapaCategory,
  ),
  dish('cheese', 'Cheese Sticks (6)', 'Tequeños (6 pz)', 12.48, kidsCategory),
  dish(
    'tenders',
    'Chicken Tenders with Fries',
    'Tenders de Pollo con Papas Fritas',
    11.44,
    kidsCategory,
  ),
  dish(
    'chickenfries',
    'Grilled Chicken with Fries',
    'Pollo a la Parrilla con Papas Fritas',
    11.44,
    kidsCategory,
  ),
  dish('steak', 'Grilled Beef', 'Carne Asada', 6.24, extrasCategory),
  dish('chicken', 'Chicken', 'Pollo', 5.20, extrasCategory),
  dish('chorizo', 'Chorizo Sausage', 'Chorizo', 5.20, extrasCategory),
  dish(
    'potatoes',
    'French Fries',
    'Porción de Papas Fritas',
    6.24,
    extrasCategory,
  ),
  dish('uva', 'Frescolita Grape Soda', 'Frescolita Uva', 3.12, drinksCategory),
  dish('frescolita', 'Frescolita', 'Frescolita', 3.12, drinksCategory),
  dish('malta', 'Maltín Polar', 'Malta Polar', 3.12, drinksCategory),
  dish('sprite', 'Sprite', 'Sprite', 2.08, drinksCategory),
  dish('coca-cola', 'Coca-Cola', 'Coca-Cola', 2.08, drinksCategory),
  dish('nestea-limon', 'Nestea Lemon', 'Nestea Limón', 3.12, drinksCategory),
  dish('nestea-durazno', 'Nestea Peach', 'Nestea Durazno', 3.12, drinksCategory),
]

export const dishDescriptions: Record<string, [string, string]> = {
  regular: [
    'Fries with sliced sausage, lettuce, corn, bacon, grated cheese and sauces.',
    'Papas fritas con salchicha en rodajas, lechuga, maíz, tocineta, queso rallado y salsas.',
  ],
  fries: [
    'Fries with beef, chicken, sliced sausage, lettuce, corn, bacon, grated cheese and sauces.',
    'Papas fritas con carne, pollo, salchicha en rodajas, lechuga, maíz, tocineta, queso rallado y salsas.',
  ],
  duo: [
    'Two sausage hot dogs with cabbage, onion, bacon, shredded potatoes and sauces.',
    'Dos perros calientes con salchicha, repollo, cebolla, tocineta, papitas ralladas y salsas.',
  ],
  hotdog: [
    'Grilled beef, chicken and chorizo with cabbage, onion, shredded potatoes and sauces.',
    'Carne, pollo y chorizo a la parrilla con repollo, cebolla, papitas ralladas y salsas.',
  ],
}

// Accompaniments printed on the grill menu.
export const grillDetails = [
  {
    label: ['Pinchos', 'Pinchos'],
    description: [
      'Beef, chicken and chorizo skewers served with fried yuca.',
      'Pinchos de carne, pollo y chorizo acompañados de yuca frita.',
    ],
  },
  {
    label: ['All parrillas', 'Todas las parrillas'],
    description: [
      'Grilled beef, chicken, chorizo and pork ribs with fried yuca, garlic bread, cabbage slaw and guasacaca.',
      'Carne, pollo, chorizo y costillas de cerdo a la parrilla con yuca frita, pan de ajo, ensalada de repollo y guasacaca.',
    ],
  },
] satisfies { label: [string, string]; description: [string, string] }[]

export const getDish = (id: string) => menu.find((item) => item.id === id)!
export const featured = [
  'burger',
  'grill',
  'choripan',
  'skewers',
  'hotdog',
  'fries',
  'pepito',
  'duo',
].map(getDish)
