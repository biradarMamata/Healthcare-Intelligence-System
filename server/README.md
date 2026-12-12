# Healthcare Intelligence System API

An educational medical-knowledge API built with Express and MongoDB. It organizes reviewed disease, symptom, and management knowledge for exploration; it does **not** diagnose, estimate disease probabilities, prescribe treatment, or replace professional medical advice.

## Architecture at a glance

- `server.js` loads environment configuration, connects to MongoDB, and starts/stops the HTTP server. `config/db.js` keeps the existing `MONGO_URI`-based connection.
- `app.js` configures HTTP security, CORS, JSON size limits, the health check, API routes, and centralized errors. Keeping app setup separate makes it testable without opening a database connection.
- `models/` defines normalized Mongoose records and references. `DiseaseSymptom` links symptoms and diseases; `Treatment` stores reviewed general management information; reports store short-lived, user-owned snapshots.
- `routes/` maps HTTP paths to middleware and controllers. `controllers/` handles request/response concerns; `services/` contains reusable mapping, comparison, medical knowledge, and PDF logic.
- `middleware/`, `validators/`, and `utils/` implement authentication/authorization, request validation, rate limiting, common API responses, errors, and pagination.
- `services/external/` provides validated, timed, cached adapters for the Monarch Initiative and Disease Ontology APIs. External knowledge stays out of MongoDB; the database continues to store accounts and user-owned reports.
- Public endpoints only return diseases/symptoms marked `published`, reviewed associations, and reviewed management records. Admin-created records start as drafts. The optional seed data also stays draft and is never loaded automatically.

## Requirements and setup

Use Node.js 20+ (Mongoose 9 requirement) and MongoDB Atlas or a local MongoDB instance.

```powershell
cd server
npm install
```

If `server/.env` does not exist, copy `.env.example` to `.env`. If it already exists, **do not replace it**: preserve its current MongoDB URI and add only any missing settings, especially a unique `JWT_SECRET` with at least 32 characters. Configure `CORS_ORIGINS` for the frontend origin. `.env` is ignored by git.

```powershell
npm run dev
npm start
npm test
```

The server listens on port `5000` unless `PORT` is set. The process will not start if MongoDB is unavailable or `MONGO_URI` is missing. Authentication endpoints return a configuration error until `JWT_SECRET` is set; no insecure development secret is generated.

### Environment variables

| Variable | Purpose |
| --- | --- |
| `PORT` | HTTP port (default `5000`). |
| `MONGO_URI` | MongoDB connection string; keep credentials private. |
| `MONGO_SERVER_SELECTION_TIMEOUT_MS` | Mongo connection timeout (default `10000`). |
| `JWT_SECRET` | HS256 signing secret, at least 32 characters. |
| `JWT_EXPIRES_IN` | JWT lifetime accepted by `jsonwebtoken` (default `1d`). |
| `CORS_ORIGINS` | Comma-separated exact browser origins (default `http://localhost:5173`). |
| `REPORT_RETENTION_DAYS` | Saved report retention, bounded to 1–365 days (default `90`). |
| `ALLOW_DEMO_SEED` | Must explicitly be `true` to run the local draft-data seed script. |
| `EXTERNAL_API_TIMEOUT_MS` | External provider request timeout in milliseconds (default `12000`; allowed range `1000`–`60000`). |
| `EXTERNAL_API_CACHE_TTL_MS` | Successful external response cache duration in milliseconds (default `300000`; allowed range `1000`–`86400000`). |
| `MONARCH_API_BASE_URL` | Monarch API base URL; defaults to `https://api-v3.monarchinitiative.org/`. |
| `DISEASE_ONTOLOGY_API_BASE_URL` | Disease Ontology API base URL; defaults to `https://api.disease-ontology.org/v1/`. |
| `OPENTARGETS_API_BASE_URL` | Open Targets GraphQL endpoint; defaults to `https://api.platform.opentargets.org/graphql`. |

### Seed local sample records (optional)

The seed script is manual and guarded. It refuses to run in production and unless `ALLOW_DEMO_SEED=true`. It creates clearly labeled, draft-only examples with a CDC source URL. It does not create an administrator, publish knowledge, or create treatment instructions.

```powershell
$env:ALLOW_DEMO_SEED = "true"
npm run seed
```

Remove the temporary environment variable after use. Seeded knowledge is not visible through public endpoints until independently reviewed and published through the admin workflow.

### Initial administrator

Public registration always creates a `user` role. Never add a role field to registration or expose an admin-bootstrap endpoint. Provision the first administrator directly through a trusted, access-controlled MongoDB administrative session (for example, promote a known account's role to `admin`). Use a least-privilege application database account and protect the administrator account with strong credentials.

## API conventions

JSON success responses use `{ "success": true, "message": "...", "data": {}, "meta": {} }`. Errors use `{ "success": false, "message": "...", "errors": [] }`. List endpoints accept `page` and `limit` (maximum `100`); disease/symptom lists also accept `search`, `category`, `sort` (`name` or `createdAt`), and `order` (`asc` or `desc`).

Send authenticated requests with `Authorization: Bearer <token>`. Logout stores a short-lived SHA-256 hash of the current token as a server-side revocation record, checked by authentication middleware. JWT expiry remains the fallback; server reset/restart does not remove revoked records because they are persisted in MongoDB.

### Health and public knowledge

| Method and path | Description |
| --- | --- |
| `GET /api/health` | API timestamp and MongoDB connectivity; returns `503` if the database is disconnected. |
| `GET /api/diseases` | Published diseases, search/filter/sort/pagination. |
| `GET /api/diseases/:identifier` | Published disease by Mongo ID or slug, reviewed symptoms and management. |
| `GET /api/symptoms` | Published symptoms, search/filter/sort/pagination. |
| `GET /api/symptoms/:identifier` | Published symptom and reviewed associated diseases. |
| `POST /api/mapping/symptoms` | Body: `{ "symptoms": ["cough", "<symptom-id>"] }`. Exact canonical names/IDs only; includes unknown inputs and limitations. |
| `POST /api/comparisons` | Body: `{ "diseases": ["slug-a", "slug-b"] }`; compare 2–5 published records. |

Mapping scores are the percentage of recognized submitted symptoms with reviewed associations for that disease. They are **not probabilities or diagnostic confidence**. Unknown inputs are reported rather than fuzzily mapped, and duplicates count once.

### External biomedical knowledge

The external-data routes below use Monarch Initiative API v3 and the Disease Ontology API. Monarch request parameters and response fields follow its published OpenAPI schema; Disease Ontology search uses the documented JSON `POST /terms/search` request. External responses are fetched on demand and are not persisted to MongoDB.

| Method and path | Description |
| --- | --- |
| `GET /api/external/status` | Checks live Monarch, Disease Ontology, and Open Targets endpoints plus in-memory cache statistics. |
| `GET /api/external/diseases?search=asthma&limit=12&offset=0` | Searches Monarch's `human_disease` scope and enriches matching terms with Disease Ontology metadata when available. Disease Ontology-only results are returned if Monarch has no matches. |
| `GET /api/external/diseases/:id` | Retrieves a `MONDO:` disease from Monarch or a `DOID:` disease from Disease Ontology, with the other source added when a cross-reference/match is available. |
| `GET /api/external/diseases/:id/phenotypes?limit=100&offset=0` | Returns direct Monarch disease-to-phenotype association records and their source evidence. If no corresponding Monarch entity exists, evidence is reported as unavailable rather than an empty negative finding. |
| `GET /api/external/symptoms?search=seizure&limit=12&offset=0` | Searches Monarch's `HP` namespace and returns standardized HPO identifiers, labels, definitions, and synonyms. |
| `GET /api/external/symptoms/:id/diseases?limit=100&offset=0` | Returns direct Monarch disease associations for a validated HPO identifier. |
| `POST /api/external/disease-mapping` | Body: `{ "phenotypeIds": ["HP:0001250"], "limit": 10 }`. Resolves each identifier through Monarch, then submits validated terms to the documented Monarch semantic-similarity search for `Human Diseases` using `object_to_subject` directionality. Response preserves the source score, metric, similarity details, and direct association evidence when returned. |

These public routes are rate-limited with the existing sensitive-request limiter. Successful responses are cached in memory, identical in-flight requests are coalesced, and failed or malformed upstream responses are never cached. Temporary network, rate-limit, and upstream server failures receive a bounded retry; upstream failures use the standard API error shape. Monarch scores are source similarity measures, not disease probabilities. Missing direct evidence is not evidence that an association does not exist. See [Monarch API v3 documentation](https://api-v3.monarchinitiative.org/v3/docs) and the [Disease Ontology API documentation](https://prototype.disease-ontology.org/do-kb/api_doc/); Disease Ontology terms are CC0 1.0, and the UI retains provider attribution and available references.

### Authentication and personal reports

| Method and path | Description |
| --- | --- |
| `POST /api/auth/register` | Register with `name`, `email`, and a password of 12–128 characters; role is always `user`. |
| `POST /api/auth/login` | Returns a bearer token. |
| `GET /api/auth/me` | Current authenticated account. |
| `POST /api/auth/logout` | Stateless logout instruction; client discards token. |
| `POST /api/reports/disease/:slug/pdf` | Stream a PDF for a published disease; authenticated callers also save a private expiring snapshot. |
| `POST /api/reports/comparison/pdf` | Body matches comparison request; stream PDF and optionally save for authenticated caller. |
| `GET /api/reports/saved` | List only the caller's unexpired reports. |
| `GET /api/reports/saved/:id/pdf` | Download only the caller's report snapshot. |
| `DELETE /api/reports/saved/:id` | Delete only the caller's saved report. |
| `GET /api/users/reports` | Alias for the current user's saved reports. |

Reports contain knowledge snapshots, not patient identifiers or submitted personal symptoms. MongoDB TTL cleanup is eventual; endpoints also filter expired records.

### Admin knowledge curation

Every `/api/admin` endpoint requires a valid token with the `admin` role. Records are created as drafts. Supported resources and actions:

- `/api/admin/diseases` and `/api/admin/symptoms`: `GET` (optional `reviewStatus` filter), `POST`, `PATCH /:id`, `PATCH /:id/review`.
- `/api/admin/associations` and `/api/admin/treatments`: same actions; association review requires evidence text and references, treatment review requires references.
- Disease publication requires references and a medical review date. Public matching only uses published diseases/symptoms and reviewed associations.
- Admin writes use explicit allow-lists; client-supplied roles, review metadata, and arbitrary MongoDB operators are not accepted as update fields.

## Security and medical-safety notes

Passwords are stored as bcrypt hashes. JWT uses HS256 and requires an environment secret. Helmet, exact-origin CORS, express-validator, bounded JSON bodies, auth/sensitive-route rate limits, role checks, owner checks, and centralized safe errors are enabled. Do not log request bodies, secrets, or tokens. Restrict Atlas network access and use a least-privilege MongoDB user.

Only curated references and reviewed records should be published. Verify sources, content, and dates before review. The API intentionally does not generate prescriptions or medication dosages. Association and comparison output is educational—not medical advice; seek a qualified clinician for personal health concerns or urgent care for emergencies.

## Tests

`npm test` runs Node's built-in test runner. Tests cover health/error response shapes, exact symptom normalization, empty and unknown symptom inputs, duplicate handling, and overlapping association scoring without needing a live database.
