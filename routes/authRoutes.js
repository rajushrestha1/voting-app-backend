const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const upload = require('../middleware/upload');

/** ------------------------
 *  FACE AUTHENTICATION ROUTES
 *  ------------------------ */

// Register face (multiple images)
router.post('/face/register', upload.array('images', 4), authController.register);

// Face login (single image)
router.post('/face/login', upload.single('image'), authController.faceLogin);

// Combined face + student login
router.post(
  '/face-student-login',
  upload.single('image'),
  authController.faceStudentLogin
);

/** ------------------------
 *  STUDENT AUTHENTICATION ROUTES  
 *  ------------------------ */

// Student ID login/logout
router.post('/login', authController.studentLogin);
router.post('/logout', authController.studentLogout);

/** ------------------------
 *  COMMON ROUTES
 *  ------------------------ */

router.get('/me', authController.getCurrentUser);
// Current authenticated student
router.get('/me-student', authController.getCurrentStudent);

module.exports = router;
