import assert from 'node:assert/strict';
import {
  buildCropLinkedProducts,
  cropNamesMatch
} from '../src/Masters/Products/cropProductRequirements.js';

const mockCategories = [
  { id: 1, name: 'Seeds' },
  { id: 2, name: 'Fertilizers' },
  { id: 3, name: 'Pesticides' },
  { id: 4, name: 'Sprayer chemicals' },
  { id: 5, name: 'Spare parts' },
  { id: 6, name: 'Consumables' }
];

const mockUnits = [
  { id: 1, name: 'Kilograms', shortCode: 'kg' },
  { id: 2, name: 'Bags', shortCode: 'bag' },
  { id: 3, name: 'Litres', shortCode: 'Litre' },
  { id: 4, name: 'Quintals', shortCode: 'qtl' },
  { id: 5, name: 'Packets', shortCode: 'pkt' }
];

const mockBackendProducts = [
  { id: 1, code: 'PRD-001', name: 'Paddy Certified Seeds (BPT 5204 Samba Masuri)', categoryId: 1, categoryName: 'Seeds', unitId: 2, unitName: 'Bags', unitShortCode: 'bag', standardCost: 850, reorderLevel: 10, description: '', status: 'Active', isActive: true },
  { id: 2, code: 'PRD-002', name: 'Urea Fertilizer Granular (45kg)', categoryId: 2, categoryName: 'Fertilizers', unitId: 2, unitName: 'Bags', unitShortCode: 'bag', standardCost: 270, reorderLevel: 25, description: '', status: 'Active', isActive: true },
  { id: 3, code: 'PRD-003', name: 'DAP Complex Fertilizer 18-46-0 (50kg)', categoryId: 2, categoryName: 'Fertilizers', unitId: 2, unitName: 'Bags', unitShortCode: 'bag', standardCost: 1350, reorderLevel: 15, description: '', status: 'Active', isActive: true },
  { id: 4, code: 'PRD-004', name: 'Chlorpyrifos 20% EC Insecticide', categoryId: 3, categoryName: 'Pesticides', unitId: 3, unitName: 'Litres', unitShortCode: 'Litre', standardCost: 480, reorderLevel: 5, description: '', status: 'Active', isActive: true },
  { id: 5, code: 'PRD-005', name: 'Glyphosate 41% SL Sprayer Chemical', categoryId: 4, categoryName: 'Sprayer chemicals', unitId: 3, unitName: 'Litres', unitShortCode: 'Litre', standardCost: 550, reorderLevel: 8, description: '', status: 'Active', isActive: true },
  { id: 6, code: 'PRD-006', name: 'Mahindra Tractor Oil Filter Cartridge', categoryId: 5, categoryName: 'Spare parts', unitId: 5, unitName: 'Packets', unitShortCode: 'pkt', standardCost: 450, reorderLevel: 4, description: '', status: 'Active', isActive: true },
  { id: 7, code: 'PRD-007', name: 'Drip Lateral Pipe 16mm (100m Roll)', categoryId: 6, categoryName: 'Consumables', unitId: 5, unitName: 'Packets', unitShortCode: 'pkt', standardCost: 1650, reorderLevel: 3, description: '', status: 'Active', isActive: true },
  { id: 8, code: 'PRD-008', name: 'Cotton Hybrid Seeds (Kaveri Jadu)', categoryId: 1, categoryName: 'Seeds', unitId: 5, unitName: 'Packets', unitShortCode: 'pkt', standardCost: 920, reorderLevel: 10, description: '', status: 'Active', isActive: true }
];

const cropsFromModule = [
  { id: 1, cropName: 'Paddy (Rice)' },
  { id: 2, cropName: 'Cotton' },
  { id: 3, cropName: 'Chilli' },
  { id: 4, cropName: 'Groundnut' },
  { id: 5, cropName: 'Maize' },
  { id: 6, cropName: 'Tomato' },
  { id: 7, cropName: 'Sugarcane' },
  { id: 8, cropName: 'Turmeric' }
];

const combined = buildCropLinkedProducts({
  backendProducts: mockBackendProducts,
  crops: cropsFromModule,
  categories: mockCategories,
  units: mockUnits
});

console.log(`Combined products count: ${combined.length}`);

// 1. Unique product codes
const codes = combined.map((p) => p.code);
assert.equal(new Set(codes).size, codes.length, 'Product codes must be unique');

// 2. Every crop in Crops module has Seeds + Fertilizers + Tractor/Spare parts requirements
for (const c of cropsFromModule) {
  const forCrop = combined.filter((p) =>
    (p.applicableCrops || []).some((ac) => cropNamesMatch(ac, c.cropName))
  );
  assert.ok(forCrop.length >= 3, `Expected multiple required products for ${c.cropName}, got ${forCrop.length}`);
  assert.ok(
    forCrop.some((p) => /seed/i.test(p.categoryName)),
    `Expected Seeds requirement for ${c.cropName}`
  );
  assert.ok(
    forCrop.some((p) => /fertil/i.test(p.categoryName)),
    `Expected Fertilizers requirement for ${c.cropName}`
  );
  assert.ok(
    forCrop.some((p) => /tractor/i.test(`${p.name} ${p.description}`)),
    `Expected Tractor/machinery requirement for ${c.cropName}`
  );
}

// 3. Paddy specifically includes tractor/puddler/rotavator/harvester, seeds, fertilizers, pesticides, sprayer chemicals, consumables
const paddyItems = combined.filter((p) =>
  (p.applicableCrops || []).some((ac) => cropNamesMatch(ac, 'Paddy (Rice)'))
);
const paddyCategories = new Set(paddyItems.map((p) => p.categoryName));
for (const expectedCat of ['Seeds', 'Fertilizers', 'Pesticides', 'Sprayer chemicals', 'Spare parts', 'Consumables']) {
  assert.ok(paddyCategories.has(expectedCat), `Expected Paddy requirements to include ${expectedCat}`);
}
const paddyBlob = paddyItems.map((p) => `${p.name} ${p.description}`).join(' | ');
for (const keyword of [
  'Tractor',
  'Puddler',
  'Rotavator',
  'Transplanter',
  'Combine Harvester',
  'Laser Land Leveller',
  'Drum Seeder',
  'Cono Weeder',
  'Paddy Certified Seeds',
  'Daincha',
  'Urea',
  'DAP',
  'Muriate of Potash',
  'Zinc Sulphate',
  'Azolla',
  'Tricyclazole',
  'Propiconazole',
  'Pymetrozine',
  'Chlorantraniliprole',
  'Pretilachlor',
  'Bispyribac',
  'Butachlor',
  'Tarpaulin',
  'Gunny'
]) {
  assert.ok(new RegExp(keyword, 'i').test(paddyBlob), `Expected Paddy requirements to include "${keyword}"`);
}
console.log(`Paddy (Rice) total required items: ${paddyItems.length}`);

console.log('All Crop-to-Product requirement checks passed!');
