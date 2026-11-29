import test from 'node:test';
import assert from 'node:assert/strict';
import { loadSiteModule, siteRequire } from './load-site-module.mjs';

const baseJob = {
  id: 'replay-fixture', periodKey: 'banking-2023', periodLabel: 'Fixture period',
  status: 'completed', asOfTimestamp: new Date('2023-03-15T00:00:00.000Z'),
  signalsEvaluated: 8, directionAccuracy: 62.5, resultJson: '{"directionChecks":8,"directionAgreed":5}',
  error: null, createdBy: 'operator@example.invalid',
  createdAt: new Date('2026-11-01T12:00:00.000Z'), completedAt: new Date('2026-11-01T12:00:01.000Z'),
};

async function serverHarness() {
  let rows = [], readError = null, authStatus = 200;
  const reads = [], enqueues = [];
  const unexpectedWork = () => { throw Error('A replay read must not execute or audit a replay'); };
  const replay = await loadSiteModule('../apps/site/src/lib/ops/replay.ts', {
    '@motivefx/database': { prisma: { opsReplayJob: {
      findMany: async query => { reads.push(query); if (readError) throw readError; return rows; },
      create: unexpectedWork, update: unexpectedWork, findUnique: unexpectedWork,
    } } },
    '@/lib/terminal/market-truth/signal-confluence': { classifyMotiveStance: unexpectedWork },
    './audit': { recordAudit: unexpectedWork },
  });
  const response = (body, status = 200) => Response.json(body, { status });
  const route = await loadSiteModule('../apps/site/src/app/api/admin/replay/route.ts', {
    '@/lib/admin': { requireAdmin: async () => authStatus === 200
      ? { ok: true, session: { id: 'operator-fixture', email: 'operator@example.invalid' } }
      : { ok: false, status: authStatus, error: 'Denied' } },
    '@/lib/api': {
      json: response, badRequest: error => response({ error }, 400),
      unauthorized: error => response({ error }, 401), forbidden: error => response({ error }, 403),
      serverError: error => response({ error }, 500),
    },
    '@/lib/ops/replay': { ...replay, enqueueReplayJob: async input => {
      enqueues.push(input); return { id: 'queued-fixture', status: 'queued' };
    } },
  }, '', { console: { ...console, error: () => {} } });
  return {
    replay, route, reads, enqueues,
    setRows: value => { rows = value; },
    failRead: value => { readError = value ? Error('Private database failure detail') : null; },
    setAuth: value => { authStatus = value; },
  };
}

test('a successful empty replay read returns an empty history without execution', async () => {
  const h = await serverHarness();
  const response = await h.route.GET();
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.deepEqual(body.jobs, []);
  assert.equal(body.periods.length, 7);
  assert.deepEqual(JSON.parse(JSON.stringify(h.reads)), [{ orderBy: { createdAt: 'desc' }, take: 30 }]);
  assert.deepEqual(h.enqueues, []);
});

test('storage rejection propagates through the helper and becomes an unavailable API response', async () => {
  const h = await serverHarness(); h.failRead(true);
  await assert.rejects(h.replay.listReplayJobs(), /Private database failure detail/);
  const response = await h.route.GET();
  assert.equal(response.status, 500);
  assert.deepEqual(await response.json(), { error: 'Could not load replay jobs' });
  assert.equal(h.reads.length, 2);
  assert.deepEqual(h.enqueues, []);
});

test('replay GET exposes the accurate metric alias while preserving all legacy values', async () => {
  const h = await serverHarness();
  h.setRows([baseJob, { ...baseJob, id: 'unknown', directionAccuracy: null }]);
  const body = await (await h.route.GET()).json();
  assert.equal(body.jobs[0].signalStanceAgreement, 62.5);
  assert.equal(body.jobs[0].directionAccuracy, 62.5);
  assert.equal(body.jobs[0].signalsEvaluated, 8);
  assert.deepEqual(body.jobs[0].result, { directionChecks: 8, directionAgreed: 5 });
  assert.equal(body.jobs[0].createdAt, baseJob.createdAt.toISOString());
  assert.equal(body.jobs[1].signalStanceAgreement, null);
  assert.equal(body.jobs[1].directionAccuracy, null);
  assert.deepEqual(h.enqueues, []);
});

for (const status of [401, 403]) test(`replay authorization rejection ${status} precedes reads and enqueue calls`, async () => {
  const h = await serverHarness(); h.setAuth(status);
  assert.equal((await h.route.GET()).status, status);
  assert.equal((await h.route.POST(new Request('https://fixture.invalid/api/admin/replay', {
    method: 'POST', body: JSON.stringify({ periodKey: 'banking-2023' }),
  }))).status, status);
  assert.deepEqual(h.reads, []); assert.deepEqual(h.enqueues, []);
});

test('the existing POST contract still delegates once with the authenticated operator identity', async () => {
  const h = await serverHarness();
  const response = await h.route.POST(new Request('https://fixture.invalid/api/admin/replay', {
    method: 'POST', body: JSON.stringify({ periodKey: 'banking-2023' }),
  }));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true, job: { id: 'queued-fixture', status: 'queued' } });
  assert.deepEqual(JSON.parse(JSON.stringify(h.enqueues)), [{
    periodKey: 'banking-2023', actorId: 'operator-fixture', actorEmail: 'operator@example.invalid',
  }]);
  assert.deepEqual(h.reads, []);
});

async function uiHarness(fetchResponse) {
  const React = siteRequire('react'), jsx = siteRequire('react/jsx-runtime');
  const states = [], callbacks = [], buttons = [], scheduled = [];
  let stateIndex = 0, callbackIndex = 0;
  const capture = factory => (type, props, ...rest) => {
    if (type === 'button') buttons.push(props);
    return factory(type, props, ...rest);
  };
  const mod = await loadSiteModule('../apps/site/src/components/admin/ops-historical-replay.tsx', {
    react: {
      ...React,
      useState: initial => {
        const index = stateIndex++;
        if (!(index in states)) states[index] = typeof initial === 'function' ? initial() : initial;
        return [states[index], next => { states[index] = typeof next === 'function' ? next(states[index]) : next; }];
      },
      useEffect: () => {},
      useCallback: callback => { callbacks[callbackIndex++] = callback; return callback; },
    },
    'react/jsx-runtime': { ...jsx, jsx: capture(jsx.jsx), jsxs: capture(jsx.jsxs) },
    'lucide-react': siteRequire('lucide-react'),
  }, '', {
    fetch: (...args) => fetchResponse(...args),
    window: { setTimeout: (callback, delay) => { scheduled.push({ callback, delay }); } },
  });
  function render() {
    stateIndex = 0; callbackIndex = 0; buttons.length = 0;
    return siteRequire('react-dom/server').renderToStaticMarkup(React.createElement(mod.OpsHistoricalReplay));
  }
  return {
    render, load: () => callbacks[0](), scheduled,
    clickQueue: async () => {
      const button = buttons.find(item => item.children === 'Queue replay');
      assert.ok(button, 'Expected the existing replay queue button');
      button.onClick();
      await new Promise(resolve => setImmediate(resolve));
    },
  };
}

test('the actual replay component distinguishes initial loading from a successful empty read', async () => {
  const server = await serverHarness();
  const ui = await uiHarness(() => server.route.GET());
  const loading = ui.render();
  assert.match(loading, /Loading replay history/);
  assert.doesNotMatch(loading, /No replay jobs yet/);
  await ui.load();
  const empty = ui.render();
  assert.match(empty, /No replay jobs yet/);
  assert.doesNotMatch(empty, /history is unavailable|Loading replay history/);
});

test('an initial unavailable route response cannot render a successful empty replay history', async () => {
  const server = await serverHarness(); server.failRead(true);
  const ui = await uiHarness(() => server.route.GET()); ui.render(); await ui.load();
  const unavailable = ui.render();
  assert.match(unavailable, /role="alert"/);
  assert.match(unavailable, /Replay history is unavailable\. Refresh to retry/);
  assert.doesNotMatch(unavailable, /No replay jobs yet|Private database failure detail/);
});

test('refresh failure hides stale results and a successful retry restores genuine empty state', async () => {
  const server = await serverHarness(); server.setRows([baseJob]);
  const ui = await uiHarness(() => server.route.GET()); ui.render(); await ui.load();
  const populated = ui.render();
  assert.match(populated, /Fixture period/);
  assert.match(populated, /62\.5%/);
  server.failRead(true); await ui.load();
  const failed = ui.render();
  assert.match(failed, /Replay history is unavailable/);
  assert.doesNotMatch(failed, /Fixture period|62\.5%|No replay jobs yet/);
  server.failRead(false); server.setRows([]); await ui.load();
  const recovered = ui.render();
  assert.match(recovered, /No replay jobs yet/);
  assert.doesNotMatch(recovered, /Replay history is unavailable/);
});

test('network failures also remain unavailable rather than an empty history', async () => {
  const ui = await uiHarness(async () => { throw Error('Network unavailable'); });
  ui.render(); await ui.load();
  const html = ui.render();
  assert.match(html, /Replay history is unavailable/);
  assert.doesNotMatch(html, /No replay jobs yet/);
});

for (const [name, fields, expected] of [
  ['accurate zero value', { signalStanceAgreement: 0, directionAccuracy: 62.5 }, '0%'],
  ['legacy API compatibility', { directionAccuracy: 62.5 }, '62.5%'],
  ['explicit unknown value', { signalStanceAgreement: null, directionAccuracy: 62.5 }, '—'],
]) test(`actual replay component labels and explains ${name}`, async () => {
  const ui = await uiHarness(async () => Response.json({
    periods: [], jobs: [{ ...baseJob, createdAt: baseJob.createdAt.toISOString(), ...fields }],
  }));
  ui.render(); await ui.load();
  const html = ui.render();
  assert.match(html, /<th>Signal-stance agreement<\/th>/);
  assert.match(html, /up to 40 symbols/);
  assert.match(html, /both signals are at least 55, or both are below 55/);
  assert.match(html, /Realized market returns and predictive accuracy are not measured/);
  assert.doesNotMatch(html, /Direction accuracy/);
  assert.ok(html.includes(`<td>${expected}</td>`));
});

test('an enqueue failure keeps a successfully loaded history visible and separate from read errors', async () => {
  const server = await serverHarness(); server.setRows([baseJob]);
  const requests = [];
  const ui = await uiHarness(async (url, init) => {
    requests.push({ url, init });
    return init?.method === 'POST'
      ? Response.json({ error: 'Could not enqueue replay' }, { status: 500 })
      : server.route.GET();
  });
  ui.render(); await ui.load(); ui.render(); await ui.clickQueue();
  const html = ui.render();
  assert.match(html, /Could not enqueue replay/);
  assert.match(html, /Fixture period/);
  assert.match(html, /62\.5%/);
  assert.doesNotMatch(html, /Replay history is unavailable|No replay jobs yet/);
  assert.equal(requests.filter(request => request.init?.method === 'POST').length, 1);
  assert.deepEqual(ui.scheduled, []);
});
