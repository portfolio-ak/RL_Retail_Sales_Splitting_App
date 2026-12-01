/**
 * server/models/Product.js
 * ----------------------------------------------------------------------------
 * An item that can be sold.
 *   sku / style      what gets scanned or typed at the register
 *   color, size      shown on the checkout line, like the order confirmation
 *   priceCents       price in cents (17250 = $172.50)
 *   commissionRate   fraction paid to the salesperson (0.06 = 6%); set per
 *                    product so higher-margin items can pay more
 *   imageUrl         "/images/products/x.svg" or an https:// photo URL
 * ----------------------------------------------------------------------------
 */
const { Schema, model } = require('mongoose');
const { isSafeImageUrl } = require('../utils/validate');

const productSchema = new Schema(
  {
    sku: { type: String, required: true, unique: true, trim: true, uppercase: true, maxlength: 40, match: /^[A-Za-z0-9_-]+$/ },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    category: { type: String, trim: true, maxlength: 60 },
    color: { type: String, trim: true, maxlength: 60 },
    size: { type: String, trim: true, maxlength: 20 },
    style: { type: String, trim: true, maxlength: 40 },
    imageUrl: {
      type: String,
      trim: true,
      maxlength: 500,
      validate: { validator: isSafeImageUrl, message: 'Image must be a site path (/images/...) or an https:// URL.' },
    },
    priceCents: { type: Number, required: true, min: 0, max: 100_000_000, validate: Number.isInteger },
    commissionRate: { type: Number, required: true, min: 0, max: 1, default: 0.05 },
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports = model('Product', productSchema);
