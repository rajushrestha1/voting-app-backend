const mongoose = require('mongoose');
const UserSchema = new mongoose.Schema({
  name: { type: String, required: true },
  images: [{ type: String }], 
  encodings: { type: [[Number]], default: [] }, 
}, { timestamps: true });

module.exports = mongoose.model('User', UserSchema);