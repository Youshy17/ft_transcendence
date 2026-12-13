'use strict';
const { Router } = require('express');
const { createMatchesService } = require('../services/matches');
const { validateMatchId, validateMatchQuery } = require('../middleware/validate');

function createMatchesRouter(models, { optionalAuth = (_req,_res,next) => next(), canModerate } = {}) {
  const router = Router();
  const service = createMatchesService(models);

  router.get('/', optionalAuth, validateMatchQuery, async (req, res, next) => {
    try {
      return res.json(await service.listMatches(req.validatedQuery));
    } catch (error) { return next(error); }
  });

  router.get('/:id/events', optionalAuth, validateMatchId, async (req, res, next) => {
    try {
      return res.json(await service.getEvents(req.params.id));
    } catch (error) { return next(error); }
  });

  router.get('/:id/lineups', optionalAuth, validateMatchId, async (req, res, next) => {
    try {
      return res.json(await service.getLineups(req.params.id));
    } catch (error) { return next(error); }
  });

  router.get('/:id', optionalAuth, validateMatchId, async (req, res, next) => {
    try {
      const match = await service.getMatch(req.params.id);
      if (req.auth && canModerate) match.canModerate = await canModerate(req.auth.payload, match.tournamentId);
      return res.json(match);
    } catch (error) { return next(error); }
  });

  return router;
}

module.exports = { createMatchesRouter };
