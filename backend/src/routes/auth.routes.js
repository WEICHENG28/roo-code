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

router.post('/auth/login', notImplemented);
router.post('/auth/refresh', notImplemented);
router.post('/auth/logout', notImplemented);

module.exports = router;

