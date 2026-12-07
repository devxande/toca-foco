import { handleApiRequest, runScheduledMaintenance } from './router.js';
export { StudyRoomDO } from './room-do.js';

export default {
  fetch: handleApiRequest,
  scheduled(_controller, env, ctx) {
    ctx.waitUntil(runScheduledMaintenance(env));
  },
};
