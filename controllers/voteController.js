// controllers/voteController.js
const Student = require('../models/Student');
const Candidate = require('../models/Candidate');

exports.castVote = async (req, res) => {
  const { candidateId, position } = req.body;
  const { studentId } = req.student || {};

  // Debug logs to help diagnose malformed requests
  console.log('[castVote] Incoming body:', req.body);
  console.log('[castVote] Authenticated student info:', req.student);

  if (!candidateId || !position) {
    return res.status(400).json({ message: 'candidateId and position are required' });
  }

  try {
    const student = await Student.findOne({ studentId });
    if (!student) return res.status(404).json({ message: 'Student not found' });

    const candidate = await Candidate.findById(candidateId);
    if (!candidate) return res.status(404).json({ message: 'Candidate not found' });

    if (!student.votedFor) student.votedFor = {};

    // Handle vote logic by position
    if (position === 'president') {
      if (student.votedFor.president) {
        return res.status(400).json({ message: 'Already voted for President' });
      }
      student.votedFor.president = candidateId;
    } else if (position === 'VicePresident') {
      if (student.votedFor.VicePresident) {
        return res.status(400).json({ message: 'Already voted for Vice President' });
      }
      student.votedFor.VicePresident = candidateId;
    } else if (position === 'Candidates') {
      if (!Array.isArray(student.votedFor.Candidates)) {
        student.votedFor.Candidates = [];
      }

      // Normalize comparison by converting existing ids to string
      const alreadyVoted = student.votedFor.Candidates.some(id => String(id) === String(candidateId));
      console.log('[castVote] student.votedFor.Candidates (before):', student.votedFor.Candidates, 'checking candidateId:', candidateId, 'alreadyVoted:', alreadyVoted);

      if (alreadyVoted) {
        console.log('[castVote] Duplicate vote prevented for candidateId:', candidateId, 'studentId:', student.studentId);
        return res.status(400).json({ message: 'Already voted for this candidate', candidateId });
      }
      if (student.votedFor.Candidates.length >= 5) {
        return res.status(400).json({ message: 'Can vote for up to 5 candidates only' });
      }

      // Push the candidate id (Mongoose will cast string -> ObjectId if necessary)
      student.votedFor.Candidates.push(candidateId);
      console.log('[castVote] student.votedFor.Candidates (after push):', student.votedFor.Candidates);
    } else {
      return res.status(400).json({ message: 'Invalid position' });
    }

    candidate.votes = (candidate.votes || 0) + 1;
    await candidate.save();

    // Mark complete voting
    if (
      student.votedFor.president &&
      student.votedFor.VicePresident &&
      Array.isArray(student.votedFor.Candidates) &&
      student.votedFor.Candidates.length === 5
    ) {
      student.hasVoted = true;
    }

    await student.save();

    return res.status(200).json({ message: `Successfully voted for ${candidate.name}`, student });
  } catch (error) {
    console.error('[castVote] Error:', error);
    return res.status(500).json({ message: 'Internal server error' });
  }
};

/**
 * Bulk candidate votes endpoint
 * Accepts { candidateIds: [id...] } and submits them in one request.
 */
exports.castBulkVotes = async (req, res) => {
  const { candidateIds } = req.body;
  const { studentId } = req.student || {};

  console.log('[castBulkVotes] Incoming body:', req.body);
  console.log('[castBulkVotes] Authenticated student info:', req.student);

  if (!Array.isArray(candidateIds) || candidateIds.length === 0) {
    return res.status(400).json({ message: 'candidateIds must be a non-empty array' });
  }

  if (candidateIds.length > 5) {
    return res.status(400).json({ message: 'Can vote for up to 5 candidates only' });
  }

  // Deduplicate payload
  const uniqueIds = [...new Set(candidateIds.map(id => String(id)))];
  if (uniqueIds.length !== candidateIds.length) {
    return res.status(400).json({ message: 'Duplicate candidate ids in request payload' });
  }

  try {
    const student = await Student.findOne({ studentId });
    if (!student) return res.status(404).json({ message: 'Student not found' });

    if (!student.votedFor) student.votedFor = {};
    if (!Array.isArray(student.votedFor.Candidates)) student.votedFor.Candidates = [];

    // Check for conflicts with already-voted candidates
    const already = uniqueIds.filter(id => student.votedFor.Candidates.some(e => String(e) === String(id)));
    if (already.length > 0) {
      console.log('[castBulkVotes] Duplicate candidates detected for student:', student.studentId, 'duplicates:', already);
      return res.status(400).json({ message: 'Already voted for candidate(s)', conflicting: already });
    }

    if (student.votedFor.Candidates.length + uniqueIds.length > 5) {
      return res.status(400).json({ message: 'Can vote for up to 5 candidates only' });
    }

    // Validate all candidate IDs exist
    const candidates = await Candidate.find({ _id: { $in: uniqueIds } });
    const foundIds = candidates.map(c => String(c._id));
    const missing = uniqueIds.filter(id => !foundIds.includes(String(id)));
    if (missing.length > 0) {
      return res.status(404).json({ message: 'Some candidates not found', missing });
    }

    // Increment votes for each candidate
    for (const id of uniqueIds) {
      await Candidate.findByIdAndUpdate(id, { $inc: { votes: 1 } });
    }

    // Append to student's votedFor.Candidates
    student.votedFor.Candidates = student.votedFor.Candidates.concat(uniqueIds);

    // Mark complete voting when all positions are filled
    if (
      student.votedFor.president &&
      student.votedFor.VicePresident &&
      Array.isArray(student.votedFor.Candidates) &&
      student.votedFor.Candidates.length === 5
    ) {
      student.hasVoted = true;
    }

    await student.save();

    return res.status(200).json({ message: 'Successfully voted for candidates', student });
  } catch (error) {
    console.error('[castBulkVotes] Error:', error);
    return res.status(500).json({ message: 'Internal server error' });
  }
};