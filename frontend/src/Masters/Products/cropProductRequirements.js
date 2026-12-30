// Crop-to-Product Requirements catalog and dynamic merger for Products Master.
// Reads crops from the Crops module and ensures every crop's required field inputs
// (tractor/machinery spares, seeds, fertilizers, pesticides, sprayer chemicals, consumables)
// are linked and visible in Products Master without modifying other modules.

const STORAGE_CROP_LINKS = 'agriman_product_crop_links';
const STORAGE_CATALOG_OVERRIDES = 'agriman_crop_catalog_products_state';

function readJsonStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch {
    // Ignore storage read errors
  }
  return fallback;
}

function writeJsonStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage write errors
  }
}

export function getSavedProductCropLinks() {
  return readJsonStorage(STORAGE_CROP_LINKS, {});
}

export function saveProductCropLink(productKey, crops) {
  if (!productKey) return;
  const links = getSavedProductCropLinks();
  links[String(productKey).trim().toUpperCase()] = Array.isArray(crops) ? crops : [];
  writeJsonStorage(STORAGE_CROP_LINKS, links);
}

export function getCatalogOverrides() {
  return readJsonStorage(STORAGE_CATALOG_OVERRIDES, {});
}

export function saveCatalogOverride(code, overrideData) {
  if (!code) return;
  const all = getCatalogOverrides();
  const key = String(code).trim().toUpperCase();
  all[key] = { ...(all[key] || {}), ...overrideData };
  writeJsonStorage(STORAGE_CATALOG_OVERRIDES, all);
}

export function normalizeCropToken(name = '') {
  return String(name)
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function cropNamesMatch(a, b) {
  const cleanA = String(a || '').trim().toLowerCase();
  const cleanB = String(b || '').trim().toLowerCase();
  if (!cleanA || !cleanB) return false;
  if (cleanA === cleanB) return true;
  const tokA = normalizeCropToken(cleanA);
  const tokB = normalizeCropToken(cleanB);
  if (!tokA || !tokB) return false;
  return tokA === tokB || tokA.includes(tokB) || tokB.includes(tokA);
}

// Canonical crop aliases used to enrich existing backend products (PRD-001..PRD-008)
const EXISTING_PRODUCT_CROP_RULES = [
  {
    match: (p) => /paddy|bpt\s*5204|samba/i.test(`${p.code} ${p.name}`),
    crops: ['Paddy (Rice)']
  },
  {
    match: (p) => /cotton|kaveri\s*jadu|bollgard/i.test(`${p.code} ${p.name}`),
    crops: ['Cotton']
  },
  {
    match: (p) => /urea|dap|18-46-0|npk/i.test(p.name),
    crops: ['Paddy (Rice)', 'Cotton', 'Chilli', 'Groundnut', 'Maize', 'Corn', 'Tomato', 'Sugarcane', 'Potato', 'Onions', 'Wheat']
  },
  {
    match: (p) => /chlorpyrifos/i.test(p.name),
    crops: ['Paddy (Rice)', 'Cotton', 'Groundnut', 'Maize', 'Corn', 'Sugarcane']
  },
  {
    match: (p) => /glyphosate/i.test(p.name),
    crops: ['Paddy (Rice)', 'Cotton', 'Maize', 'Sugarcane']
  },
  {
    match: (p) => /tractor|oil\s*filter|rotavator|plough/i.test(p.name),
    crops: ['Paddy (Rice)', 'Cotton', 'Chilli', 'Groundnut', 'Maize', 'Tomato', 'Sugarcane']
  },
  {
    match: (p) => /drip\s*lateral/i.test(p.name),
    crops: ['Chilli', 'Tomato', 'Cotton', 'Sugarcane']
  }
];

// Complete field requirements catalog across all Crops module entries
// Categories use matching keys: 'seeds' | 'fertilizers' | 'pesticides' | 'sprayer' | 'spare' | 'consumables'
export const CROP_REQUIREMENT_TEMPLATES = [
  // ── Paddy (Rice) ──────────────────────────────────────────────────────────
  {
    catalogKey: 'CROP-REQ-PADDY-TRACTOR-PUDDLER',
    name: 'Mahindra 575 DI Tractor & Wet Puddler Cage Wheel Set',
    categoryKey: 'spare',
    unitKey: 'pkt',
    standardCost: 18500.0,
    reorderLevel: 2,
    description: 'Tractor wet-field cage wheel and puddler assembly used for paddy field land preparation and puddling.',
    cropAliases: ['Paddy (Rice)'],
    matchExisting: /cage\s*wheel|wet\s*puddler|575\s*di\s*tractor/i
  },
  {
    catalogKey: 'CROP-REQ-PADDY-ROTAVATOR-BLADES',
    name: 'Tractor Rotavator L-Type Blades & Tiller Seal Kit',
    categoryKey: 'spare',
    unitKey: 'pkt',
    standardCost: 3200.0,
    reorderLevel: 5,
    description: 'Boron-steel tractor rotavator & mini power tiller blades for wet paddy field puddling.',
    cropAliases: ['Paddy (Rice)', 'Maize', 'Sugarcane'],
    matchExisting: /rotavator.*blade|tiller\s*seal/i
  },
  {
    catalogKey: 'CROP-REQ-PADDY-TRANSPLANTER-HARVESTER',
    name: 'Paddy Transplanter Fingers & Combine Harvester Belt Kit',
    categoryKey: 'spare',
    unitKey: 'pkt',
    standardCost: 2450.0,
    reorderLevel: 4,
    description: 'Replacement transplanter planting forks and combine harvester cutter-bar drive belt for paddy harvesting.',
    cropAliases: ['Paddy (Rice)'],
    matchExisting: /transplanter|combine\s*harvester\s*belt/i
  },
  {
    catalogKey: 'CROP-REQ-PADDY-SEEDS-MTU1010',
    name: 'Paddy High-Yield Nursery Seeds (MTU 1010)',
    categoryKey: 'seeds',
    unitKey: 'bag',
    standardCost: 980.0,
    reorderLevel: 15,
    description: 'Short-duration pest-tolerant certified paddy seed variety for Kharif & Rabi field transplanting.',
    cropAliases: ['Paddy (Rice)'],
    matchExisting: /mtu\s*1010/i
  },
  {
    catalogKey: 'CROP-REQ-PADDY-SEEDS-SWARNA',
    name: 'Paddy High-Yield Seeds (Swarna MTU 7029 / IR-64)',
    categoryKey: 'seeds',
    unitKey: 'bag',
    standardCost: 1120.0,
    reorderLevel: 15,
    description: 'High-yielding popular Kharif lowland paddy variety suitable for canal and tank-fed wetlands.',
    cropAliases: ['Paddy (Rice)'],
    matchExisting: /swarna|mtu\s*7029|ir-64/i
  },
  {
    catalogKey: 'CROP-REQ-PADDY-DAINCHA',
    name: 'Green Manure Seeds (Daincha / Sesbania aculeata)',
    categoryKey: 'seeds',
    unitKey: 'kg',
    standardCost: 110.0,
    reorderLevel: 25,
    description: 'Pre-puddling green manure crop incorporated into paddy fields for organic nitrogen and soil health.',
    cropAliases: ['Paddy (Rice)'],
    matchExisting: /daincha|sesbania/i
  },
  {
    catalogKey: 'CROP-REQ-PADDY-TRICHODERMA',
    name: 'Trichoderma viride & Pseudomonas Bio-Control Seed Dressing',
    categoryKey: 'pesticides',
    unitKey: 'kg',
    standardCost: 260.0,
    reorderLevel: 10,
    description: 'Biological seed and nursery treatment protecting paddy seedlings from root rot and seed-borne blast.',
    cropAliases: ['Paddy (Rice)', 'Groundnut', 'Chilli'],
    matchExisting: /trichoderma|pseudomonas/i
  },
  {
    catalogKey: 'CROP-REQ-PADDY-LASER-PLOUGH',
    name: 'Tractor Laser Land Leveller & Reversible MB Plough Share Kit',
    categoryKey: 'spare',
    unitKey: 'pkt',
    standardCost: 4800.0,
    reorderLevel: 3,
    description: 'Primary deep ploughing share points and laser leveller scraper blades for uniform paddy water distribution.',
    cropAliases: ['Paddy (Rice)', 'Sugarcane'],
    matchExisting: /laser\s*land\s*leveller|mb\s*plough/i
  },
  {
    catalogKey: 'CROP-REQ-PADDY-DRUM-SEEDER',
    name: 'Paddy Drum Seeder & DSR Seed Drill Delivery Tube Kit',
    categoryKey: 'spare',
    unitKey: 'pkt',
    standardCost: 3100.0,
    reorderLevel: 4,
    description: 'Direct Seeded Rice (DSR) wet drum seeder hoppers and tractor seed-drill tubes for puddled sowing.',
    cropAliases: ['Paddy (Rice)'],
    matchExisting: /drum\s*seeder|dsr\s*seed/i
  },
  {
    catalogKey: 'CROP-REQ-PADDY-CONO-WEEDER',
    name: 'Manual Cono Weeder & Rotary Paddy Weeder Rotor Set',
    categoryKey: 'spare',
    unitKey: 'pkt',
    standardCost: 1650.0,
    reorderLevel: 5,
    description: 'Wet-land SRI rotary cono weeder blades that churn inter-row paddy weeds back into mud.',
    cropAliases: ['Paddy (Rice)'],
    matchExisting: /cono\s*weeder|rotary\s*paddy\s*weeder/i
  },
  {
    catalogKey: 'CROP-REQ-PADDY-SPRAYER-KIT',
    name: 'Battery Knapsack Sprayer Pump, Lance & Brass Nozzle Kit',
    categoryKey: 'spare',
    unitKey: 'pkt',
    standardCost: 950.0,
    reorderLevel: 6,
    description: '12V diaphragm pump, brass misting nozzles, and telescopic lance for paddy, cotton, and vegetable spraying.',
    cropAliases: ['Paddy (Rice)', 'Cotton', 'Chilli', 'Tomato', 'Maize', 'Groundnut'],
    matchExisting: /knapsack\s*sprayer|brass\s*nozzle/i
  },
  {
    catalogKey: 'CROP-REQ-PADDY-REAPER-BALER',
    name: 'Self-Propelled Paddy Reaper & Straw Baler Knife Kit',
    categoryKey: 'spare',
    unitKey: 'pkt',
    standardCost: 3600.0,
    reorderLevel: 3,
    description: 'Serrated paddy reaper cutter blades and straw baler knotter hooks for post-harvest stubble collection.',
    cropAliases: ['Paddy (Rice)'],
    matchExisting: /paddy\s*reaper|straw\s*baler/i
  },
  {
    catalogKey: 'CROP-REQ-PADDY-AZOLLA-BGA',
    name: 'Azolla & Blue-Green Algae (BGA) Paddy Bio-Fertilizer',
    categoryKey: 'fertilizers',
    unitKey: 'kg',
    standardCost: 140.0,
    reorderLevel: 15,
    description: 'Natural nitrogen-fixing bio-fertilizer culture multiplied in flooded paddy basins.',
    cropAliases: ['Paddy (Rice)'],
    matchExisting: /azolla|blue-green\s*algae/i
  },
  {
    catalogKey: 'CROP-REQ-PADDY-TRICYCLAZOLE',
    name: 'Tricyclazole 75% WP (Paddy Rice Blast Fungicide)',
    categoryKey: 'pesticides',
    unitKey: 'kg',
    standardCost: 1320.0,
    reorderLevel: 8,
    description: 'Systemic fungicide for leaf and neck blast prevention in paddy crops.',
    cropAliases: ['Paddy (Rice)'],
    matchExisting: /tricyclazole/i
  },
  {
    catalogKey: 'CROP-REQ-PADDY-PROPICONAZOLE',
    name: 'Propiconazole 25% EC (Sheath Blight & Brown Spot)',
    categoryKey: 'pesticides',
    unitKey: 'litre',
    standardCost: 1180.0,
    reorderLevel: 8,
    description: 'Triazole systemic fungicide controlling sheath blight, brown spot, and dirty panicle in paddy.',
    cropAliases: ['Paddy (Rice)'],
    matchExisting: /propiconazole|hexaconazole/i
  },
  {
    catalogKey: 'CROP-REQ-PADDY-PYMETROZINE',
    name: 'Pymetrozine 50% WG (Brown Planthopper BPH Control)',
    categoryKey: 'pesticides',
    unitKey: 'kg',
    standardCost: 2250.0,
    reorderLevel: 5,
    description: 'Selective insecticide targeting Brown Planthopper (BPH) and White-Backed Planthopper in paddy.',
    cropAliases: ['Paddy (Rice)'],
    matchExisting: /pymetrozine|planthopper/i
  },
  {
    catalogKey: 'CROP-REQ-PADDY-CHLORANTRANILIPROLE',
    name: 'Chlorantraniliprole 18.5% SC (Stem Borer & Leaf Folder)',
    categoryKey: 'pesticides',
    unitKey: 'litre',
    standardCost: 2650.0,
    reorderLevel: 5,
    description: 'Long-residual diamide insecticide for yellow stem borer and leaf folder control in paddy & sugarcane.',
    cropAliases: ['Paddy (Rice)', 'Sugarcane'],
    matchExisting: /chlorantraniliprole/i
  },
  {
    catalogKey: 'CROP-REQ-PADDY-BLB-COPPER',
    name: 'Copper Hydroxide + Streptocycline (Bacterial Leaf Blight)',
    categoryKey: 'pesticides',
    unitKey: 'kg',
    standardCost: 760.0,
    reorderLevel: 8,
    description: 'Bactericide combination managing Bacterial Leaf Blight (BLB) and false smut in paddy fields.',
    cropAliases: ['Paddy (Rice)'],
    matchExisting: /streptocycline|copper\s*hydroxide/i
  },
  {
    catalogKey: 'CROP-REQ-PADDY-BISPYRIBAC',
    name: 'Bispyribac-Sodium 10% SC Post-Emergence Paddy Herbicide',
    categoryKey: 'sprayer',
    unitKey: 'litre',
    standardCost: 1480.0,
    reorderLevel: 6,
    description: 'Broad-spectrum post-emergence weedicide controlling grasses, sedges, and broadleaf weeds in paddy.',
    cropAliases: ['Paddy (Rice)'],
    matchExisting: /bispyribac/i
  },
  {
    catalogKey: 'CROP-REQ-PADDY-BUTACHLOR',
    name: 'Butachlor 50% EC Pre-Emergence Rice Weedicide',
    categoryKey: 'sprayer',
    unitKey: 'litre',
    standardCost: 430.0,
    reorderLevel: 10,
    description: 'Pre-emergence herbicide applied within 3 days of paddy transplanting or DSR sowing.',
    cropAliases: ['Paddy (Rice)'],
    matchExisting: /butachlor/i
  },
  {
    catalogKey: 'CROP-REQ-PADDY-24D',
    name: '2,4-D Sodium Salt Broadleaf & Sedge Paddy Spray',
    categoryKey: 'sprayer',
    unitKey: 'kg',
    standardCost: 390.0,
    reorderLevel: 10,
    description: 'Selective post-emergence sprayer herbicide for broadleaf weeds and sedges in paddy and sugarcane.',
    cropAliases: ['Paddy (Rice)', 'Sugarcane'],
    matchExisting: /2,4-d/i
  },
  {
    catalogKey: 'CROP-REQ-PADDY-TARPAULIN',
    name: 'HDPE Grain Drying Tarpaulin Sheet (24x18 ft, 250 GSM)',
    categoryKey: 'consumables',
    unitKey: 'pkt',
    standardCost: 1850.0,
    reorderLevel: 5,
    description: 'Waterproof UV-stabilized threshing floor drying tarpaulin for harvested paddy and maize.',
    cropAliases: ['Paddy (Rice)', 'Maize', 'Groundnut'],
    matchExisting: /tarpaulin/i
  },
  {
    catalogKey: 'CROP-REQ-PADDY-MAT-TRAYS',
    name: 'Paddy Mat-Nursery Trays & Grain Moisture Pouch Kit',
    categoryKey: 'consumables',
    unitKey: 'pkt',
    standardCost: 740.0,
    reorderLevel: 10,
    description: 'Rigid nursery seedling mat trays for mechanical rice transplanters and harvest sampling pouches.',
    cropAliases: ['Paddy (Rice)'],
    matchExisting: /mat-nursery|nursery\s*tray/i
  },
  {
    catalogKey: 'CROP-REQ-MOP-POTASH',
    name: 'Muriate of Potash (MOP 60% K2O - 50kg)',
    categoryKey: 'fertilizers',
    unitKey: 'bag',
    standardCost: 1700.0,
    reorderLevel: 20,
    description: 'Potassium fertilizer essential for paddy grain filling, stalk strength, cotton boll weight, and cane sugar recovery.',
    cropAliases: ['Paddy (Rice)', 'Cotton', 'Maize', 'Sugarcane', 'Chilli', 'Tomato'],
    matchExisting: /muriate\s*of\s*potash|mop\s*60%/i
  },
  {
    catalogKey: 'CROP-REQ-ZINC-SULPHATE',
    name: 'Zinc Sulphate Monohydrate (33% Zn - Khaira Control)',
    categoryKey: 'fertilizers',
    unitKey: 'kg',
    standardCost: 95.0,
    reorderLevel: 25,
    description: 'Micronutrient fertilizer curing Khaira disease in paddy nurseries/fields and zinc deficiency in maize.',
    cropAliases: ['Paddy (Rice)', 'Maize'],
    matchExisting: /zinc\s*sulphate/i
  },
  {
    catalogKey: 'CROP-REQ-PADDY-CARTAP',
    name: 'Cartap Hydrochloride 50% SP (Paddy Stem Borer)',
    categoryKey: 'pesticides',
    unitKey: 'kg',
    standardCost: 820.0,
    reorderLevel: 10,
    description: 'Systemic insecticide controlling yellow stem borer and leaf folder during paddy tillering stage.',
    cropAliases: ['Paddy (Rice)'],
    matchExisting: /cartap\s*hydrochloride/i
  },
  {
    catalogKey: 'CROP-REQ-PADDY-PRETILACHLOR',
    name: 'Pretilachlor 50% EC Pre-Emergence Paddy Herbicide',
    categoryKey: 'sprayer',
    unitKey: 'litre',
    standardCost: 640.0,
    reorderLevel: 8,
    description: 'Selective pre-emergence weedicide sprayer chemical applied 3–5 days after paddy transplanting.',
    cropAliases: ['Paddy (Rice)'],
    matchExisting: /pretilachlor/i
  },
  {
    catalogKey: 'CROP-REQ-GUNNY-BAGS',
    name: 'Woven PP Harvest Gunny & Grain Storage Bags (50kg)',
    categoryKey: 'consumables',
    unitKey: 'pkt',
    standardCost: 680.0,
    reorderLevel: 15,
    description: 'Heavy-duty woven harvest sacks for paddy grain, maize cobs, and groundnut pod storage.',
    cropAliases: ['Paddy (Rice)', 'Maize', 'Groundnut'],
    matchExisting: /gunny|harvest.*storage\s*bags/i
  },

  // ── Cotton ────────────────────────────────────────────────────────────────
  {
    catalogKey: 'CROP-REQ-COTTON-CULTIVATOR-PLANTER',
    name: 'Tractor Inter-Row Cultivator Tine & Seed Planter Plate Kit',
    categoryKey: 'spare',
    unitKey: 'pkt',
    standardCost: 2850.0,
    reorderLevel: 4,
    description: 'Tractor-mounted cultivator shovels and pneumatic planter metering plates for cotton sowing and weeding.',
    cropAliases: ['Cotton'],
    matchExisting: /cultivator\s*tine|planter\s*plate/i
  },
  {
    catalogKey: 'CROP-REQ-IMIDACLOPRID',
    name: 'Imidacloprid 17.8% SL (Aphids & Sucking Pest Control)',
    categoryKey: 'pesticides',
    unitKey: 'litre',
    standardCost: 1150.0,
    reorderLevel: 10,
    description: 'Systemic insecticide controlling aphids, jassids, thrips, and whiteflies in cotton, chilli, and tomato.',
    cropAliases: ['Paddy (Rice)', 'Cotton', 'Chilli', 'Tomato'],
    matchExisting: /imidacloprid/i
  },
  {
    catalogKey: 'CROP-REQ-COTTON-BOLLWORM',
    name: 'Profenofos 40% + Cypermethrin 4% EC (Bollworm Control)',
    categoryKey: 'pesticides',
    unitKey: 'litre',
    standardCost: 780.0,
    reorderLevel: 8,
    description: 'Dual-action insecticide targeting pink bollworm and spotted bollworm in cotton parcels.',
    cropAliases: ['Cotton'],
    matchExisting: /profenofos|bollworm/i
  },
  {
    catalogKey: 'CROP-REQ-COTTON-PLANOFIX',
    name: 'Planofix & Boron Cotton Boll Retention Foliar Spray',
    categoryKey: 'sprayer',
    unitKey: 'litre',
    standardCost: 490.0,
    reorderLevel: 10,
    description: 'Plant growth regulator and boron foliar sprayer chemical preventing square and boll drop in cotton.',
    cropAliases: ['Cotton'],
    matchExisting: /planofix|boll\s*retention/i
  },
  {
    catalogKey: 'CROP-REQ-COTTON-PICKING-BAGS',
    name: 'Cotton Picking Canvas Apron Bags & Baling Twine',
    categoryKey: 'consumables',
    unitKey: 'pkt',
    standardCost: 520.0,
    reorderLevel: 12,
    description: 'Breathable cotton picking apron bags and natural twine for clean, impurity-free cotton harvesting.',
    cropAliases: ['Cotton'],
    matchExisting: /picking.*bags|baling\s*twine/i
  },

  // ── Chilli ────────────────────────────────────────────────────────────────
  {
    catalogKey: 'CROP-REQ-CHILLI-SEEDS',
    name: 'Chilli Hybrid Seeds (Teja S-17 Export Grade)',
    categoryKey: 'seeds',
    unitKey: 'pkt',
    standardCost: 680.0,
    reorderLevel: 15,
    description: 'High-pungency Teja red chilli hybrid seeds suited for pro-tray nursery raising and drip beds.',
    cropAliases: ['Chilli'],
    matchExisting: /chilli.*seed|teja\s*s-17/i
  },
  {
    catalogKey: 'CROP-REQ-NPK-19-19-19',
    name: '19-19-19 Water Soluble NPK Drip Fertilizer (25kg)',
    categoryKey: 'fertilizers',
    unitKey: 'bag',
    standardCost: 2150.0,
    reorderLevel: 10,
    description: '100% water-soluble balanced NPK fertigation fertilizer for drip-irrigated chilli and tomato fields.',
    cropAliases: ['Chilli', 'Tomato'],
    matchExisting: /19-19-19/i
  },
  {
    catalogKey: 'CROP-REQ-CHILLI-FIPRONIL',
    name: 'Fipronil 5% SC (Chilli Thrips & Mites Control)',
    categoryKey: 'pesticides',
    unitKey: 'litre',
    standardCost: 920.0,
    reorderLevel: 10,
    description: 'Targeted insecticide preventing thrips leaf curl and mite damage in chilli plantations.',
    cropAliases: ['Paddy (Rice)', 'Chilli'],
    matchExisting: /fipronil/i
  },
  {
    catalogKey: 'CROP-REQ-MANCOZEB',
    name: 'Mancozeb 75% WP Broad-Spectrum Contact Fungicide',
    categoryKey: 'pesticides',
    unitKey: 'kg',
    standardCost: 380.0,
    reorderLevel: 12,
    description: 'Protective fungicide for fruit rot/die-back in chilli, blight in tomato, and tikka leaf spot in groundnut.',
    cropAliases: ['Chilli', 'Tomato', 'Groundnut'],
    matchExisting: /mancozeb/i
  },
  {
    catalogKey: 'CROP-REQ-BED-MAKER-DRIP',
    name: 'Tractor Raised-Bed Maker Roller & Venturi Drip Kit',
    categoryKey: 'spare',
    unitKey: 'pkt',
    standardCost: 3400.0,
    reorderLevel: 4,
    description: 'Tractor-hitched bed shaper blades, mulch layer rollers, and Venturi fertigation injector kit.',
    cropAliases: ['Chilli', 'Tomato'],
    matchExisting: /bed\s*maker|venturi\s*drip/i
  },
  {
    catalogKey: 'CROP-REQ-UV-MULCH-FILM',
    name: 'Silver-Black UV Mulch Film Roll (30 Micron, 400m)',
    categoryKey: 'consumables',
    unitKey: 'pkt',
    standardCost: 2100.0,
    reorderLevel: 6,
    description: 'Moisture-retaining reflective UV plastic mulch roll for raised-bed chilli and tomato cultivation.',
    cropAliases: ['Chilli', 'Tomato'],
    matchExisting: /mulch\s*film/i
  },

  // ── Groundnut ─────────────────────────────────────────────────────────────
  {
    catalogKey: 'CROP-REQ-GROUNDNUT-SEEDS',
    name: 'Groundnut Certified Kernel Seeds (Kadiri-6 / TMV-2)',
    categoryKey: 'seeds',
    unitKey: 'bag',
    standardCost: 2950.0,
    reorderLevel: 12,
    description: 'High oil-content certified groundnut sowing pods with uniform germination and pegging vigor.',
    cropAliases: ['Groundnut'],
    matchExisting: /groundnut.*seed|kadiri-6|tmv-2/i
  },
  {
    catalogKey: 'CROP-REQ-GROUNDNUT-GYPSUM',
    name: 'Agricultural Gypsum (Calcium Sulphate 50kg)',
    categoryKey: 'fertilizers',
    unitKey: 'bag',
    standardCost: 360.0,
    reorderLevel: 25,
    description: 'Calcium and sulphur soil conditioner applied during groundnut flowering for bold kernel formation.',
    cropAliases: ['Groundnut'],
    matchExisting: /gypsum|calcium\s*sulphate/i
  },
  {
    catalogKey: 'CROP-REQ-GROUNDNUT-RHIZOBIUM',
    name: 'Rhizobium & PSB Liquid Bio-Fertilizer Culture',
    categoryKey: 'fertilizers',
    unitKey: 'litre',
    standardCost: 240.0,
    reorderLevel: 10,
    description: 'Nitrogen-fixing and phosphorus-solubilizing bio-fertilizer for groundnut seed dressing.',
    cropAliases: ['Groundnut'],
    matchExisting: /rhizobium/i
  },
  {
    catalogKey: 'CROP-REQ-PENDIMETHALIN',
    name: 'Pendimethalin 30% EC Pre-Emergence Weedicide Spray',
    categoryKey: 'sprayer',
    unitKey: 'litre',
    standardCost: 580.0,
    reorderLevel: 10,
    description: 'Pre-emergence sprayer herbicide controlling annual grasses and broadleaf weeds in groundnut and cotton.',
    cropAliases: ['Groundnut', 'Cotton'],
    matchExisting: /pendimethalin/i
  },
  {
    catalogKey: 'CROP-REQ-GROUNDNUT-DIGGER',
    name: 'Tractor Groundnut Digger Blade & Seed Drill Tube Kit',
    categoryKey: 'spare',
    unitKey: 'pkt',
    standardCost: 2650.0,
    reorderLevel: 4,
    description: 'Tractor-drawn groundnut pod digger share blade and precision seed drill delivery tubes.',
    cropAliases: ['Groundnut'],
    matchExisting: /groundnut\s*digger|seed\s*drill\s*tube/i
  },

  // ── Maize ─────────────────────────────────────────────────────────────────
  {
    catalogKey: 'CROP-REQ-MAIZE-SEEDS',
    name: 'Maize Hybrid Seeds (NK 6240 Yellow Dent Corn)',
    categoryKey: 'seeds',
    unitKey: 'pkt',
    standardCost: 850.0,
    reorderLevel: 15,
    description: 'Drought-tolerant high-yielding hybrid maize seed with strong stalk standability and full cob fill.',
    cropAliases: ['Maize'],
    matchExisting: /maize.*seed|nk\s*6240/i
  },
  {
    catalogKey: 'CROP-REQ-MAIZE-EMAMECTIN',
    name: 'Emamectin Benzoate 5% SG (Fall Armyworm Control)',
    categoryKey: 'pesticides',
    unitKey: 'kg',
    standardCost: 1450.0,
    reorderLevel: 8,
    description: 'Water-soluble granular insecticide highly effective against Fall Armyworm and cob borer in maize.',
    cropAliases: ['Maize'],
    matchExisting: /emamectin|armyworm/i
  },
  {
    catalogKey: 'CROP-REQ-ATRAZINE',
    name: 'Atrazine 50% WP Selective Herbicide Spray',
    categoryKey: 'sprayer',
    unitKey: 'kg',
    standardCost: 420.0,
    reorderLevel: 10,
    description: 'Selective pre- and early post-emergence sprayer chemical for weed control in maize and sugarcane.',
    cropAliases: ['Maize', 'Sugarcane'],
    matchExisting: /atrazine/i
  },
  {
    catalogKey: 'CROP-REQ-MAIZE-PLANTER-SHELLER',
    name: 'Tractor Maize Planter Metering Disc & Sheller Belt Kit',
    categoryKey: 'spare',
    unitKey: 'pkt',
    standardCost: 2100.0,
    reorderLevel: 4,
    description: 'Tractor planter seed spacing discs and PTO-driven maize cob sheller drum belt assembly.',
    cropAliases: ['Maize'],
    matchExisting: /maize\s*planter|sheller\s*belt/i
  },

  // ── Tomato ────────────────────────────────────────────────────────────────
  {
    catalogKey: 'CROP-REQ-TOMATO-SEEDS',
    name: 'Tomato F1 Hybrid Seeds (Arka Rakshak)',
    categoryKey: 'seeds',
    unitKey: 'pkt',
    standardCost: 780.0,
    reorderLevel: 12,
    description: 'Triple-disease resistant F1 hybrid tomato seed variety with firm deep-red fruits.',
    cropAliases: ['Tomato'],
    matchExisting: /tomato.*seed|arka\s*rakshak/i
  },
  {
    catalogKey: 'CROP-REQ-CALCIUM-NITRATE',
    name: 'Calcium Nitrate + Boron Fertigation Grade (25kg)',
    categoryKey: 'fertilizers',
    unitKey: 'bag',
    standardCost: 1650.0,
    reorderLevel: 10,
    description: 'Prevents blossom-end rot and improves fruit firmness and shelf life in tomato and chilli.',
    cropAliases: ['Tomato', 'Chilli'],
    matchExisting: /calcium\s*nitrate/i
  },
  {
    catalogKey: 'CROP-REQ-TOMATO-FUNGICIDE',
    name: 'Azoxystrobin + Difenoconazole Blight Fungicide',
    categoryKey: 'pesticides',
    unitKey: 'litre',
    standardCost: 1850.0,
    reorderLevel: 6,
    description: 'Dual systemic fungicide controlling early and late blight in tomato crops.',
    cropAliases: ['Tomato'],
    matchExisting: /azoxystrobin|difenoconazole/i
  },
  {
    catalogKey: 'CROP-REQ-FOLIAR-MICRONUTRIENT',
    name: 'Chelated Multi-Micronutrient & Spreader Foliar Spray',
    categoryKey: 'sprayer',
    unitKey: 'litre',
    standardCost: 410.0,
    reorderLevel: 12,
    description: 'Liquid Zn-Fe-B-Mn foliar spray with silicone spreader for Paddy, Tomato, Chilli, and Cotton.',
    cropAliases: ['Paddy (Rice)', 'Tomato', 'Chilli', 'Cotton'],
    matchExisting: /chelated.*micronutrient|foliar\s*spray/i
  },
  {
    catalogKey: 'CROP-REQ-TOMATO-CRATES-TRELLIS',
    name: 'Trellis Staking Ties & Ventilated Harvest Crates',
    categoryKey: 'consumables',
    unitKey: 'pkt',
    standardCost: 1250.0,
    reorderLevel: 8,
    description: 'Plant staking twine and ventilated plastic harvest crates for bruise-free tomato handling.',
    cropAliases: ['Tomato'],
    matchExisting: /trellis|harvest\s*crates/i
  },

  // ── Sugarcane ─────────────────────────────────────────────────────────────
  {
    catalogKey: 'CROP-REQ-SUGARCANE-SETTS',
    name: 'Sugarcane Certified Nursery Setts (Co-86032 Treated)',
    categoryKey: 'seeds',
    unitKey: 'qtl',
    standardCost: 480.0,
    reorderLevel: 20,
    description: 'High-sucrose red-rot tolerant two-bud treated sugarcane planting material.',
    cropAliases: ['Sugarcane'],
    matchExisting: /sugarcane.*sett|co-86032/i
  },
  {
    catalogKey: 'CROP-REQ-SSP-SULPHUR',
    name: 'Single Super Phosphate (SSP 16% P2O5 + Sulphur - 50kg)',
    categoryKey: 'fertilizers',
    unitKey: 'bag',
    standardCost: 490.0,
    reorderLevel: 25,
    description: 'Basal phosphorus, calcium, and sulphur nutrition supporting deep sugarcane root tillering.',
    cropAliases: ['Paddy (Rice)', 'Sugarcane'],
    matchExisting: /single\s*super\s*phosphate|ssp\s*16%/i
  },
  {
    catalogKey: 'CROP-REQ-CARBENDAZIM',
    name: 'Carbendazim 50% WP Sett & Seed Treatment Fungicide',
    categoryKey: 'pesticides',
    unitKey: 'kg',
    standardCost: 560.0,
    reorderLevel: 10,
    description: 'Systemic fungicide used for sugarcane sett dip against red rot and pineapple disease.',
    cropAliases: ['Sugarcane'],
    matchExisting: /carbendazim/i
  },
  {
    catalogKey: 'CROP-REQ-SUGARCANE-SUBSOILER',
    name: 'Heavy Tractor Deep Subsoiler & Cane Ridger Blade Set',
    categoryKey: 'spare',
    unitKey: 'pkt',
    standardCost: 4200.0,
    reorderLevel: 3,
    description: 'Heavy-duty tractor subsoiler tines and deep furrow ridger wings for sugarcane trench planting.',
    cropAliases: ['Sugarcane'],
    matchExisting: /subsoiler|cane\s*ridger/i
  },
  {
    catalogKey: 'CROP-REQ-SUGARCANE-TWINE',
    name: 'Cane Propping Poly Twine & Field Harvest Knives',
    categoryKey: 'consumables',
    unitKey: 'pkt',
    standardCost: 440.0,
    reorderLevel: 10,
    description: 'UV-stabilized propping twine to prevent lodging and carbon-steel cane harvest knives.',
    cropAliases: ['Sugarcane'],
    matchExisting: /propping.*twine|cane\s*harvest\s*knives/i
  },

  // ── CORN (Maize / Sweet Corn) ──────────────────────────────────────────────
  {
    catalogKey: 'CROP-REQ-CORN-HYBRID-SEED',
    name: 'Pioneer 3396 / NK 6240 Hybrid Corn Seeds',
    categoryKey: 'seeds',
    unitKey: 'bag',
    standardCost: 1480.0,
    reorderLevel: 12,
    description: 'High-yield single-cross yellow corn hybrid seeds for Kharif and Rabi.',
    cropAliases: ['Corn'],
    matchExisting: /pioneer\s*3396|nk\s*6240.*corn/i
  },
  {
    catalogKey: 'CROP-REQ-CORN-ATRAZINE',
    name: 'Atrazine 50% WP Pre-Emergence Herbicide',
    categoryKey: 'pesticides',
    unitKey: 'kg',
    standardCost: 460.0,
    reorderLevel: 12,
    description: 'Selective pre-emergence herbicide for broadleaf and grassy weed control in corn.',
    cropAliases: ['Corn'],
    matchExisting: /atrazine\s*50/i
  },
  {
    catalogKey: 'CROP-REQ-CORN-ZINC-SULPHATE',
    name: 'Zinc Sulphate Heptahydrate (21% Zn)',
    categoryKey: 'fertilizers',
    unitKey: 'bag',
    standardCost: 680.0,
    reorderLevel: 10,
    description: 'Micronutrient fertilizer to prevent white-bud zinc deficiency in corn.',
    cropAliases: ['Corn'],
    matchExisting: /zinc\s*sulphate\s*heptahydrate/i
  },
  {
    catalogKey: 'CROP-REQ-CORN-PLANTER-PLATE',
    name: 'Tractor Seed-Cum-Fertilizer Planter & Corn Sheller Kit',
    categoryKey: 'spare',
    unitKey: 'pkt',
    standardCost: 1950.0,
    reorderLevel: 4,
    description: 'Precision corn metering plates and tractor-mounted planter furrow openers.',
    cropAliases: ['Corn'],
    matchExisting: /corn\s*sheller|planter.*plate/i
  },

  // ── APPLE (Orchard / Horticulture) ─────────────────────────────────────────
  {
    catalogKey: 'CROP-REQ-APPLE-SAPLINGS',
    name: 'Royal Delicious Grafted Apple Saplings (M9/MM106)',
    categoryKey: 'seeds',
    unitKey: 'pkt',
    standardCost: 350.0,
    reorderLevel: 25,
    description: 'Certified high-density grafted apple rootstock saplings for orchard planting.',
    cropAliases: ['Apple'],
    matchExisting: /royal\s*delicious.*sapling/i
  },
  {
    catalogKey: 'CROP-REQ-APPLE-HORTICULTURE-OIL',
    name: 'Horticultural Mineral Spray Oil (Dormant Spray)',
    categoryKey: 'pesticides',
    unitKey: 'ltr',
    standardCost: 520.0,
    reorderLevel: 15,
    description: 'Winter dormant spray oil for San Jose scale and overwintering mite control in apple.',
    cropAliases: ['Apple'],
    matchExisting: /horticultural\s*mineral\s*spray\s*oil/i
  },
  {
    catalogKey: 'CROP-REQ-APPLE-BORON-CALCIUM',
    name: 'Chelated Calcium + Boron Orchard Foliar Spray',
    categoryKey: 'fertilizers',
    unitKey: 'kg',
    standardCost: 790.0,
    reorderLevel: 10,
    description: 'Foliar nutrition for apple fruit set, firmness, and bitter-pit prevention.',
    cropAliases: ['Apple'],
    matchExisting: /calcium\s*\+\s*boron.*orchard/i
  },
  {
    catalogKey: 'CROP-REQ-APPLE-PRUNING-KIT',
    name: 'Orchard Pruning Secateurs, Grafting Knife & Lopper Set',
    categoryKey: 'spare',
    unitKey: 'pkt',
    standardCost: 1150.0,
    reorderLevel: 6,
    description: 'Heavy-duty bypass secateurs and canopy pruning tools for apple orchards.',
    cropAliases: ['Apple'],
    matchExisting: /pruning\s*secateurs|lopper\s*set/i
  },

  // ── POTATO ─────────────────────────────────────────────────────────────────
  {
    catalogKey: 'CROP-REQ-POTATO-SEED-TUBERS',
    name: 'Kufri Jyoti Certified Potato Seed Tubers',
    categoryKey: 'seeds',
    unitKey: 'bag',
    standardCost: 1850.0,
    reorderLevel: 15,
    description: 'Disease-free graded potato seed tubers with high blight tolerance.',
    cropAliases: ['Potato'],
    matchExisting: /kufri\s*jyoti.*tuber/i
  },
  {
    catalogKey: 'CROP-REQ-POTATO-MANCOZEB',
    name: 'Mancozeb 75% WP + Cymoxanil Late Blight Fungicide',
    categoryKey: 'pesticides',
    unitKey: 'kg',
    standardCost: 690.0,
    reorderLevel: 12,
    description: 'Protective and curative fungicide against early and late blight in potato.',
    cropAliases: ['Potato'],
    matchExisting: /mancozeb.*cymoxanil/i
  },
  {
    catalogKey: 'CROP-REQ-POTATO-MOP',
    name: 'Muriate of Potash (MOP 60% K2O) Tuber Grade',
    categoryKey: 'fertilizers',
    unitKey: 'bag',
    standardCost: 1650.0,
    reorderLevel: 10,
    description: 'Potassium fertilizer essential for potato tuber bulking and starch quality.',
    cropAliases: ['Potato'],
    matchExisting: /muriate\s*of\s*potash.*tuber/i
  },
  {
    catalogKey: 'CROP-REQ-POTATO-RIDGER',
    name: 'Tractor Potato Ridger & Earthing-Up Tyne Set',
    categoryKey: 'spare',
    unitKey: 'pkt',
    standardCost: 2400.0,
    reorderLevel: 3,
    description: 'Tractor-mounted double-row ridger wings for potato ridge formation and earthing-up.',
    cropAliases: ['Potato'],
    matchExisting: /potato\s*ridger/i
  },

  // ── ONION / ONIONS ─────────────────────────────────────────────────────────
  {
    catalogKey: 'CROP-REQ-ONION-SEEDS',
    name: 'Agrifound Dark Red / Bhima Super Onion Seeds',
    categoryKey: 'seeds',
    unitKey: 'kg',
    standardCost: 1900.0,
    reorderLevel: 10,
    description: 'High-pungency red bulb onion seeds suitable for Kharif and Rabi.',
    cropAliases: ['Onion', 'Onions'],
    matchExisting: /agrifound\s*dark\s*red|bhima\s*super/i
  },
  {
    catalogKey: 'CROP-REQ-ONION-PENDIMETHALIN',
    name: 'Pendimethalin 30% EC + Oxyfluorfen Weedicide',
    categoryKey: 'pesticides',
    unitKey: 'ltr',
    standardCost: 620.0,
    reorderLevel: 12,
    description: 'Pre-emergence herbicide for clean weed-free onion nursery and transplanted beds.',
    cropAliases: ['Onion', 'Onions'],
    matchExisting: /pendimethalin.*oxyfluorfen/i
  },
  {
    catalogKey: 'CROP-REQ-ONION-SULPHUR',
    name: 'Bentoniite Sulphur 90% WDG (Bulb Enhancer)',
    categoryKey: 'fertilizers',
    unitKey: 'bag',
    standardCost: 820.0,
    reorderLevel: 10,
    description: 'Sulphur nutrient source for onion bulb size, colour, and storage shelf-life.',
    cropAliases: ['Onion', 'Onions'],
    matchExisting: /sulphur\s*90%.*bulb/i
  },
  {
    catalogKey: 'CROP-REQ-ONION-DRIP-TAPE',
    name: 'Inline Drip Irrigation Lateral Pipe & Micro-Sprinkler Kit',
    categoryKey: 'spare',
    unitKey: 'pkt',
    standardCost: 2250.0,
    reorderLevel: 5,
    description: '16mm inline drip tape and micro-sprinkler fittings for uniform onion bulb moisture.',
    cropAliases: ['Onion', 'Onions'],
    matchExisting: /drip.*micro-sprinkler/i
  }
];

function resolveCategory(categoryKey, categories = []) {
  const byMatch = categories.find((c) => {
    const n = String(c?.name || '').toLowerCase();
    if (categoryKey === 'seeds') return n.includes('seed');
    if (categoryKey === 'fertilizers') return n.includes('fertil');
    if (categoryKey === 'pesticides') return n.includes('pestic');
    if (categoryKey === 'sprayer') return n.includes('spray') || n.includes('chem');
    if (categoryKey === 'spare') return n.includes('spare') || n.includes('part') || n.includes('machin') || n.includes('tractor');
    if (categoryKey === 'consumables') return n.includes('consum');
    return false;
  });
  if (byMatch) {
    return { categoryId: byMatch.id, categoryName: byMatch.name };
  }
  const fallbackNames = {
    seeds: { id: 1, name: 'Seeds' },
    fertilizers: { id: 2, name: 'Fertilizers' },
    pesticides: { id: 3, name: 'Pesticides' },
    sprayer: { id: 4, name: 'Sprayer Chemicals' },
    spare: { id: 5, name: 'Spare Parts' },
    consumables: { id: 6, name: 'Consumables' }
  };
  const fb = fallbackNames[categoryKey] || fallbackNames.consumables;
  return { categoryId: fb.id, categoryName: fb.name };
}

function resolveUnit(unitKey, units = []) {
  const byMatch = units.find((u) => {
    const name = String(u?.name || '').toLowerCase();
    const short = String(u?.shortCode || '').toLowerCase();
    if (unitKey === 'kg') return short === 'kg' || name.includes('kilogram');
    if (unitKey === 'bag') return short.includes('bag') || name.includes('bag');
    if (unitKey === 'litre') return short === 'l' || short.includes('lit') || name.includes('lit');
    if (unitKey === 'qtl') return short.includes('qtl') || short.includes('quintal') || name.includes('quintal');
    if (unitKey === 'pkt') return short.includes('pkt') || short.includes('packet') || name.includes('packet');
    return false;
  });
  if (byMatch) {
    return {
      unitId: byMatch.id,
      unitName: byMatch.name,
      unitShortCode: byMatch.shortCode
    };
  }
  const fallbackUnits = {
    kg: { unitId: 1, unitName: 'Kilograms', unitShortCode: 'kg' },
    bag: { unitId: 2, unitName: 'Bags', unitShortCode: 'bag' },
    litre: { unitId: 3, unitName: 'Litres', unitShortCode: 'L' },
    qtl: { unitId: 4, unitName: 'Quintals', unitShortCode: 'qtl' },
    pkt: { unitId: 5, unitName: 'Packets', unitShortCode: 'pkt' }
  };
  return fallbackUnits[unitKey] || fallbackUnits.pkt;
}

function mapAliasesToLiveCrops(aliases = [], liveCrops = []) {
  if (!Array.isArray(liveCrops) || liveCrops.length === 0) return aliases;
  const resolved = [];
  aliases.forEach((alias) => {
    const match = liveCrops.find((c) => cropNamesMatch(c?.cropName || c?.name, alias));
    const targetName = match ? (match.cropName || match.name) : alias;
    if (targetName && !resolved.includes(targetName)) {
      resolved.push(targetName);
    }
  });
  return resolved;
}

function inferCropsForProduct(product, liveCrops = [], savedLinks = {}) {
  const codeKey = String(product?.code || '').trim().toUpperCase();
  const idKey = product?.id != null ? `ID:${product.id}` : '';
  if (codeKey && Array.isArray(savedLinks[codeKey])) {
    return savedLinks[codeKey];
  }
  if (idKey && Array.isArray(savedLinks[idKey])) {
    return savedLinks[idKey];
  }

  const matched = new Set();
  const hay = `${product?.code || ''} ${product?.name || ''} ${product?.description || ''}`;

  for (const rule of EXISTING_PRODUCT_CROP_RULES) {
    if (rule.match(product)) {
      mapAliasesToLiveCrops(rule.crops, liveCrops).forEach((c) => matched.add(c));
    }
  }

  for (const tpl of CROP_REQUIREMENT_TEMPLATES) {
    if (tpl.matchExisting && tpl.matchExisting.test(hay)) {
      mapAliasesToLiveCrops(tpl.cropAliases, liveCrops).forEach((c) => matched.add(c));
    }
  }

  // Also check if any crop name from the Crops module appears directly in product name/description
  for (const crop of liveCrops) {
    const cName = String(crop?.cropName || crop?.name || '').trim();
    const token = normalizeCropToken(cName);
    if (token && hay.toLowerCase().includes(token)) {
      matched.add(cName);
    }
  }

  // Shared tractor spares / general fertilizers apply to any custom crop in Crops module as well
  if (/tractor|oil\s*filter|urea|dap\s*complex/i.test(hay)) {
    liveCrops.forEach((c) => {
      const cName = String(c?.cropName || c?.name || '').trim();
      if (cName) matched.add(cName);
    });
  }

  return Array.from(matched);
}

/**
 * Combines live backend products with crop-specific requirement products so that
 * every crop in the Crops module shows all required agricultural inputs & machinery spares.
 */
export function buildCropLinkedProducts({
  backendProducts = [],
  crops = [],
  categories = [],
  units = []
}) {
  const savedLinks = getSavedProductCropLinks();
  const overrides = getCatalogOverrides();

  const usedCodes = new Set();
  let maxPrdNum = 0;

  const trackCode = (code) => {
    const clean = String(code || '').trim().toUpperCase();
    if (!clean) return;
    usedCodes.add(clean);
    const m = clean.match(/^PRD-(\d+)$/);
    if (m) {
      maxPrdNum = Math.max(maxPrdNum, Number(m[1]));
    }
  };

  // 1. Enrich live backend products with applicable crops
  const enrichedBackend = backendProducts.map((p) => {
    trackCode(p.code);
    return {
      ...p,
      applicableCrops: inferCropsForProduct(p, crops, savedLinks),
      isCropCatalogItem: false
    };
  });

  const nextCode = () => {
    maxPrdNum += 1;
    let candidate = `PRD-${String(maxPrdNum).padStart(3, '0')}`;
    while (usedCodes.has(candidate.toUpperCase())) {
      maxPrdNum += 1;
      candidate = `PRD-${String(maxPrdNum).padStart(3, '0')}`;
    }
    usedCodes.add(candidate.toUpperCase());
    return candidate;
  };

  // 2. Append missing crop requirement products from CROP_REQUIREMENT_TEMPLATES
  const catalogAdditions = [];
  let syntheticIdCounter = 10001;

  for (const tpl of CROP_REQUIREMENT_TEMPLATES) {
    // Skip if already present in live backend products
    const alreadyInBackend = enrichedBackend.some(
      (p) =>
        (tpl.matchExisting && tpl.matchExisting.test(`${p.name} ${p.description}`)) ||
        String(p.name || '').trim().toLowerCase() === tpl.name.trim().toLowerCase()
    );
    if (alreadyInBackend) continue;

    const override = overrides[tpl.catalogKey.toUpperCase()] || {};
    if (override.deleted) continue;

    const cat = resolveCategory(tpl.categoryKey, categories);
    const unit = resolveUnit(tpl.unitKey, units);
    const assignedCode = override.code || nextCode();
    trackCode(assignedCode);

    const savedForCode = savedLinks[assignedCode.toUpperCase()] || savedLinks[tpl.catalogKey.toUpperCase()];
    const applicableCrops = Array.isArray(savedForCode)
      ? savedForCode
      : mapAliasesToLiveCrops(tpl.cropAliases, crops);

    const status = override.status || 'Active';
    catalogAdditions.push({
      id: syntheticIdCounter++,
      catalogKey: tpl.catalogKey,
      code: assignedCode,
      name: override.name ?? tpl.name,
      categoryId: override.categoryId ?? cat.categoryId,
      categoryName: override.categoryName ?? cat.categoryName,
      unitId: override.unitId ?? unit.unitId,
      unitName: override.unitName ?? unit.unitName,
      unitShortCode: override.unitShortCode ?? unit.unitShortCode,
      standardCost: override.standardCost ?? tpl.standardCost,
      reorderLevel: override.reorderLevel ?? tpl.reorderLevel,
      description: override.description ?? tpl.description,
      status,
      isActive: status !== 'Inactive',
      applicableCrops,
      isCropCatalogItem: true
    });
  }

  // 3. Ensure any custom crop added in Crops module has at least a dedicated Certified Seeds product
  const combinedSoFar = [...enrichedBackend, ...catalogAdditions];
  for (const crop of crops) {
    const cName = String(crop?.cropName || crop?.name || '').trim();
    if (!cName) continue;
    const hasSeedProduct = combinedSoFar.some(
      (p) =>
        String(p.categoryName || '').toLowerCase().includes('seed') &&
        (p.applicableCrops || []).some((c) => cropNamesMatch(c, cName))
    );
    if (!hasSeedProduct) {
      const customKey = `CROP-REQ-CUSTOM-${normalizeCropToken(cName).replace(/\s+/g, '-').toUpperCase()}`;
      const override = overrides[customKey] || {};
      if (!override.deleted) {
        const cat = resolveCategory('seeds', categories);
        const unit = resolveUnit('bag', units);
        const assignedCode = override.code || nextCode();
        trackCode(assignedCode);
        const status = override.status || 'Active';
        catalogAdditions.push({
          id: syntheticIdCounter++,
          catalogKey: customKey,
          code: assignedCode,
          name: override.name ?? `${cName} Certified High-Yield Seeds`,
          categoryId: override.categoryId ?? cat.categoryId,
          categoryName: override.categoryName ?? cat.categoryName,
          unitId: override.unitId ?? unit.unitId,
          unitName: override.unitName ?? unit.unitName,
          unitShortCode: override.unitShortCode ?? unit.unitShortCode,
          standardCost: override.standardCost ?? 950.0,
          reorderLevel: override.reorderLevel ?? 10,
          description: override.description ?? `Certified planting seeds required for ${cName} cultivation.`,
          status,
          isActive: status !== 'Inactive',
          applicableCrops: [cName],
          isCropCatalogItem: true
        });
      }
    }
  }

  return [...enrichedBackend, ...catalogAdditions];
}
