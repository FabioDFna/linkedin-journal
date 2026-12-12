const express = require('express');
const {
  getJobs,
  searchPublicJobs,
  importJobs,
  parseListingText,
  createListing,
  updateListing,
  deleteListing,
  updateListingStatus,
  createCompany,
  updateCompany,
  deleteCompany,
  createContact,
  updateContact,
  deleteContact,
  updateCvMaster,
  generateCvForListing,
  updateCvVersion,
  markCvVersionUsed,
  deleteCvVersion,
  downloadCvPdf,
  createOffer,
  updateOffer,
  deleteOffer,
  updateJobSettings,
  createLearningDraft
} = require('../controllers/jobsController');

const router = express.Router();

router.get('/', getJobs);
router.post('/search', searchPublicJobs);
// Import batch per annunci trovati da Muse o da altre ricerche lecite.
router.post('/import', importJobs);
router.post('/parse', parseListingText);

router.post('/listings', createListing);
router.put('/listings/:id', updateListing);
router.delete('/listings/:id', deleteListing);
router.post('/listings/:id/status', updateListingStatus);
router.post('/listings/:id/cv/generate', generateCvForListing);

router.post('/companies', createCompany);
router.put('/companies/:id', updateCompany);
router.delete('/companies/:id', deleteCompany);

router.post('/contacts', createContact);
router.put('/contacts/:id', updateContact);
router.delete('/contacts/:id', deleteContact);

router.put('/cv-master', updateCvMaster);
router.put('/cv-versions/:id', updateCvVersion);
router.post('/cv-versions/:id/use', markCvVersionUsed);
router.delete('/cv-versions/:id', deleteCvVersion);
router.get('/cv-versions/:id/pdf', downloadCvPdf);

router.post('/offers', createOffer);
router.put('/offers/:id', updateOffer);
router.delete('/offers/:id', deleteOffer);

router.put('/settings', updateJobSettings);
router.post('/learning/draft', createLearningDraft);

module.exports = router;
