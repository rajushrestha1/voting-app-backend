const jwt = require('jsonwebtoken');

exports.studentAuth = (req, res, next) => {
  console.log('[studentAuth] Cookies:', req.cookies);

  const token = req.cookies?.studentToken;
  if (!token) {
    return res.status(401).json({ message: 'Authentication required' });
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);

    req.user = payload; 
    req.student = {
      studentId: payload.studentId,
      name: payload.name,
    };

    console.log('[studentAuth] Decoded token:', payload);

    next();
  } catch (err) {
    return res.status(401).json({ message: 'Invalid token' });
  }
};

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


