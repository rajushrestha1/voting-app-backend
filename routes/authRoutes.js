const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const upload = require('../middleware/upload');


router.post('/face/register', upload.array('images', 4), authController.register);

router.post('/face/login', upload.single('image'), authController.faceLogin);


router.post(
  '/face-student-login',
  upload.single('image'),
  authController.faceStudentLogin
);


router.post('/login', authController.studentLogin);
router.post('/logout', authController.studentLogout);


router.get('/me', authController.getCurrentUser);

router.get('/me-student', authController.getCurrentStudent);

module.exports = router;
