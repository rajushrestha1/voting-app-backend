const express = require('express');
const router = express.Router();
const voteController = require('../controllers/voteController');
const { studentAuth } = require('../middleware/authMiddleware');

router.post('/', studentAuth, voteController.castVote);
// Bulk submission for candidate votes (submits up to 5 candidate IDs in one request)
router.post('/bulk', studentAuth, voteController.castBulkVotes);

module.exports = router;