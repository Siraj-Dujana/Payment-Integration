const mongoose = require('mongoose');

const orderSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    course: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Course',
      required: true,
    },

    // ── Amount ───────────────────────────────────────────────
    amount:   { type: Number, required: true },  // in USD
    currency: { type: String, default: 'USD' },

    // ── Payment Gateway ──────────────────────────────────────
    gateway: {
      type: String,
      enum: ['paypal', 'stripe'],
      required: true,
    },

    // ── Status ───────────────────────────────────────────────
    status: {
      type: String,
      enum: ['pending', 'completed', 'failed', 'refunded'],
      default: 'pending',
    },

    // ── Gateway-Specific IDs ─────────────────────────────────
    // PayPal
    paypalOrderId:   { type: String },
    paypalPayerId:   { type: String },
    paypalCaptureId: { type: String },

    // Stripe
    stripeSessionId:       { type: String },
    stripePaymentIntentId: { type: String },

    // ── Access Granted ───────────────────────────────────────
    accessGranted: {
      type: Boolean,
      default: false,   // flipped to true after successful payment
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Order', orderSchema);
