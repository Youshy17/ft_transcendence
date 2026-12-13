'use strict';
const { Router }=require('express');
const { validateParams }=require('../middleware/validate');
const { MATCH_FIELDS,pick }=require('../services/matches');
function createAdminRouter({auth,fixtures}){
  const router=Router();
  router.post('/sync/:fixtureId',auth.requireAuth,auth.requireRole('admin'),validateParams('fixtureId'),async(req,res,next)=>{
    try{return res.status(201).json(pick(await fixtures.syncFixture(req.params.fixtureId),MATCH_FIELDS));}catch(e){return next(e);}
  });
  return router;
}
module.exports={createAdminRouter};
