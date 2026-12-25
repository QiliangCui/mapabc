export const PRESET_REGIONS = [
  {
    id: 'united-states',
    name: 'United States',
    badge: 'US',
    color: '#F97316',
    tagline: 'Eagles, bison, and forest bears',
    aliases: ['usa', 'us', 'america', 'united states of america'],
    bounds: [[25.0, -124.8], [49.0, -67.0]],
    center: [38.0, -96.5],
    zoom: 4
  },
  {
    id: 'florida',
    name: 'Florida',
    badge: 'FL',
    color: '#FB7185',
    tagline: 'Alligators, manatees, and sunny beaches',
    aliases: ['fl', 'sunshine state'],
    bounds: [[24.45, -87.7], [31.05, -79.95]],
    center: [27.8, -83.5],
    zoom: 6,
    boundaryPolygon: [
      [30.99, -87.60], [30.99, -85.00], [30.71, -84.86], [30.65, -83.60],
      [30.78, -82.05], [30.71, -81.45], [30.25, -81.38], [29.40, -81.08],
      [28.55, -80.52], [27.60, -80.32], [26.70, -80.03], [25.80, -80.12],
      [25.15, -80.42], [24.65, -81.35], [24.55, -81.80], [25.12, -81.08],
      [25.92, -81.72], [26.75, -82.25], [27.62, -82.75], [28.15, -82.80],
      [28.95, -82.76], [29.75, -83.55], [30.08, -84.30], [29.68, -85.35],
      [30.20, -85.92], [30.38, -86.65], [30.32, -87.52], [30.99, -87.60]
    ]
  },
  {
    id: 'washington',
    name: 'Washington',
    badge: 'WA',
    color: '#10B981',
    tagline: 'Orcas, bald eagles, and misty forests',
    aliases: ['wa', 'washington state'],
    bounds: [[45.5, -124.85], [49.05, -116.85]],
    center: [47.3, -120.7],
    zoom: 6,
    boundaryPolygon: [
      [49.00, -123.32], [49.00, -121.00], [49.00, -119.00], [49.00, -117.04],
      [47.50, -117.04], [46.42, -117.04], [46.00, -116.92], [45.99, -118.98],
      [45.65, -120.90], [45.55, -122.25], [45.95, -122.80], [46.27, -124.06],
      [46.95, -124.16], [47.82, -124.55], [48.38, -124.72], [48.14, -123.45],
      [48.18, -122.76], [47.45, -122.40], [48.05, -122.35], [48.75, -122.52],
      [49.00, -122.75], [49.00, -123.32]
    ]
  },
  {
    id: 'amazon-forest',
    name: 'Amazon Forest',
    badge: 'AMZ',
    color: '#16A34A',
    tagline: 'Jaguars, sloths, toucans, and river dolphins',
    aliases: [
      'amazon',
      'amazon forest',
      'amazon rainforest',
      'amazon rain forest',
      'amazon jungle',
      'amazon basin',
      'amazonia',
      'amazon forest area'
    ],
    bounds: [[-14.5, -76.0], [5.0, -48.5]],
    center: [-4.5, -62.5],
    zoom: 5,
    boundaryPolygon: [
      [4.5, -64.0], [4.2, -59.5], [2.2, -52.5], [0.8, -49.2],
      [-1.5, -49.0], [-4.5, -50.2], [-8.5, -52.0], [-12.5, -56.5],
      [-13.8, -62.5], [-13.5, -68.5], [-11.0, -73.5], [-6.5, -75.4],
      [-2.0, -75.2], [1.5, -72.8], [3.5, -68.5], [4.5, -64.0]
    ]
  },
  {
    id: 'china',
    name: 'China',
    badge: 'CN',
    color: '#EF4444',
    tagline: 'Giant pandas and snowy mountains',
    bounds: [[19.0, 75.0], [52.5, 133.0]],
    center: [35.5, 104.0],
    zoom: 4
  },
  {
    id: 'north-america',
    name: 'North America',
    badge: 'NA',
    color: '#0EA5E9',
    tagline: 'From icy north to sunny canyons',
    bounds: [[15.0, -155.0], [68.0, -52.0]],
    center: [44.0, -100.0],
    zoom: 3
  },
  {
    id: 'south-america',
    name: 'South America',
    badge: 'SA',
    color: '#10B981',
    tagline: 'Rainforest toucans and llamas',
    bounds: [[-54.0, -81.0], [12.0, -35.0]],
    center: [-18.0, -58.0],
    zoom: 3
  },
  {
    id: 'asia',
    name: 'Asia',
    badge: 'AS',
    color: '#F59E0B',
    tagline: 'Tigers, peacocks, and snow leopards',
    bounds: [[-6.0, 46.0], [66.0, 146.0]],
    center: [33.0, 96.0],
    zoom: 3
  },
  {
    id: 'africa',
    name: 'Africa',
    badge: 'AF',
    color: '#EAB308',
    tagline: 'Sunny savanna lions and giraffes',
    bounds: [[-34.5, -17.0], [36.5, 51.0]],
    center: [2.0, 19.0],
    zoom: 3
  },
  {
    id: 'europe',
    name: 'Europe',
    badge: 'EU',
    color: '#3B82F6',
    tagline: 'Forest foxes, hedgehogs, and swans',
    bounds: [[36.0, -10.0], [69.0, 40.0]],
    center: [51.0, 14.0],
    zoom: 4
  },
  {
    id: 'australia',
    name: 'Australia',
    badge: 'AU',
    color: '#14B8A6',
    tagline: 'Kangaroos, koalas, and reef turtles',
    bounds: [[-43.5, 113.5], [-11.0, 153.5]],
    center: [-26.5, 134.0],
    zoom: 4
  },
  {
    id: 'antarctica',
    name: 'Antarctica',
    badge: 'AQ',
    color: '#06B6D4',
    tagline: 'Snowy penguins, seals, and whales',
    bounds: [[-78.0, -135.0], [-61.0, 135.0]],
    center: [-70.0, 0.0],
    zoom: 3
  },
  {
    id: 'japan',
    name: 'Japan',
    badge: 'JP',
    color: '#FB7185',
    tagline: 'Cranes, deer, and snow monkeys',
    bounds: [[30.5, 129.5], [45.5, 145.5]],
    center: [37.5, 137.5],
    zoom: 5
  },
  {
    id: 'brazil',
    name: 'Brazil',
    badge: 'BR',
    color: '#22C55E',
    tagline: 'Colorful parrots, jaguars, and sloths',
    bounds: [[-33.0, -73.0], [4.5, -35.0]],
    center: [-14.0, -52.5],
    zoom: 4
  },
  {
    id: 'india',
    name: 'India',
    badge: 'IN',
    color: '#F97316',
    tagline: 'Elephants, tigers, and bright peacocks',
    bounds: [[8.2, 68.5], [34.5, 96.5]],
    center: [21.5, 79.5],
    zoom: 4
  },
  {
    id: 'canada',
    name: 'Canada',
    badge: 'CA',
    color: '#EF4444',
    tagline: 'Moose, beavers, and snowy owls',
    bounds: [[42.5, -140.0], [70.0, -53.5]],
    center: [56.5, -96.0],
    zoom: 3
  },
  {
    id: 'kenya',
    name: 'Kenya',
    badge: 'KE',
    color: '#84CC16',
    tagline: 'Zebras, cheetahs, and pink flamingos',
    bounds: [[-4.5, 34.0], [4.8, 41.8]],
    center: [0.2, 37.9],
    zoom: 6
  }
];

export function getRegionById(id) {
  return PRESET_REGIONS.find((region) => region.id === id) || PRESET_REGIONS[0];
}

function normalizePlaceQuery(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^the\s+/, '');
}

export function findMatchingPresetRegion(query) {
  const normalized = normalizePlaceQuery(query);
  if (!normalized) return null;

  for (const region of PRESET_REGIONS) {
    const candidates = [
      region.name,
      region.id,
      region.badge,
      ...(Array.isArray(region.aliases) ? region.aliases : [])
    ];
    for (const candidate of candidates) {
      if (normalizePlaceQuery(candidate) === normalized) {
        return region;
      }
    }
  }
  return null;
}

// Simplified continent and major island polygons [lng, lat] for pastel offline SVG map.
export const WORLD_LAND_POLYGONS = [
  // North America
  [
    [-166, 65], [-162, 55], [-138, 59], [-125, 49], [-124, 40], [-117, 32],
    [-110, 24], [-104, 19], [-92, 15], [-84, 10], [-79, 9], [-83, 15],
    [-87, 21], [-97, 26], [-89, 30], [-81, 25], [-80, 31], [-75, 35],
    [-70, 42], [-66, 45], [-60, 46], [-53, 47], [-56, 53], [-64, 59],
    [-78, 63], [-82, 70], [-95, 72], [-115, 71], [-136, 69], [-156, 71]
  ],
  // Greenland
  [
    [-52, 60], [-42, 60], [-22, 70], [-18, 78], [-32, 83], [-58, 81], [-72, 77], [-56, 69]
  ],
  // South America
  [
    [-79, 9], [-75, 11], [-69, 12], [-62, 10], [-52, 4], [-48, 0],
    [-35, -6], [-38, -14], [-41, -22], [-48, -26], [-53, -34], [-62, -41],
    [-67, -50], [-68, -55], [-74, -52], [-74, -42], [-71, -30], [-70, -18],
    [-77, -12], [-81, -5], [-79, 2]
  ],
  // Europe
  [
    [-9, 37], [-9, 43], [-2, 43], [-5, 48], [2, 51], [8, 54], [6, 59],
    [10, 64], [18, 69], [28, 71], [40, 67], [44, 58], [40, 48],
    [35, 45], [29, 41], [23, 37], [18, 40], [15, 38], [12, 42],
    [9, 44], [3, 43], [-2, 37], [-6, 36]
  ],
  // UK & Ireland
  [
    [-6, 50], [-5, 55], [-3, 58], [-1, 57], [1, 53], [1, 51]
  ],
  // Africa
  [
    [-17, 15], [-16, 22], [-10, 31], [-5, 36], [10, 37], [12, 33],
    [25, 32], [32, 31], [35, 25], [42, 12], [51, 12], [49, 4],
    [41, -2], [40, -11], [35, -20], [31, -29], [25, -34], [18, -34],
    [14, -22], [12, -12], [9, -1], [8, 4], [2, 6], [-8, 5], [-14, 10]
  ],
  // Madagascar
  [
    [44, -25], [47, -25], [50, -15], [49, -12], [45, -17]
  ],
  // Asia
  [
    [28, 41], [36, 37], [35, 31], [43, 13], [54, 17], [59, 22],
    [56, 26], [62, 25], [68, 23], [73, 18], [77, 8], [81, 14],
    [88, 22], [93, 20], [98, 15], [103, 2], [104, 10], [109, 13],
    [108, 21], [116, 23], [122, 31], [119, 36], [122, 39], [126, 35],
    [129, 35], [131, 43], [141, 52], [140, 58], [156, 51], [163, 60],
    [176, 66], [160, 70], [130, 72], [104, 76], [80, 73], [60, 70],
    [48, 66], [42, 54], [48, 45], [38, 45]
  ],
  // Japan
  [
    [130, 31], [133, 33], [137, 35], [141, 38], [142, 41], [145, 44],
    [142, 45], [140, 42], [137, 37], [133, 35], [130, 33]
  ],
  // Indonesia / Borneo / Sumatra rough shapes
  [
    [96, 5], [104, -1], [106, -6], [101, -3]
  ],
  [
    [109, 1], [118, 5], [117, -3], [111, -3]
  ],
  // Australia
  [
    [114, -22], [122, -17], [130, -12], [136, -12], [141, -17],
    [143, -11], [146, -18], [153, -26], [150, -37], [141, -38],
    [135, -34], [128, -32], [121, -34], [115, -34], [114, -27]
  ],
  // New Zealand
  [
    [167, -46], [172, -43], [178, -38], [174, -35], [171, -41]
  ],
  // Antarctica
  [
    [-175, -78], [-130, -74], [-90, -73], [-60, -63], [-45, -75],
    [-10, -70], [30, -69], [70, -68], [110, -66], [150, -68],
    [175, -76], [175, -83], [-175, -83]
  ]
];

export function mercatorY(lat) {
  const clamped = Math.max(-84, Math.min(84, lat));
  const rad = (clamped * Math.PI) / 180;
  return Math.log(Math.tan(Math.PI / 4 + rad / 2));
}

export function projectLatLngToViewport(lat, lng, bounds, width, height) {
  const [[south, west], [north, east]] = bounds;
  const xSpan = Math.max(0.001, east - west);
  const yNorth = mercatorY(north);
  const ySouth = mercatorY(south);
  const ySpan = Math.max(0.001, yNorth - ySouth);

  const x = ((lng - west) / xSpan) * width;
  const y = ((yNorth - mercatorY(lat)) / ySpan) * height;
  return { x, y };
}
