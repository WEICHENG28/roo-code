const express = require('express');

const router = express.Router();

function notImplemented(req, res) {
  return res.status(422).json({
    error: {
      code: 'BUSINESS_RULE_VIOLATION',
      message: 'TODO: Phase 2 implementation pending',
      details: {
        route: `${req.method} ${req.originalUrl}`,
        phase: 'phase-2'
      },
      request_id: req.requestId || null
    }
  });
}

router.get('/history/sessions', notImplemented);
router.get('/focus-sessions', notImplemented);
router.get('/history/sessions/:session_id', notImplemented);

module.exports = router;

