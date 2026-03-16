const { paypalClient, checkoutNodeJssdk } = require('../config/paypal');
const Order  = require('../models/Order');
const Course = require('../models/Course');
const User   = require('../models/User');

// ── Helper: grant course access ──────────────────────────────
const grantAccess = async (userId, courseId) => {
  await User.findByIdAndUpdate(userId, {
    $addToSet: { enrolledCourses: courseId },
  });
  await Course.findByIdAndUpdate(courseId, {
    $inc: { totalEnrolled: 1 },
  });
};

// @desc   Step 1 — Create a PayPal order
// @route  POST /api/payments/paypal/create-order
// @access Private
const createPayPalOrder = async (req, res) => {
  try {
    const { courseId } = req.body;

    // ── Validate course ──────────────────────────────────────
    const course = await Course.findById(courseId);
    if (!course)       return res.status(404).json({ success: false, message: 'Course not found' });
    if (!course.isPremium) return res.status(400).json({ success: false, message: 'This course is free — no payment needed' });

    // ── Check if already purchased ───────────────────────────
    const alreadyEnrolled = req.user.enrolledCourses.some(
      (id) => id.toString() === courseId
    );
    if (alreadyEnrolled) return res.status(400).json({ success: false, message: 'You already have access to this course' });

    // ── Build PayPal order request ───────────────────────────
    const request = new checkoutNodeJssdk.orders.OrdersCreateRequest();
    request.prefer('return=representation');
    request.requestBody({
      intent: 'CAPTURE',
      purchase_units: [
        {
          reference_id: courseId,
          description:  `Premium Course: ${course.title}`,
          amount: {
            currency_code: 'USD',
            value: course.price.toFixed(2),
          },
        },
      ],
      application_context: {
        brand_name:          'LMS Platform',
        landing_page:        'BILLING',
        user_action:         'PAY_NOW',
        return_url: `${process.env.FRONTEND_URL}/payment/success`,
        cancel_url: `${process.env.FRONTEND_URL}/payment/cancel`,
      },
    });

    // ── Call PayPal API ──────────────────────────────────────
    const response = await paypalClient().execute(request);
    const paypalOrder = response.result;

    // ── Save pending order in DB ─────────────────────────────
    const order = await Order.create({
      user:          req.user._id,
      course:        courseId,
      amount:        course.price,
      gateway:       'paypal',
      status:        'pending',
      paypalOrderId: paypalOrder.id,
    });

    // ── Find the approval URL to redirect user ───────────────
    const approvalUrl = paypalOrder.links.find((l) => l.rel === 'approve')?.href;

    res.status(201).json({
      success: true,
      message: 'PayPal order created — redirect user to approvalUrl',
      data: {
        orderId:     order._id,
        paypalOrderId: paypalOrder.id,
        approvalUrl,   // 👉 Frontend redirects user here to approve payment
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// @desc   Step 2 — Capture payment after user approves on PayPal
// @route  POST /api/payments/paypal/capture-order
// @access Private
const capturePayPalOrder = async (req, res) => {
  try {
    const { paypalOrderId } = req.body;

    if (!paypalOrderId)
      return res.status(400).json({ success: false, message: 'paypalOrderId is required' });

    // ── Find the pending order in DB ─────────────────────────
    const order = await Order.findOne({ paypalOrderId }).populate('course', 'title price');
    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });
    if (order.status === 'completed')
      return res.status(400).json({ success: false, message: 'Payment already captured' });

    // ── Capture the payment via PayPal ───────────────────────
    const request = new checkoutNodeJssdk.orders.OrdersCaptureRequest(paypalOrderId);
    request.requestBody({});

    const response = await paypalClient().execute(request);
    const captureResult = response.result;

    if (captureResult.status !== 'COMPLETED') {
      order.status = 'failed';
      await order.save();
      return res.status(400).json({ success: false, message: `PayPal capture failed: ${captureResult.status}` });
    }

    // ── Payment successful — update order & grant access ─────
    const capture = captureResult.purchase_units[0].payments.captures[0];

    order.status        = 'completed';
    order.accessGranted = true;
    order.paypalPayerId  = captureResult.payer?.payer_id;
    order.paypalCaptureId = capture.id;
    await order.save();

    await grantAccess(order.user, order.course._id);

    res.json({
      success: true,
      message: `🎉 Payment successful! You now have access to "${order.course.title}"`,
      data: {
        orderId:       order._id,
        courseId:      order.course._id,
        courseTitle:   order.course.title,
        amountPaid:    order.amount,
        captureId:     capture.id,
        transactionId: paypalOrderId,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

module.exports = { createPayPalOrder, capturePayPalOrder };
