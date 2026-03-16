const express   = require('express');
const dotenv    = require('dotenv');
const connectDB = require('./config/db');

dotenv.config();
connectDB();

const app = express();

// ── IMPORTANT: Stripe webhook needs raw body BEFORE express.json() ──
// The /api/payments/stripe/webhook route must receive the raw Buffer
app.use('/api/payments/stripe/webhook',
  express.raw({ type: 'application/json' }),
  require('./routes/paymentRoutes')
);

// ── Standard JSON body parser for all other routes ───────────
app.use(express.json());

// ── Routes ───────────────────────────────────────────────────
app.use('/api/auth',     require('./routes/authRoutes'));
app.use('/api/courses',  require('./routes/courseRoutes'));
app.use('/api/payments', require('./routes/paymentRoutes'));
app.use('/api/orders',   require('./routes/orderRoutes'));

// Health check
app.get('/', (req, res) => {
  res.json({ message: 'LMS Payment API is running 🚀' });
});

// 404
app.use((req, res) => {
  res.status(404).json({ success: false, message: 'Route not found' });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
