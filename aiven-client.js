// aiven-client.js — real Aiven API client for the 3D Aiven Console demo.
//
// loadReal() -> Promise<
//   | { ok: false, reason: string }                      // token missing / rejected (401/403/network error)
//   | { ok: true, project: string, services: Service[], scopes: string[], servicesDenied: string | null }
// >
// scopes = the JWT's `scope` claim; servicesDenied = the API's 403 message (e.g. "missing scopes: services:read")
// when listing services was refused and so none could be read, else null.
// Service = { name, type, state, plan, cloud, uri, params: { host, port, user, password, dbname, sslmode } }
//
// Flow: the platform sidecar adds `X-Aiven-Access-Token` to requests reaching the container, nginx echoes it at
// /api/token, and the browser then calls the Aiven API (base URL = the JWT's `aud` claim) directly.
// URL overrides for local testing: ?token=<jwt>  ?api=<api base url>

const log = (...args) => console.log('[aiven]', ...args);

async function getToken(query) {
  const fromUrl = query.get('token');
  if (fromUrl) {
    log('token taken from the ?token= URL parameter');
    return fromUrl.trim();
  }
  log('GET /api/token (the container echoes the X-Aiven-Access-Token request header)');
  try {
    const r = await fetch('/api/token', { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    if (!r.ok) return '';
    return (await r.text()).trim();
  } catch {
    return '';
  }
}

// Reads (does not verify) the JWT payload.
function decodeClaims(token) {
  try {
    const b64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))));
  } catch {
    return {};
  }
}

function mapService(s) {
  const p = s.service_uri_params || {};
  const port = p.port === undefined || p.port === '' || isNaN(Number(p.port)) ? p.port ?? '' : Number(p.port);
  return {
    name: s.service_name,
    type: s.service_type,
    state: s.state,
    plan: s.plan,
    cloud: s.cloud_name,
    uri: s.service_uri || '',
    params: {
      host: p.host ?? '',
      port,
      user: p.user ?? '',
      password: p.password ?? '', // may be empty or a redacted placeholder; never invented
      dbname: p.dbname ?? '',
      sslmode: p.sslmode ?? '',
    },
  };
}

export async function loadReal() {
  const query = new URLSearchParams(location.search);

  const token = await getToken(query);
  if (!token) {
    log('no token: is the port secured with aiven_platform and non-empty scopes?');
    return { ok: false, reason: 'no token' };
  }

  const claims = decodeClaims(token);
  const base = (query.get('api') || claims.aud || '').replace(/\/+$/, '');
  if (!base) return { ok: false, reason: 'token has no aud claim (API base URL unknown)' };
  const scopes = [claims.scope ?? ''].flat().join(' ').split(/[\s,]+/).filter(Boolean); // string or array claim
  log(`token received: scopes "${scopes.join(' ')}", API base (aud) ${base}`);

  // Throws an Error carrying .status and a '<status> <message>' text on any non-2xx or network failure.
  async function get(path) {
    let r;
    try {
      r = await fetch(`${base}/v1${path}`, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(10000) });
    } catch (e) {
      throw Object.assign(new Error(`network error: ${e.message}`), { status: 0 });
    }
    const body = await r.json().catch(() => ({}));
    log(`GET /v1${path.split('?')[0]} -> ${r.status}`);
    if (!r.ok) throw Object.assign(new Error(`${r.status} ${body.message || r.statusText}`), { status: r.status, apiMessage: body.message });
    return body;
  }

  let projects;
  try {
    projects = ((await get('/project')).projects || []).map((p) => p.project_name);
  } catch (e) {
    log(`token not accepted: ${e.message}`);
    return { ok: false, reason: e.message };
  }
  log(`token accepted, ${projects.length} project(s) visible`);

  const services = [];
  let project = projects[0] || '';
  let firstFound = false;
  let denied = null; // message of a 403 on a service listing (typically a missing scope)
  for (const name of projects) {
    const projectPath = `/project/${encodeURIComponent(name)}/service`;
    let list;
    try {
      list = (await get(projectPath)).services || [];
    } catch (e) {
      log(`skipping project ${name}: ${e.message}`);
      if (e.status === 403) denied ??= e.apiMessage || e.message;
      continue;
    }
    for (const item of list) {
      const servicePath = `${projectPath}/${encodeURIComponent(item.service_name)}`;
      let detail = item; // fall back to the list entry if the detail call fails
      try {
        detail = (await get(`${servicePath}?include_secrets=true`)).service;
      } catch (e) {
        if (e.status === 403) {
          log(`no permission to read secrets of ${item.service_name}, retrying without include_secrets`);
          try {
            detail = (await get(servicePath)).service;
          } catch (e2) {
            log(`service ${item.service_name}: ${e2.message}`);
          }
        } else {
          log(`service ${item.service_name}: ${e.message}`);
        }
      }
      if (!firstFound) {
        project = name;
        firstFound = true;
      }
      services.push(mapService(detail || item));
    }
  }

  const servicesDenied = services.length ? null : denied;
  log(`done: ${services.length} service(s), project "${project}"${servicesDenied ? `, services denied: ${servicesDenied}` : ''}`);
  return { ok: true, project, services, scopes, servicesDenied };
}
