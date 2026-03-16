const Order = require('../models/Order');

// @desc   Get my purchase history
// @route  GET /api/orders/my
// @access Private
const getMyOrders = async (req, res) => {
  try {
    const orders = await Order.find({ user: req.user._id })
      .populate('course', 'title thumbnail price isPremium')
      .sort({ createdAt: -1 });

    res.json({ success: true, count: orders.length, data: orders });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// @desc   Get all orders (admin)
// @route  GET /api/orders
// @access Admin
const getAllOrders = async (req, res) => {
  try {
    const { status, gateway } = req.query;
    const query = {};
    if (status)  query.status  = status;
    if (gateway) query.gateway = gateway;

    const orders = await Order.find(query)
      .populate('user',   'name email')
      .populate('course', 'title price')
      .sort({ createdAt: -1 });

    res.json({ success: true, count: orders.length, data: orders });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// @desc   Get revenue summary (admin)
// @route  GET /api/orders/revenue
// @access Admin
const getRevenueSummary = async (req, res) => {
  try {
    const summary = await Order.aggregate([
      { $match: { status: 'completed' } },
      {
        $group: {
          _id: null,
          totalRevenue:    { $sum: '$amount' },
          totalOrders:     { $sum: 1 },
          paypalRevenue:   { $sum: { $cond: [{ $eq: ['$gateway', 'paypal'] }, '$amount', 0] } },
          stripeRevenue:   { $sum: { $cond: [{ $eq: ['$gateway', 'stripe'] }, '$amount', 0] } },
          paypalOrders:    { $sum: { $cond: [{ $eq: ['$gateway', 'paypal'] }, 1, 0] } },
          stripeOrders:    { $sum: { $cond: [{ $eq: ['$gateway', 'stripe'] }, 1, 0] } },
        },
      },
    ]);

    // Revenue per course
    const perCourse = await Order.aggregate([
      { $match: { status: 'completed' } },
      {
        $group: {
          _id:     '$course',
          revenue: { $sum: '$amount' },
          sales:   { $sum: 1 },
        },
      },
      {
        $lookup: {
          from: 'courses', localField: '_id', foreignField: '_id', as: 'course',
        },
      },
      { $unwind: '$course' },
      { $project: { courseTitle: '$course.title', revenue: 1, sales: 1 } },
      { $sort: { revenue: -1 } },
    ]);

    res.json({
      success: true,
      data: {
        overall:   summary[0] || { totalRevenue: 0, totalOrders: 0 },
        perCourse,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

module.exports = { getMyOrders, getAllOrders, getRevenueSummary };
