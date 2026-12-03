// api.js — data layer for the 3D Aiven Console.
//
// Contract (world.js depends ONLY on this return shape):
//
//   loadAivenData() -> Promise<
//     | { ok: false, reason: string }                      // token missing / rejected by Aiven API
//     | { ok: true, project: string, services: Service[], scopes: string[], servicesDenied: string | null }
//   >
//   scopes = the token's scopes; servicesDenied = the API's refusal (e.g. "missing scopes: services:read") when
//   the project is visible but its services may not be listed (services is then []), else null.
//
//   Service = { name, type /* 'pg' */, state /* 'RUNNING' */, plan, cloud,
//               uri,  /* full postgres://user:pass@host:port/db?sslmode=require */
//               params: { host, port, user, password, dbname, sslmode } }

import { loadReal } from './aiven-client.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function mockOk() {
  const params = {
    host: 'pg-demo-crabby-project.d.aivencloud.com',
    port: 12691,
    user: 'avnadmin',
    password: 'AVNS_fAkE-cr4b_p4ssw0rd_n0t-r34l',
    dbname: 'defaultdb',
    sslmode: 'require',
  };
  return {
    ok: true,
    project: 'crabby-project',
    scopes: ['projects:read', 'accounts:read', 'services:read'],
    servicesDenied: null,
    services: [
      {
        name: 'pg-demo',
        type: 'pg',
        state: 'RUNNING',
        plan: 'hobbyist',
        cloud: 'google-europe-west1',
        uri: `postgres://${params.user}:${params.password}@${params.host}:${params.port}/${params.dbname}?sslmode=${params.sslmode}`,
        params,
      },
    ],
  };
}

// token accepted, project visible, but no services:read scope
function mockNoScope() {
  return {
    ok: true,
    project: 'crabby-project',
    scopes: ['projects:read', 'accounts:read'],
    services: [],
    servicesDenied: 'missing scopes: services:read',
  };
}

function mockDenied() {
  return { ok: false, reason: '401 token not accepted' };
}

export async function loadAivenData() {
  const mock = new URLSearchParams(location.search).get('mock');
  if (mock === 'ok') {
    await sleep(700); // let the "connecting…" state be seen
    return mockOk();
  }
  if (mock === 'noscope') {
    await sleep(700);
    return mockNoScope();
  }
  if (mock === 'denied') {
    await sleep(700);
    return mockDenied();
  }
  return loadReal();
}
