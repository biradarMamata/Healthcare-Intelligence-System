# Healthcare Intelligence System Frontend

React and Vite client for the Healthcare Intelligence REST API. Disease, phenotype, disease-mapping, and phenotype-comparison pages use the backend's live Monarch Initiative and Disease Ontology integration. Browser code does not call either provider directly.

## Setup

```powershell
cd client
npm install
Copy-Item .env.example .env
npm run dev
```

Set `VITE_API_URL` to the API base URL, for example `http://localhost:5000/api`. Do not put MongoDB credentials or JWT secrets in frontend environment variables.

The disease explorer searches live Monarch disease terms with optional Disease Ontology and Open Targets enrichment. The phenotype explorer uses standardized Human Phenotype Ontology (HPO) terms and can retrieve direct associated diseases. Disease mapping requires selecting and confirming supported `HP:` identifiers before requesting Monarch semantic similarity. Similarity scores are displayed with their source metric and are not probabilities. Saved reports, saved research, account data, evidence status, and administration continue to use their existing backend routes.

## Scripts

- `npm run dev` - start Vite
- `npm run build` - create a production build
- `npm run lint` - run ESLint
- `npm run preview` - preview the production build

The interface includes public landing/authentication pages and protected application pages for disease and symptom exploration, symptom mapping, disease comparison, saved reports, profile, and admin knowledge review.
