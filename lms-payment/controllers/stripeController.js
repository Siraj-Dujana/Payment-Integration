const stripe  = require('../config/stripe');
const Order   = require('../models/Order');
const Course  = require('../models/Course');
const User    = require('../models/User');

// ── Helper: grant course access ──────────────────────────────
const grantAccess = async (userId, courseId) => {
  await User.findByIdAndUpdate(userId, {
    $addToSet: { enrolledCourses: courseId },
  });
  await Course.findByIdAndUpdate(courseId, {
    $inc: { totalEnrolled: 1 },
  });
};

// @desc   Step 1 — Create a Stripe Checkout Session
// @route  POST /api/payments/stripe/create-session
// @access Private
const createStripeSession = async (req, res) => {
  try {
    const { courseId } = req.body;

    // ── Validate course ──────────────────────────────────────
    const course = await Course.findById(courseId);
    if (!course)       return res.status(404).json({ success: false, message: 'Course not found' });
    if (!course.isPremium) return res.status(400).json({ success: false, message: 'This course is free' });

    // ── Check already enrolled ───────────────────────────────
    const alreadyEnrolled = req.user.enrolledCourses.some(
      (id) => id.toString() === courseId
    );
    if (alreadyEnrolled) return res.status(400).json({ success: false, message: 'Already enrolled in this course' });

    // ── Get or create Stripe Customer ────────────────────────
    let stripeCustomerId = req.user.stripeCustomerId;
    if (!stripeCustomerId) {
      const customer = await stripe.customers.create({
        email: req.user.email,
        name:  req.user.name,
        metadata: { userId: req.user._id.toString() },
      });
      stripeCustomerId = customer.id;
      await User.findByIdAndUpdate(req.user._id, { stripeCustomerId });
    }

    // ── Create Stripe Checkout Session ───────────────────────
    const session = await stripe.checkout.sessions.create({
      customer:    stripeCustomerId,
      payment_method_types: ['card'],
      mode:        'payment',
      line_items: [
        {
          price_data: {
            currency:     'usd',
            unit_amount:  Math.round(course.price * 100), // Stripe uses cents
            product_data: {
              name:        course.title,
              description: course.description.substring(0, 255),
              images:      course.thumbnail ? [course.thumbnail] : [],
            },
          },
          quantity: 1,
        },
      ],
      metadata: {
        userId:   req.user._id.toString(),
        courseId: courseId,
      },
      success_url: `${process.env.FRONTEND_URL}/payment/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url:  `${process.env.FRONTEND_URL}/payment/cancel`,
    });

    // ── Save pending order in DB ─────────────────────────────
    const order = await Order.create({
      user:              req.user._id,
      course:            courseId,
      amount:            course.price,
      gateway:           'stripe',
      status:            'pending',
      stripeSessionId:   session.id,
    });

    res.status(201).json({
      success: true,
      message: 'Stripe session created — redirect user to checkoutUrl',
      data: {
        orderId:     order._id,
        sessionId:   session.id,
        checkoutUrl: session.url,  // 👉 Frontend redirects user here
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// @desc   Step 2 — Stripe Webhook (auto-called by Stripe after payment)
// @route  POST /api/payments/stripe/webhook
// @access Public (Stripe calls this — must NOT have auth middleware)
const stripeWebhook = async (req, res) => {
  const sig     = req.headers['stripe-signature'];
  const secret  = process.env.STRIPE_WEBHOOK_SECRET;

  let event;
  try {
    // Verify the webhook signature to ensure it's from Stripe
    event = stripe.webhooks.constructEvent(req.body, sig, secret);
  } catch (err) {
    console.error(`❌ Stripe webhook signature failed: ${err.message}`);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  // ── Handle checkout.session.completed ───────────────────────
  if (event.type === 'checkout.session.completed') {
    const session = event.data.object;

    try {
      const { userId, courseId } = session.metadata;

      // Find the pending order
      const order = await Order.findOne({ stripeSessionId: session.id });
      if (!order) {
        console.error(`Order not found for session: ${session.id}`);
        return res.json({ received: true });
      }

      if (order.status === 'completed') {
        return res.json({ received: true }); // already processed
      }

      // Update order
      order.status                 = 'completed';
      order.accessGranted          = true;
      order.stripePaymentIntentId  = session.payment_intent;
      await order.save();

      // Grant course access
      await grantAccess(userId, courseId);

      console.log(`✅ Stripe payment completed — User: ${userId}, Course: ${courseId}`);
    } catch (err) {
      console.error(`Webhook processing error: ${err.message}`);
    }
  }

  // ── Handle payment_intent.payment_failed ─────────────────────
  if (event.type === 'payment_intent.payment_failed') {
    const paymentIntent = event.data.object;
    await Order.findOneAndUpdate(
      { stripePaymentIntentId: paymentIntent.id },
      { status: 'failed' }
    );
    console.log(`❌ Stripe payment failed: ${paymentIntent.id}`);
  }

  res.json({ received: true });
};

// @desc   Verify session after Stripe redirect (frontend calls this)
// @route  GET /api/payments/stripe/verify-session/:sessionId
// @access Private
const verifyStripeSession = async (req, res) => {
  try {
    const session = await stripe.checkout.sessions.retrieve(req.params.sessionId);

    if (session.payment_status !== 'paid') {
      return res.status(400).json({ success: false, message: 'Payment not completed yet' });
    }

    const order = await Order.findOne({ stripeSessionId: req.params.sessionId })
      .populate('course', 'title price');

    res.json({
      success: true,
      message: `🎉 Payment verified! Access granted to "${order?.course?.title}"`,
      data: {
        sessionId:   session.id,
        amountPaid:  session.amount_total / 100,
        courseTitle: order?.course?.title,
        courseId:    order?.course?._id,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

module.exports = { createStripeSession, stripeWebhook, verifyStripeSession };
