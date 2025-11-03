const fs = require('fs');
const path = require('path');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Student = require('../models/Student');
const { pyEncode, pyIdentify } = require('../utils/callPython');

/** Helper: sign JWT for users/students */
function signToken(payload, expiresIn = '7d') {
  const secret = process.env.JWT_SECRET || 'devsecret';
  return jwt.sign(payload, secret, { expiresIn });
}

/** ------------------------
 *  FACE REGISTRATION
 *  ------------------------ */
exports.register = async (req, res) => {
  try {
    const { name, studentId } = req.body; // accept optional studentId
    if (!name) return res.status(400).json({ message: 'Name is required' });

    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ message: 'Please upload a face image' });
    }

    // Files are stored under api/uploads (static served at /uploads)
    const filePaths = req.files.map(f =>
      path.resolve(__dirname, '../uploads', f.filename)
    );

    let encResp;
    try {
      encResp = await pyEncode(filePaths);
    } catch (e) {
      console.error('pyEncode error:', e?.response?.data || e.message);
      return res.status(500).json({ message: 'Face encoding service error' });
    }

    const encodings = (encResp?.encodings || []).filter(
      arr => Array.isArray(arr) && arr.length > 0
    );

    if (encodings.length === 0) {
      filePaths.forEach(fp => {
        try { fs.unlinkSync(fp); } catch (err) { console.error(err); }
      });
      return res.status(422).json({ message: 'No faces detected in uploaded images.' });
    }

    const stored = await User.create({
      name,
      images: filePaths.map(p => path.relative(process.cwd(), p)),
      encodings,
    });

    // If studentId provided, update Student.faceData so face+student login can work
    if (studentId) {
      try {
        await Student.findOneAndUpdate(
          { studentId },
          {
            $set: { faceData: encodings, name },
            $setOnInsert: {
              hasVoted: false,
              votedFor: { president: null, VicePresident: null, Candidates: [] }
            }
          },
          { upsert: true, new: true }
        );
      } catch (err) {
        console.warn('Warning: failed to update Student.faceData for studentId', studentId, err.message);
      }
    }

    const token = signToken({ userId: stored._id.toString() });

    return res
      .cookie('token', token, { httpOnly: true, sameSite: 'lax', maxAge: 7 * 24 * 3600 * 1000 })
      .json({ message: 'Registered successfully', user: { id: stored._id, name: stored.name } });

  } catch (err) {
    console.error('Register error:', err);
    return res.status(500).json({ message: 'Registration failed', error: err?.message });
  }
};


/** ------------------------
 *  FACE LOGIN
 *  ------------------------ */
exports.faceLogin = async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: 'No face image uploaded' });

    // Read uploaded file from disk
    const filePath = req.file.path;
    const fileExt = path.extname(filePath).toLowerCase();
    const mimeType = fileExt === '.png' ? 'image/png' : 'image/jpeg';
    const fileData = fs.readFileSync(filePath);
    const image_base64 = `data:${mimeType};base64,${fileData.toString('base64')}`;

    // Prepare payload for face recognition
    const users = await User.find({}, { encodings: 1, _id: 1, name: 1 }).lean();
    const payload = users
      .filter(u => u._id && Array.isArray(u.encodings))
      .map(u => ({ userId: u._id.toString(), encodings: u.encodings }));

    // Call Python face recognition
    let result;
    try {
      result = await pyIdentify(image_base64, payload, 0.5);
      console.log('pyIdentify result:', result);
    } catch (err) {
      console.error('pyIdentify error:', err?.response?.data || err.message);
      return res.status(500).json({ message: 'Face identify service error', error: err.message });
    }

    if (!result?.matched || !result.userId) {
      return res.status(401).json({ message: 'No face match detected' });
    }

    // Generate JWT and return user info
    const token = signToken({ userId: result.userId });
    const user = await User.findById(result.userId).select('name images');

    return res
      .cookie('token', token, { httpOnly: true, sameSite: 'lax', maxAge: 7 * 24 * 3600 * 1000 })
      .json({ message: 'Logged in by face', user, distance: result.distance, matched: true });

  } catch (err) {
    console.error('Face login error:', err);
    return res.status(500).json({ message: 'Face login failed', error: err.message });
  }
};

/** ------------------------
 *  COMBINED STUDENT ID + FACE LOGIN
 *  ------------------------ */

exports.faceStudentLogin = async (req, res) => {
  try {
    const { studentId } = req.body;
    const file = req.file;

    // ✅ Debugging logs
    console.log('Received login request for studentId:', studentId);
    console.log('req.file:', req.file);

    // ✅ Validate inputs
    if (!studentId || !file) {
      return res.status(400).json({ message: 'Student ID and face image are required' });
    }

    // ✅ Find the student in DB
    const student = await Student.findOne({ studentId }).lean();
    console.log('student:', student);
    if (!student) {
      return res.status(404).json({ message: 'Student not found' });
    }

    // ✅ Validate face data before using
    if (!student.faceData || student.faceData.length === 0) {
      return res.status(400).json({ message: 'No face data stored for this student' });
    }

    // Prepare payload for face recognition
    const payload = [{ userId: student._id?.toString(), encodings: student.faceData }];

    // ✅ Convert uploaded image to base64 from disk
    const image_base64 = `data:image/jpeg;base64,${fs.readFileSync(file.path).toString('base64')}`;

    let pyResult;
    try {
      pyResult = await pyIdentify(image_base64, payload, 0.5);
      console.log('pyResult:', pyResult);
    } catch (err) {
      console.error('pyIdentify error:', err?.response?.data || err.message);
      return res.status(500).json({
        message: 'Face recognition service error',
        error: err.message,
      });
    }

    // ✅ Handle failed recognition
    if (!pyResult?.matched || !pyResult.userId) {
      return res.status(401).json({ message: 'Face did not match' });
    }

    // ✅ Generate JWT token
    const token = jwt.sign(
      { studentId: student.studentId, name: student.name },
      process.env.JWT_SECRET || 'devsecret',
      { expiresIn: '1h' }
    );

    // ✅ Set secure cookie
    res.cookie('studentToken', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 3600000,
    });

    // ✅ Successful response
    return res.status(200).json({
      message: 'Login successful',
      studentId: student.studentId,
      name: student.name,
      votedFor: student.votedFor || {},
      hasVoted: !!student.hasVoted,
      matched: true,
      distance: pyResult.distance,
    });

  } catch (err) {
    console.error('Face+Student login error:', err);
    return res.status(500).json({ message: 'Server error', error: err.message });
  }
};



/** ------------------------
 *  GET CURRENT USER
 *  ------------------------ */
exports.getCurrentUser = async (req, res) => {
  try {
    const token = req.cookies?.token;
    if (!token) return res.status(401).json({ message: 'Not authenticated' });

    const payload = jwt.verify(token, process.env.JWT_SECRET || 'devsecret');
    const user = await User.findById(payload.userId).select('name images');
    if (!user) return res.status(401).json({ message: 'User not found' });

    return res.json({ user });
  } catch (err) {
    return res.status(401).json({ message: 'Invalid session' });
  }
};

/** ------------------------
 *  GET CURRENT STUDENT
 *  Returns student info based on `studentToken` cookie
 *  ------------------------ */
exports.getCurrentStudent = async (req, res) => {
  try {
    const token = req.cookies?.studentToken;
    if (!token) return res.status(401).json({ message: 'Not authenticated (student)' });

    const payload = jwt.verify(token, process.env.JWT_SECRET || 'devsecret');
    const student = await Student.findOne({ studentId: payload.studentId }).lean();
    if (!student) return res.status(401).json({ message: 'Student not found' });

    return res.json({
      studentId: student.studentId,
      name: student.name,
      votedFor: student.votedFor || {},
      hasVoted: !!student.hasVoted,
    });
  } catch (err) {
    console.error('getCurrentStudent error:', err);
    return res.status(401).json({ message: 'Invalid student session' });
  }
};

/** ------------------------
 *  STUDENT LOGIN
 *  ------------------------ */
exports.studentLogin = async (req, res) => {
  const { studentId } = req.body;
  try {
    const student = await Student.findOne({ studentId });
    if (!student) return res.status(401).json({ message: 'Invalid Student ID' });

    const token = jwt.sign(
      { studentId: student.studentId, name: student.name },
      process.env.JWT_SECRET || 'devsecret',
      { expiresIn: '1h' }
    );

    res.cookie('studentToken', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 3600000,
    });

    res.json({
      message: 'Login successful',
      name: student.name,
      studentId: student.studentId,
      votedFor: student.votedFor || {},
      hasVoted: !!student.hasVoted,
    });
  } catch (err) {
    console.error('Student login error:', err);
    res.status(500).json({ message: 'Server error' });
  }
};

/** ------------------------
 *  STUDENT LOGOUT
 *  ------------------------ */
exports.studentLogout = (req, res) => {
  try {
    res.clearCookie('studentToken');
    res.json({ message: 'Logged out successfully' });
  } catch (err) {
    res.status(500).json({ message: 'Logout failed', error: err.message });
  }
};
