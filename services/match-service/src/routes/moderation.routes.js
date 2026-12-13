'use strict';
const {Router}=require('express');
const {validateParams,validateBody}=require('../middleware/validate');
function createModerationRouter({auth,moderation}){
  const router=Router();
  const run=(fn,status=200)=>async(req,res,next)=>{try{return res.status(status).json(await fn(req,req.auth.payload));}catch(e){return next(e);}};
  const id=validateParams('id');
  router.put('/:id/lineups/:teamId',auth.requireAuth,validateParams('id','teamId'),validateBody('lineup'),run((r,a)=>moderation.setLineup(r.params.id,r.params.teamId,r.validated,a)));
  router.post('/:id/start',auth.requireAuth,id,validateBody('start'),run((r,a)=>moderation.start(r.params.id,a)));
  for(const [path,kind] of [['goals','goal'],['cards','card'],['substitutions','substitution']]){
    router.post(`/:id/${path}`,auth.requireAuth,id,validateBody(kind),run((r,a)=>moderation.addEvent(r.params.id,kind,r.validated,a),201));
  }
  router.delete('/:id/events/:eventId',auth.requireAuth,validateParams('id','eventId'),run((r,a)=>moderation.undo(r.params.id,r.params.eventId,a)));
  router.post('/:id/finish',auth.requireAuth,id,validateBody('finish'),run((r,a)=>moderation.finish(r.params.id,r.validated,a)));
  return router;
}
module.exports={createModerationRouter};
