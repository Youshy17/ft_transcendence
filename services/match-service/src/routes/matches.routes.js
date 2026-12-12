'use strict';
const { Router } = require('express');
const { createMatchesService } = require('../services/matches');
const { validateMatchId, validateMatchQuery } = require('../middleware/validate');

function createMatchesRouter(models) {
  const router = Router();
  const service = createMatchesService(models);

  router.get('/', validateMatchQuery, async (req, res, next) => {
    try {
      return res.json(await service.listMatches(req.validatedQuery));
    } catch (error) { return next(error); }
  });

  router.get('/:id/events', validateMatchId, async (req, res, next) => {
    try {
      return res.json(await service.getEvents(req.params.id));
    } catch (error) { return next(error); }
  });

  router.get('/:id/lineups', validateMatchId, async (req, res, next) => {
    try {
      return res.json(await service.getLineups(req.params.id));
    } catch (error) { return next(error); }
  });

  router.get('/:id', validateMatchId, async (req, res, next) => {
    try {
      return res.json(await service.getMatch(req.params.id));
    } catch (error) { return next(error); }
  });

  return router;
}

module.exports = { createMatchesRouter };
