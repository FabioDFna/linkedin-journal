const express = require('express');
const { saveMetric } = require('../controllers/metricsController');

const router = express.Router();

router.post('/', saveMetric);

module.exports = router;
