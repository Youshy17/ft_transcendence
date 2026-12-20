# PITCH frontend

PITCH is the React + TypeScript homepage for the ft_transcendence football tournament platform. The app entry renders the V9 homepage. Its tournament cards and feature previews use local sample data.

Run the project through Docker and open the HTTPS address configured in the root environment. See the [team handbook](../README-SIMPLE.md) for stack setup. Caddy serves the frontend and the API on the same origin. The Vite server listens on internal port 4200.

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
| Auth | `/api/auth/register`, `/api/auth/login`, `/api/auth/me`, `/api/auth/logout` | Account integration awaits agreement on shared JWT claims and session behavior. |
| Users | `/api/users/ping`, `/api/users/health`, and bearer-protected profile, player, and friendship routes | A real session is required before the frontend can load the current profile with `GET /api/users/me`. |
| Competition | `/api/competitions/ping`, `/api/competitions/health` | Featured cards still show sample data. Directory, details, and creation await domain endpoints. |
| Matches, statistics, and chat | Their `/ping` and `/health` routes under the configured `/api` prefixes | No homepage requests are required. |

The router serves V9 at `/`. `/account` and `/admin` are route placeholders for signed-in users and administrators respectively. A shared layout keeps the V9 header, footer, and navigation notices in one place. Unconfirmed destinations still show the existing notices.

Guests can visit `/login` and `/register` from the homepage. `/account/onboarding` requires an authenticated `AuthState`. Each form validates locally and shows an unavailable message on valid submission while the backend JWT, role, and session contracts are being aligned. The account routes load their form code on demand.

[AuthState](src/auth.ts) lets a future session provider pass loading, guest, or authenticated state into the app. An authenticated state carries a bearer access token and the user service's `sub`, `email`, and `role[]` identity. The entry point defaults to guest. The frontend guards control which page is shown. The backend remains responsible for authorization.

Use [requestJson](src/api/request.ts) and the [user service wire types](src/api/userTypes.ts) for future API calls. Send requests through Caddy with relative paths such as `/api/users/me` or `/api/users/` for the user collection. Pass a bearer token only when one is available from the session provider. A successful request returns `data` or `empty`. Failures expose an `ApiError` kind and an HTTP status when available. The session provider will decide how to respond to `unauthorized` once the session contract exists.

## Server state

The entry point supplies one [QueryClient](src/api/queryClient.ts) to the app. TanStack Query manages server data and request state. Use React Context for the session and native React hooks for local UI state.

- **Typing and cancellation.** Define queries and mutations alongside the feature that uses them. Give `requestJson<Response, Body>()` the endpoint's wire types and let TanStack Query infer the result type from the function. Pass the query function's `signal` to `requestJson`. For example, the profile query can use `requestJson<UserProfile>` and a profile update can use `requestJson<UserProfile, UpdateUser>`. Enable private queries only while the matching account is authenticated.
- **Keys and invalidation.** Use readonly keys from general to specific, such as `['public', 'competitions', filters]` for a public list and `['private', accountId, 'users', 'me']` for the signed-in profile. Include inputs that change the result. After a successful write, invalidate the affected key or list prefix. Await invalidation if the UI should wait for fresh data.
- **Loading and errors.** Use `isLoading` for the first active query and keep existing data visible during background refreshes. Render empty success separately from failure. Use `isPending` to prevent duplicate mutation submissions and handle API failures using `ApiError.status` or `kind`. Queries retry network failures and HTTP 5xx once. HTTP 401 and 403 surface immediately. Mutations have no automatic retries.
- **Session changes.** When the session ends or the account changes, disable the previous account's queries, await `queryClient.cancelQueries()`, and call `queryClient.clear()` before enabling the next account's queries. This clears query and mutation data together, so public reads will fetch again. A mutation already sent to the server can still finish. Private mutation callbacks must ignore results from a previous session before updating or invalidating the cache.
- **Credentials.** Call credential and token endpoints through the session layer using `requestJson` directly. Keep passwords and tokens out of query keys, data, metadata, and mutation variables or results. Private query and mutation functions should obtain the matching account's bearer token from the session layer at request time and pass it directly to the transport.

## Forms and icons

- **Forms.** Define a Zod schema beside the form using the confirmed API rules. Use `useForm({ resolver: zodResolver(schema) })` with the resolver from `@hookform/resolvers/zod`. Let the resolver infer the validated values, or use `z.input<typeof schema>` and `z.output<typeof schema>` when typing transformed inputs explicitly. Use `handleSubmit` for validated submissions and map backend errors to fields or a form-level message. Associate input errors with their fields using `aria-describedby` and `aria-invalid`.
- **Icons.** Import individual named components from `lucide-react`. Use `currentColor` and the existing CSS sizing. Mark decorative icons `aria-hidden="true"` and give icon-only buttons an accessible name on the button. Keep the PITCH brand and approved V9 assets in their existing components.
