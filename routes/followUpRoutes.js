const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const followUpController = require('../controllers/followUpController');

router.use(protect);

router.get('/', followUpController.listFollowUps);
router.get('/:id', followUpController.getFollowUp);
router.post('/:id/cancel', followUpController.cancelFollowUp);
router.post('/campaigns/:id/cancel', followUpController.cancelFollowUpsForCampaignController);

module.exports = router;
