/**
 * scripts/seed.js   (`npm run seed`)
 * ----------------------------------------------------------------------------
 * Loads sample associates and products so the app has something to show.
 * Safe to run again: it updates by employeeId / SKU instead of duplicating.
 *
 * Replace these lists with your real staff and catalog. The sample images are
 * illustrations in client/images/products/. imageUrl may also be an https:// photo URL.
 *
 * PSEUDOCODE
 *   connect to MongoDB
 *   FOR each associate → upsert by employeeId
 *   FOR each product   → upsert by SKU
 *   disconnect
 * ----------------------------------------------------------------------------
 */
const config = require('../server/config');
const { connectDB, mongoose } = require('../server/config/db');
const Associate = require('../server/models/Associate');
const Product = require('../server/models/Product');

const associates = [
  { employeeId: 'E1001', name: 'Maya Thompson' },
  { employeeId: 'E1002', name: 'Jordan Ellis' },
  { employeeId: 'E1003', name: 'Priya Nair' },
  { employeeId: 'E1004', name: 'Luis Ortega' },
  { employeeId: 'E1005', name: 'Hannah Brooks' },
  { employeeId: 'E1006', name: 'Devon Carter' },
];

const img = (name) => `/images/products/${name}.svg`;

const products = [
  { sku: 'PNT-0081594905-00', style: '0081594905', name: 'Glen Plaid Brushed Wool Wide-Leg Pant', category: 'Bottoms', color: 'Brown/Tan Multi', size: '00', priceCents: 17250, commissionRate: 0.06, imageUrl: img('pant') },
  { sku: 'VST-0081697922-0', style: '0081697922', name: 'Glen Plaid Wool Twill Vest', category: 'Tops', color: 'Brown/Tan Multi', size: '0', priceCents: 11250, commissionRate: 0.06, imageUrl: img('vest') },
  { sku: 'COT-0081501611-S', style: '0081501611', name: 'Double-Faced Long Wool Coat', category: 'Outerwear', color: 'Midnight Merlot Melange', size: 'S', priceCents: 34900, commissionRate: 0.08, imageUrl: img('coat') },
  { sku: 'SWT-0081422210-M', style: '0081422210', name: 'Cable-Knit Cashmere Sweater', category: 'Knitwear', color: 'Cream', size: 'M', priceCents: 29800, commissionRate: 0.07, imageUrl: img('sweater') },
  { sku: 'SHR-0081330018-S', style: '0081330018', name: 'Silk Button-Front Blouse', category: 'Tops', color: 'Ivory', size: 'S', priceCents: 14800, commissionRate: 0.05, imageUrl: img('blouse') },
  { sku: 'SHO-0081501288-8', style: '0081501288', name: 'Leather Riding Boot', category: 'Footwear', color: 'Dark Brown', size: '8', priceCents: 39500, commissionRate: 0.08, imageUrl: img('boot') },
  { sku: 'ACC-0081045077-OS', style: '0081045077', name: 'Leather Belt', category: 'Accessories', color: 'Cognac', size: 'One Size', priceCents: 6800, commissionRate: 0.10, imageUrl: img('belt') },
  { sku: 'ACC-0081045090-OS', style: '0081045090', name: 'Wool-Cashmere Scarf', category: 'Accessories', color: 'Camel', size: 'One Size', priceCents: 9800, commissionRate: 0.10, imageUrl: img('scarf') },
];

(async () => {
  await connectDB(config.mongoUri);
  for (const a of associates) {
    await Associate.updateOne({ employeeId: a.employeeId }, { $set: a }, { upsert: true, runValidators: true });
  }
  for (const p of products) {
    await Product.updateOne({ sku: p.sku }, { $set: p }, { upsert: true, runValidators: true });
  }
  console.log(`Seeded ${associates.length} associates and ${products.length} products.`);
  await mongoose.disconnect();
})().catch(async (err) => {
  console.error('Seeding failed:', err.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
