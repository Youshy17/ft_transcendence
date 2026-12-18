'use strict';
const { Router } = require('express');

const router = Router();

// GET <ROUTE_PREFIX>/ping  -> proves Caddy -> service routing works end to end
router.get('/ping', (_req, res) => {
  res.json({ pong: true, service: process.env.SERVICE_NAME });
});

module.exports = router;