const multer = require('multer');
const path = require('path');
const fs = require('fs');

// ✅ Correct upload directory (public uploads served at /uploads)
const faceUploadPath = path.join(__dirname, '../uploads');

// Ensure folder exists
if (!fs.existsSync(faceUploadPath)) {
  fs.mkdirSync(faceUploadPath, { recursive: true });
}

// Optional file type filter
const fileFilter = (req, file, cb) => {
  const allowedTypes = /jpeg|jpg|png/;
  const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
  const mimetype = allowedTypes.test(file.mimetype);

  if (extname && mimetype) {
    cb(null, true);
  } else {
    cb(new Error('Only .png, .jpg and .jpeg formats are allowed!'));
  }
};

// Storage setup
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, faceUploadPath);
  },
  filename: (req, file, cb) => {
    const uniqueName = `${Date.now()}-${file.originalname}`;
    cb(null, uniqueName);
  }
});

const upload = multer({ storage, fileFilter });

module.exports = upload;
