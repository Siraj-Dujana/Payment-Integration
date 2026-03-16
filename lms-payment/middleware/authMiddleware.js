const jwt      = require('jsonwebtoken');
const User     = require('../models/User');
const Course   = require('../models/Course');

// ── Protect: must be logged in ───────────────────────────────
const protect = async (req, res, next) => {
  let token;
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
    token = req.headers.authorization.split(' ')[1];
  }
  if (!token) return res.status(401).json({ success: false, message: 'Not authorized, please login' });

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = await User.findById(decoded.id);
    if (!req.user) return res.status(401).json({ success: false, message: 'User not found' });
    next();
  } catch {
    return res.status(401).json({ success: false, message: 'Token invalid or expired' });
  }
};

// ── Admin only ───────────────────────────────────────────────
const adminOnly = (req, res, next) => {
  if (req.user && req.user.role === 'admin') return next();
  res.status(403).json({ success: false, message: 'Admins only' });
};

// ── Premium Access Guard ─────────────────────────────────────
// Checks if the user has purchased the course (req.params.courseId)
const premiumAccess = async (req, res, next) => {
  try {
    const courseId = req.params.courseId || req.params.id;
    const course   = await Course.findById(courseId);

    if (!course) return res.status(404).json({ success: false, message: 'Course not found' });

    // Free course — allow everyone
    if (!course.isPremium) return next();

    // Admin always has access
    if (req.user.role === 'admin') return next();

    // Check if student has enrolled (purchased) this course
    const hasAccess = req.user.enrolledCourses.some(
      (id) => id.toString() === courseId.toString()
    );

    if (!hasAccess) {
      return res.status(403).json({
        success: false,
        message: 'Premium course — purchase required to access this content.',
        courseId,
        price: course.price,
      });
    }

    next();
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

module.exports = { protect, adminOnly, premiumAccess };
