// server/routes/categoryRoutes.js
const express = require('express');
const c = require('../controllers/categoryController');

const router = express.Router();

router.get('/', c.list);

module.exports = router;
