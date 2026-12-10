const express = require('express');
const { clearAllData } = require('../controllers/dataController');

const router = express.Router();

router.delete('/', clearAllData);

module.exports = router;
