const mongoose = require('mongoose');
const UserSchema = new mongoose.Schema({
  name: { type: String, required: true },
  images: [{ type: String }], // file paths saved by multer
  encodings: { type: [[Number]], default: [] }, // 128-d vectors (one per uploaded image)
}, { timestamps: true });

module.exports = mongoose.model('User', UserSchema);