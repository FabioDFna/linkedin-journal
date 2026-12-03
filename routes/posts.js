const express = require('express');
const {
  listPosts,
  getDashboard,
  createPost,
  updatePost,
  deletePost
} = require('../controllers/postsController');
const { getPostMetrics } = require('../controllers/metricsController');

const router = express.Router();

router.get('/dashboard', getDashboard);
router.get('/', listPosts);
router.get('/:id/metrics', getPostMetrics);
router.post('/', createPost);
router.put('/:id', updatePost);
router.delete('/:id', deletePost);

module.exports = router;