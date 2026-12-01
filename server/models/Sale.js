/**
 * server/models/Sale.js
 * ----------------------------------------------------------------------------
 * A completed sale. Sales are write-once: the API has no edit or delete route,
 * so commission history cannot be changed after the fact.
 *
 * SNAPSHOTS
 *   Each line copies the price, commission rate and salesperson name AT THE TIME
 *   OF SALE. If a price or rate changes later, old commission stays correct.
 *
 * SHAPE
 *   lines[]        one per item: product, qty, price, rate, who sold it, commission
 *   commissions[]  per-salesperson totals for this sale
 *   helpers[]      recognition only; these people earn no commission
 *   createdByRole  "register" or "manager", which kind of device rang it up
 * ----------------------------------------------------------------------------
 */
const { Schema, model, Types } = require('mongoose');

const lineSchema = new Schema(
  {
    product: { type: Types.ObjectId, ref: 'Product', required: true },
    sku: String,
    name: String,
    color: String,
    size: String,
    style: String,
    imageUrl: String,
    priceCents: Number,
    qty: Number,
    commissionRate: Number,
    lineTotalCents: Number,
    commissionCents: Number,
    associate: { type: Types.ObjectId, ref: 'Associate', required: true },
    associateName: String,
  },
  { _id: false }
);

const commissionSchema = new Schema(
  {
    associate: { type: Types.ObjectId, ref: 'Associate' },
    associateName: String,
    salesCents: Number,
    commissionCents: Number,
    itemCount: Number,
  },
  { _id: false }
);

const helperSchema = new Schema(
  { associate: { type: Types.ObjectId, ref: 'Associate' }, associateName: String },
  { _id: false }
);

const saleSchema = new Schema(
  {
    receiptNo: { type: String, unique: true, required: true },
    primaryAssociate: { type: Types.ObjectId, ref: 'Associate', required: true },
    primaryAssociateName: String,
    lines: { type: [lineSchema], validate: [(v) => v.length > 0, 'A sale needs at least one item.'] },
    commissions: [commissionSchema],
    helpers: [helperSchema],
    subtotalCents: Number,
    taxRate: Number,
    taxCents: Number,
    totalCents: Number,
    customerNote: { type: String, maxlength: 500 },
    createdByRole: { type: String, enum: ['register', 'manager'] },
  },
  { timestamps: true }
);

// Indexes make the reports fast once there are many sales.
saleSchema.index({ createdAt: -1 });
saleSchema.index({ 'commissions.associate': 1, createdAt: -1 });
saleSchema.index({ 'helpers.associate': 1, createdAt: -1 });

module.exports = model('Sale', saleSchema);
