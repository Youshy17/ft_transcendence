'use strict';
const { Router } = require('express');
const { createMatchesRouter } = require('./matches.routes');
const wiring = require('../lib/wiring');
const { createAdminRouter } = require('./admin.routes');
const { createModerationRouter } = require('./moderation.routes');

const router = Router();

// Keep platform ping before the dynamic /:id route.
router.get('/ping', (_req, res) => {
  res.json({ pong: true, service: process.env.SERVICE_NAME });
});

router.use(createAdminRouter(wiring));
router.use(createModerationRouter(wiring));
router.use(createMatchesRouter(wiring.models, { optionalAuth: wiring.auth.optionalAuth, canModerate: wiring.canModerate }));

module.exports = router;
