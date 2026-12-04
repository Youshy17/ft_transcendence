# PITCH frontend

PITCH is the React + TypeScript homepage for the ft_transcendence football tournament platform. The app entry renders the V9 homepage. Its tournament cards and feature previews use local sample data.

Run the project through Docker and open the HTTPS address configured in the root environment. See the [team handbook](../README-SIMPLE.md) for stack setup. NGINX serves the frontend and the API on the same origin. The Vite server listens on internal port 4200.

For frontend-only work, run the following from this directory with Node 24 and npm.

```sh
npm ci
npm run dev
npm run lint
npm run build
```

Open the URL printed by Vite. The build runs TypeScript checks before bundling.

## Service integration

| Service | Verified upstream routes relevant to integration | Homepage usage |
| --- | --- | --- |
| Auth | `/api/auth/ping`, `/api/auth/health` | Sign-in, registration, and sessions await an auth contract. |
| Users | `/api/users/ping`, `/api/users/health`, and bearer-protected profile, player, and friendship routes | A real session is required before the frontend can load the current profile with `GET /api/users/me`. |
| Competition | `/api/competitions/ping`, `/api/competitions/health` | Featured cards still show sample data. Directory, details, and creation await domain endpoints. |
| Matches, statistics, and chat | Their `/ping` and `/health` routes under the configured `/api` prefixes | No homepage requests are required. |

The [homepage navigation types](src/homeNavigation.ts) list the inputs for future session and router integration. The default viewer is guest. Unconfirmed destinations show a notice or unavailable text. The backend remains responsible for checking access to protected resources.
