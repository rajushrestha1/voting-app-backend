const multer = require('multer');
const path = require('path');
const fs = require('fs');

const faceUploadPath = path.join(__dirname, '../uploads');

if (!fs.existsSync(faceUploadPath)) {
  fs.mkdirSync(faceUploadPath, { recursive: true });
}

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
