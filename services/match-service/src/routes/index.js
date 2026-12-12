'use strict';
const { Router } = require('express');
const { createMatchesRouter } = require('./matches.routes');
const models = require('../models');

const router = Router();

// Keep platform ping before the dynamic /:id route.
router.get('/ping', (_req, res) => {
  res.json({ pong: true, service: process.env.SERVICE_NAME });
});

router.use(createMatchesRouter(models));

module.exports = router;
