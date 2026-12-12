const express = require('express');
const {
  getIdeas,
  updateProfile,
  importFeedSnapshot,
  importTrends,
  refreshTrends,
  deleteTrend,
  generateIdeaDrafts,
  updateDraft,
  refreshDraftMedia,
  deleteDraft
} = require('../controllers/ideasController');

const router = express.Router();

router.get('/', getIdeas);
router.put('/profile', updateProfile);
router.post('/feed-snapshot', importFeedSnapshot);
router.post('/trends', importTrends);
router.post('/trends/refresh', refreshTrends);
router.delete('/trends/:id', deleteTrend);
router.post('/generate', generateIdeaDrafts);
router.put('/drafts/:id', updateDraft);
router.post('/drafts/:id/media/refresh', refreshDraftMedia);
router.delete('/drafts/:id', deleteDraft);

module.exports = router;
