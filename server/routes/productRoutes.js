// server/routes/productRoutes.js
const express = require('express');
const c = require('../controllers/productController');

const router = express.Router();

// Dat truoc /:handle de "filters" khong bi hieu nham la handle san pham
router.get('/filters/options', c.filterOptions);

router.get('/', c.list);
router.get('/:handle', c.detail);

module.exports = router;
