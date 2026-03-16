const express = require('express');
const router  = express.Router();
const {
  createCourse, getAllCourses, getCourseById,
  getCourseContent, updateCourse, deleteCourse, getEnrolledCourses,
} = require('../controllers/courseController');
const { protect, adminOnly, premiumAccess } = require('../middleware/authMiddleware');

router.get('/enrolled',               protect, getEnrolledCourses);
router.post('/',                       protect, adminOnly, createCourse);
router.get('/',                        getAllCourses);
router.get('/:id',                     getCourseById);
router.put('/:id',                     protect, adminOnly, updateCourse);
router.delete('/:id',                  protect, adminOnly, deleteCourse);

// 🔒 Premium content — requires login + purchase verification
router.get('/:courseId/content',       protect, premiumAccess, getCourseContent);

module.exports = router;
