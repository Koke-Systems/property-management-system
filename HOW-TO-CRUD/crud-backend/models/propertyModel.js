const mongoose = require('mongoose');

const propertySchema = new mongoose.Schema({
  _id: String,
  name: String,
  location: String,
});

module.exports = mongoose.model('Property', propertySchema, 'properties');
