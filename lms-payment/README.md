# 💳 LMS Payment Backend — PayPal & Stripe Integration

A Node.js + Express + MongoDB backend for an LMS with **PayPal** and **Stripe** payment integration, premium course access control, and revenue tracking.

---

## 📁 Project Structure

```
lms-payment/
├── config/
│   ├── db.js                    # MongoDB connection
│   ├── paypal.js                # PayPal SDK setup
│   └── stripe.js                # Stripe SDK setup
├── controllers/
│   ├── authController.js        # Register, Login, Me
│   ├── courseController.js      # Course CRUD + content access
│   ├── paypalController.js      # ⭐ PayPal create & capture order
│   ├── stripeController.js      # ⭐ Stripe checkout session & webhook
│   └── orderController.js      # Transaction history & revenue stats
├── middleware/
│   └── authMiddleware.js        # JWT + adminOnly + premiumAccess guard
├── models/
│   ├── User.js                  # User with enrolledCourses[]
│   ├── Course.js                # Course with isPremium + price
│   └── Order.js                 # Transaction record for every payment
├── routes/
│   ├── authRoutes.js
│   ├── courseRoutes.js
│   ├── paymentRoutes.js         # PayPal + Stripe routes
│   └── orderRoutes.js
├── .env.example
├── package.json
└── server.js
```

---

## ⚙️ Setup & Run

```bash
# 1. Install
npm install

# 2. Configure
cp .env.example .env
# Fill in MongoDB URI, JWT secret, PayPal & Stripe credentials

# 3. Start
npm run dev
```

---

## 🔑 Getting API Keys

### PayPal (Sandbox for testing)
1. Go to https://developer.paypal.com
2. Log in → **My Apps & Credentials**
3. Create a **Sandbox App** → copy Client ID & Secret
4. Set `PAYPAL_MODE=sandbox` in `.env` for testing

### Stripe (Test mode)
1. Go to https://dashboard.stripe.com
2. **Developers → API Keys** → copy Secret Key (`sk_test_...`)
3. For webhook: run `stripe listen --forward-to localhost:5000/api/payments/stripe/webhook`
4. Copy the webhook signing secret (`whsec_...`)

---

## 📡 API Endpoints

### Auth
| Method | Endpoint           | Description     |
|--------|--------------------|-----------------|
| POST   | /api/auth/register | Register        |
| POST   | /api/auth/login    | Login, get token|
| GET    | /api/auth/me       | Profile + enrolled courses |

---

### Courses
| Method | Endpoint                      | Access         | Description                        |
|--------|-------------------------------|----------------|------------------------------------|
| POST   | /api/courses                  | Admin          | Create a course                    |
| GET    | /api/courses                  | Public         | Browse all published courses       |
| GET    | /api/courses/:id              | Public         | Course detail + lesson list        |
| PUT    | /api/courses/:id              | Admin          | Update course                      |
| DELETE | /api/courses/:id              | Admin          | Delete course                      |
| GET    | /api/courses/enrolled         | Private        | My purchased courses               |
| GET    | /api/courses/:courseId/content| 🔒 Paid Users | Full course content (access-gated) |

**Create Course Body (Admin):**
```json
{
  "title": "Advanced Node.js Masterclass",
  "description": "Deep dive into Node.js, streams, and performance.",
  "instructor": "Mr. Khan",
  "isPremium": true,
  "price": 29.99,
  "category": "Backend",
  "level": "advanced",
  "duration": "10 hours",
  "tags": ["node", "express", "backend"],
  "isPublished": true,
  "lessons": [
    { "title": "Introduction", "duration": "10 min", "isFree": true },
    { "title": "Event Loop Deep Dive", "duration": "45 min", "isFree": false },
    { "title": "Streams & Buffers", "duration": "60 min", "isFree": false }
  ]
}
```

**Access Premium Content (no purchase):**
```json
{
  "success": false,
  "message": "Premium course — purchase required to access this content.",
  "price": 29.99
}
```

**Access Premium Content (after purchase):**
```json
{
  "success": true,
  "message": "Full course content unlocked ✅",
  "data": { "title": "Advanced Node.js", "lessons": [...] }
}
```

---

### 💳 PayPal Payment Flow

| Method | Endpoint                          | Description                          |
|--------|-----------------------------------|--------------------------------------|
| POST   | /api/payments/paypal/create-order | Step 1 — Create PayPal order         |
| POST   | /api/payments/paypal/capture-order| Step 2 — Capture after user approves |

**Step 1 — Create Order:**
```json
POST /api/payments/paypal/create-order
{ "courseId": "<course_id>" }
```
Response:
```json
{
  "data": {
    "paypalOrderId": "3AB12345XY678901Z",
    "approvalUrl": "https://www.sandbox.paypal.com/checkoutnow?token=3AB12..."
  }
}
```
> 👉 Redirect user to `approvalUrl`. After they approve, PayPal redirects to your `FRONTEND_URL/payment/success`.

**Step 2 — Capture Payment:**
```json
POST /api/payments/paypal/capture-order
{ "paypalOrderId": "3AB12345XY678901Z" }
```
Response:
```json
{
  "success": true,
  "message": "🎉 Payment successful! You now have access to \"Advanced Node.js Masterclass\"",
  "data": { "amountPaid": 29.99, "captureId": "...", "courseId": "..." }
}
```

---

### 💳 Stripe Payment Flow

| Method | Endpoint                                   | Description                         |
|--------|--------------------------------------------|-------------------------------------|
| POST   | /api/payments/stripe/create-session        | Step 1 — Create checkout session    |
| GET    | /api/payments/stripe/verify-session/:id    | Step 2 — Verify after redirect      |
| POST   | /api/payments/stripe/webhook               | Auto-called by Stripe (no auth)     |

**Step 1 — Create Session:**
```json
POST /api/payments/stripe/create-session
{ "courseId": "<course_id>" }
```
Response:
```json
{
  "data": {
    "sessionId": "cs_test_a1b2c3...",
    "checkoutUrl": "https://checkout.stripe.com/pay/cs_test_a1b2..."
  }
}
```
> 👉 Redirect user to `checkoutUrl`. After payment, Stripe calls the webhook automatically.

**Step 2 — Verify Session (after redirect):**
```
GET /api/payments/stripe/verify-session/cs_test_a1b2c3...
```

---

### 📦 Orders & Revenue
| Method | Endpoint          | Access | Description                    |
|--------|-------------------|--------|--------------------------------|
| GET    | /api/orders/my    | Private| My purchase history            |
| GET    | /api/orders       | Admin  | All transactions               |
| GET    | /api/orders/revenue | Admin| Revenue stats per gateway & course |

**Revenue Response:**
```json
{
  "data": {
    "overall": {
      "totalRevenue": 1250.50,
      "totalOrders": 48,
      "paypalRevenue": 700.00,
      "stripeRevenue": 550.50,
      "paypalOrders": 25,
      "stripeOrders": 23
    },
    "perCourse": [
      { "courseTitle": "Advanced Node.js", "revenue": 599.80, "sales": 20 }
    ]
  }
}
```

---

## 🔒 Access Control — How It Works

```
Student tries to access /api/courses/:courseId/content
         ↓
   Is user logged in? (JWT check)
         ↓ YES
   Is course free?  → ✅ Allow access
         ↓ NO (premium)
   Is user admin?   → ✅ Allow access
         ↓ NO
   Is courseId in user.enrolledCourses[]? → ✅ Allow access
         ↓ NO
   ❌ 403 Forbidden — "Purchase required"
```

Enrollment happens automatically when payment is confirmed (PayPal capture or Stripe webhook).

---

## 🛠️ Tech Stack

| Tool          | Purpose                          |
|---------------|----------------------------------|
| Node.js       | Runtime                          |
| Express.js    | Web framework                    |
| MongoDB        | Database                        |
| Mongoose      | ODM                              |
| PayPal SDK    | PayPal order creation & capture  |
| Stripe SDK    | Stripe checkout sessions & webhooks |
| JWT           | Authentication                   |
| bcryptjs      | Password hashing                 |
