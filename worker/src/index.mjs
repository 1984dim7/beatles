import { createApi } from './api.mjs';
import { d1Store } from './d1.mjs';
import questions, { fixture } from './questions.mjs';

const handle = createApi(fixture ? [] : questions);

export default {
  fetch(request, env) {
    return handle(request, d1Store(env.DB), env);
  },
  scheduled(controller, env, ctx) {
    const day = new Date(controller.scheduledTime).toISOString().slice(0, 10);
    ctx.waitUntil(d1Store(env.DB).pruneRates(day));
  },
};
