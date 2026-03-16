const express = require('express');
const router  = express.Router();
const { protect } = require('../middleware/authMiddleware');

// ── PayPal ───────────────────────────────────────────────────
const { createPayPalOrder, capturePayPalOrder } = require('../controllers/paypalController');
router.post('/paypal/create-order',   protect, createPayPalOrder);
router.post('/paypal/capture-order',  protect, capturePayPalOrder);

// ── Stripe ───────────────────────────────────────────────────
const { createStripeSession, stripeWebhook, verifyStripeSession } = require('../controllers/stripeController');

// ⚠️ Webhook must use raw body (express.raw) — registered in server.js BEFORE express.json()
router.post('/stripe/webhook',        stripeWebhook);   // NO auth — Stripe calls this
router.post('/stripe/create-session', protect, createStripeSession);
router.get('/stripe/verify-session/:sessionId', protect, verifyStripeSession);

module.exports = router;
