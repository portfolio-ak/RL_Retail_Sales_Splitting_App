/**
 * server/config/db.js
 * ----------------------------------------------------------------------------
 * PURPOSE
 *   Connect to MongoDB with safe global settings.
 *
 * SECURITY NOTES
 *   sanitizeFilter: Mongoose strips query operators such as {"$gt": ""} that an
 *                   attacker might smuggle inside JSON, a common NoSQL-injection trick.
 *   strictQuery:    fields not defined in a schema are ignored in queries.
 *
 * PSEUDOCODE
 *   turn on sanitizeFilter + strictQuery
 *   connect(MONGODB_URI)
 *   return the connection (caller decides what to do if it fails)
 * ----------------------------------------------------------------------------
 */
const mongoose = require('mongoose');

mongoose.set('sanitizeFilter', true);
mongoose.set('strictQuery', true);

async function connectDB(uri) {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
  return mongoose.connection;
}

module.exports = { connectDB, mongoose };
