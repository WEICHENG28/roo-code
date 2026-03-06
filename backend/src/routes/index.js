const express = require('express');
const healthRoutes = require('./health.routes');
const authRoutes = require('./auth.routes');
const sessionsRoutes = require('./sessions.routes');
const inferenceRoutes = require('./inference.routes');
const historyRoutes = require('./history.routes');

const router = express.Router();

router.use(healthRoutes);
router.use(authRoutes);
router.use(sessionsRoutes);
router.use(inferenceRoutes);
router.use(historyRoutes);

module.exports = router;

