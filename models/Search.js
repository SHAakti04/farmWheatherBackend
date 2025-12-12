// models/Search.js
const mongoose = require('mongoose');

const SearchSchema = new mongoose.Schema({
  location: { type: String, required: true },
  lat: Number,
  lon: Number,
  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Search', SearchSchema);
