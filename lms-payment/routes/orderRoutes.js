const express = require('express');
const router  = express.Router();
const { getMyOrders, getAllOrders, getRevenueSummary } = require('../controllers/orderController');
const { protect, adminOnly } = require('../middleware/authMiddleware');

router.get('/my',      protect,            getMyOrders);
router.get('/revenue', protect, adminOnly, getRevenueSummary);
router.get('/',        protect, adminOnly, getAllOrders);

module.exports = router;
