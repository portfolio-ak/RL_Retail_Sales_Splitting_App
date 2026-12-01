/**
 * server/models/Associate.js
 * ----------------------------------------------------------------------------
 * A salesperson on the floor.
 *   name        shown in the "Sold by" and "Also helped" dropdowns
 *   employeeId  unique store ID (used by the seed script to avoid duplicates)
 *   active      false = left the company; hidden from dropdowns but kept so
 *               old sales and reports still show their name
 * ----------------------------------------------------------------------------
 */
const { Schema, model } = require('mongoose');

const associateSchema = new Schema(
  {
    name: { type: String, required: [true, 'Name is required.'], trim: true, minlength: 1, maxlength: 80 },
    employeeId: {
      type: String,
      required: [true, 'Employee ID is required.'],
      unique: true,
      trim: true,
      maxlength: 40,
      match: [/^[A-Za-z0-9_-]+$/, 'Employee ID may only contain letters, numbers, - and _.'],
    },
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports = model('Associate', associateSchema);
