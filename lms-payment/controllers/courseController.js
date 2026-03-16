const Course = require('../models/Course');
const User   = require('../models/User');

// @desc   Create a course (admin)
// @route  POST /api/courses
const createCourse = async (req, res) => {
  try {
    const course = await Course.create({ ...req.body, createdBy: req.user._id });
    res.status(201).json({ success: true, message: 'Course created', data: course });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// @desc   Get all published courses (public browse)
// @route  GET /api/courses
const getAllCourses = async (req, res) => {
  try {
    const { category, level, isPremium, search } = req.query;
    const query = { isPublished: true };

    if (category)            query.category = category;
    if (level)               query.level = level;
    if (isPremium !== undefined) query.isPremium = isPremium === 'true';
    if (search) {
      query.$or = [
        { title:       { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
      ];
    }

    const courses = await Course.find(query)
      .select('-lessons')   // hide lessons list from browse view
      .sort({ createdAt: -1 });

    res.json({ success: true, count: courses.length, data: courses });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// @desc   Get single course details (lesson list visible, content behind access guard)
// @route  GET /api/courses/:id
const getCourseById = async (req, res) => {
  try {
    const course = await Course.findById(req.params.id);
    if (!course) return res.status(404).json({ success: false, message: 'Course not found' });

    // Check if requesting user has access (passed down by premiumAccess middleware)
    let hasAccess = !course.isPremium;
    if (req.user) {
      if (req.user.role === 'admin') hasAccess = true;
      else hasAccess = req.user.enrolledCourses.some((id) => id.toString() === course._id.toString());
    }

    res.json({
      success: true,
      data: {
        ...course.toObject(),
        hasAccess,
        // Only show free-preview lessons if user doesn't have full access
        lessons: hasAccess
          ? course.lessons
          : course.lessons.map((l) => ({ ...l.toObject(), locked: !l.isFree })),
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// @desc   Access premium course content (protected by premiumAccess middleware)
// @route  GET /api/courses/:courseId/content
const getCourseContent = async (req, res) => {
  try {
    const course = await Course.findById(req.params.courseId);
    if (!course) return res.status(404).json({ success: false, message: 'Course not found' });

    // If we reach here, access has been verified by premiumAccess middleware
    res.json({
      success: true,
      message: 'Full course content unlocked ✅',
      data: {
        title:    course.title,
        lessons:  course.lessons,
        // In a real LMS you'd return video URLs, PDFs, etc. here
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// @desc   Update a course (admin)
// @route  PUT /api/courses/:id
const updateCourse = async (req, res) => {
  try {
    const course = await Course.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!course) return res.status(404).json({ success: false, message: 'Course not found' });
    res.json({ success: true, message: 'Course updated', data: course });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// @desc   Delete a course (admin)
// @route  DELETE /api/courses/:id
const deleteCourse = async (req, res) => {
  try {
    const course = await Course.findByIdAndDelete(req.params.id);
    if (!course) return res.status(404).json({ success: false, message: 'Course not found' });
    res.json({ success: true, message: 'Course deleted' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// @desc   Get my enrolled courses
// @route  GET /api/courses/enrolled
const getEnrolledCourses = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).populate(
      'enrolledCourses',
      'title description thumbnail price level duration category isPremium'
    );
    res.json({ success: true, count: user.enrolledCourses.length, data: user.enrolledCourses });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

module.exports = { createCourse, getAllCourses, getCourseById, getCourseContent, updateCourse, deleteCourse, getEnrolledCourses };
