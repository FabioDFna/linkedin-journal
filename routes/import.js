const express = require('express');
const { importLinkedInWorkbook } = require('../controllers/importController');

const router = express.Router();

router.post(
  '/linkedin',
  express.raw({
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    limit: '10mb'
  }),
  importLinkedInWorkbook
);

module.exports = router;
