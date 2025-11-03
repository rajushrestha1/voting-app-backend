const jwt = require('jsonwebtoken');

// Student authentication middleware
exports.studentAuth = (req, res, next) => {
  // Added: log cookie for debug
  console.log('[studentAuth] Cookies:', req.cookies);

  // Added new lines (optional chaining version)
  const token = req.cookies?.studentToken;
  if (!token) {
    return res.status(401).json({ message: 'Authentication required' });
  }

  try {
    // Verify token using JWT secret
    const payload = jwt.verify(token, process.env.JWT_SECRET);

    // Attach decoded data to req for later use
    req.user = payload; // ✅ Added line
    req.student = {
      studentId: payload.studentId,
      name: payload.name,
    };

    // Added: log decoded token for debug
    console.log('[studentAuth] Decoded token:', payload);

    next();
  } catch (err) {
    return res.status(401).json({ message: 'Invalid token' });
  }
};

// Admin authentication middleware (unchanged)
exports.adminAuth = (req, res, next) => {
  const token = req.cookies.adminToken || '';

  if (!token) {
    return res.status(401).json({ message: 'Admin authentication required' });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.admin = {
      id: decoded.id,
      username: decoded.username,
    };
    next();
  } catch (err) {
    return res.status(401).json({ message: 'Invalid admin token' });
  }
};
