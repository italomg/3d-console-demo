# 3D Aiven Console (demo)

A throwaway demo: a static 3D page, deployed as an Aiven runtime application, that calls the Aiven API as the
signed-in visitor and shows their services with connection details. Not production code.

## Files and data flow

- `index.html` + `world.js`: the 3D scene. `api.js`: data layer (mocks, or the real client).
- `aiven-client.js`: the real Aiven API client (`loadReal()`).
- `Dockerfile` + `nginx.conf`: static files on port 8080, plus `GET /api/token`.

1. The visitor logs in with Aiven; the platform sidecar adds `X-Aiven-Access-Token: <JWT>` to every request.
2. Browser JS cannot read request headers, so nginx echoes that header as the body of `GET /api/token`.
3. `aiven-client.js` reads the JWT's `aud` claim, which is the Aiven API base URL.
4. It calls `aud + /v1/project`, `/v1/project/{p}/service` and `/v1/project/{p}/service/{s}?include_secrets=true`
   with `Authorization: Bearer <JWT>` (on 403 it retries the last one without `include_secrets`).
5. The result is handed to the scene; a missing or rejected token becomes `{ ok: false, reason }`.

Scopes limit what the app can do: the token's scopes (JWT `scope` claim) are shown as pills in the top bar, and if
the token lacks `services:read` the project is still visible but listing services answers 403
`missing scopes: services:read`, so the village renders with the Services building padlocked.

## Run locally

```sh
python3 -m http.server 8080
# http://localhost:8080/?mock=ok      fake data
# http://localhost:8080/?mock=noscope token accepted, but without the services:read scope
# http://localhost:8080/?mock=denied  rejected token
```

Container (same image the platform builds):

```sh
podman build -t 3d-aiven-console .
podman run --rm -p 8080:8080 3d-aiven-console
curl -H 'X-Aiven-Access-Token: abc' 127.0.0.1:8080/api/token   # prints abc
```

With no sidecar there is no token, so the page shows the "no token" state. To test against a real API, pass a
token by hand: `?token=<jwt>` (and `?api=<base url>` to override the JWT's `aud`). The mocks also work in the
container (`?mock=ok`, `?mock=noscope`, `?mock=denied`).

Three.js is loaded from the jsDelivr CDN, so the visitor's browser needs internet access. Any failure while
loading (no token, 401/403, network error, timeout) ends in the empty beach with the reason in the top bar.

## Deploy as an Aiven runtime application

- Source: this repository, `Dockerfile` at the root (build path `./`).
- Port: `8080`, protocol `HTTP`.
- Port security: authentication method `aiven_platform` ("Aiven Identity") with scopes **`services:read`**
  (it brings `projects:read`, which `GET /v1/project` needs, and `payments:read` automatically).
  Without scopes no token is forwarded.
- The platform must have JWT authentication for applications enabled; otherwise saving scopes fails with 501.
- Passwords are shown only if the visitor has permission to read service credentials; otherwise they come back
  redacted.

Scopes to configure for each of the three demo cases:

| Demo case | Scopes on the port | What the visitor sees |
| --- | --- | --- |
| Full access | `services:read` | Village with Services open, lagoon, credentials card |
| Locked Services | `projects:read` + `accounts:read` | Village renders, Services padlocked ("LOCKED"), missing scope shown in red |
| Empty village | none | No token is forwarded: deserted beach |
