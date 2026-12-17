# Review Hub

[Try the interactive demo](https://treysonwelch.com/demos/review-hub/) · [All demos](https://treysonwelch.com/demos/)

> Independent portfolio project with synthetic data. All reviews are fictional. The demo uses simulated feeds and rating rules. AI summaries require a local installation. Hosted changes stay in memory and reset on reload.

Bring customer feedback from several storefronts into one searchable inbox. Review Hub keeps the last successful snapshot when a source goes offline, lets an operator choose reviews for a showcase, and exports a self-contained HTML page.

![Review inbox with a rating distribution, six-month history and bookmarked reviews](docs/overview.png)

## Try it

1. Open **Sources**, simulate an outage for Market, then sync. The other feeds add two reviews. Market keeps its previous eleven.
2. Reconnect and sync again. The combined total rises from 35 to 36. Another sync adds zero duplicates.
3. In **Reviews**, search for a product, choose a rating and open **Digest**. The distribution and chart reflect the filtered records. The time axis ends in the latest matching month.
4. Bookmark a review. Open **Showcase** and export the HTML. It contains selected review text, display names, products, dates, sources and ratings. Inspect it before sharing. The sample testimonials are fictional.

## Run locally

Use Node.js 24 and npm. No build step or service account is required.

```sh
npm ci
npm start
```

Open [127.0.0.1:4211](http://127.0.0.1:4211). The Node server listens on loopback and seeds fictional records on first use. It stores changes in `.data/local.sqlite`, which Git ignores. Copy [.env.example](.env.example) to `.env` and set `VOLATILE=1` for an in-memory session or change `PORT` before restarting. Node may print an experimental SQLite warning.

This is a single-machine demonstration with no login. Keep it on loopback and use fictional data. The reset control replaces the local records. It cannot undo exports.

## Stack and tests

The interface uses browser-native JavaScript modules and CSS. Node HTTP serves a small allowlist of assets and a JSON API. The built-in SQLite driver runs each mutation in a transaction. Fontsource supplies Manrope under the SIL Open Font License. Icons come from Phosphor under MIT. All assets load locally.

```sh
npm test
npx playwright install chromium
npm run test:e2e
```

The browser tests run against a separate in-memory server on port 4311. Set `PW_CHANNEL=chrome` to use an installed Chrome browser. Run `npm run format` to format the source with Prettier.

## Architecture

```mermaid
flowchart LR
  A[Three simulated providers] --> B[Format adapters]
  B --> C[Validate and deduplicate]
  J[JSON import] --> C
  C --> D[(SQLite)]
  D --> E[Filtered inbox]
  E --> F[Selected HTML showcase]
  E --> G[Rating mix]
  E --> H[Optional local summary]
```

### From different formats to one feed

The [adapters](server/feeds.js) map epoch timestamps, a ten-point survey and a five-star feed to one record type. The [merge](server/domain.js) keys on source and external ID. Replaying a batch preserves bookmarks. Changing text under an existing ID has no effect. This favors safe retries over silently editing a featured quote.

**Import** accepts 1–100 records in a JSON array, within a 128 KiB request. Use a new source name, a whole rating from 1 through 5 and a calendar date. Validation rejects the entire batch on the first malformed row.

```json
[{"source":"Pop-up","id":"card-12","author":"River Lane","product":"Tea cup","rating":4,"date":"2026-06-12","text":"Comfortable handle. I'd like a larger size."}]
```

Set `SYNC_MINUTES` to 1–1440 to refresh demo providers while the process runs. Reload the browser for scheduled updates. The default is manual. Each feed has a finite set of synthetic records.

### Optional AI digest

**Digest** always reports the rating mix. It treats 4–5 stars as positive, 3 as neutral and 1–2 as critical. This is a transparent rating rule. To also summarize text, start an OpenAI-compatible local model server on 127.0.0.1:8080 and set `LOCAL_MODEL=local` in `.env`. For example, with llama.cpp installed and your own compatible weights outside this project, run the following in another terminal.

```sh
llama-server -m /path/to/model.gguf --host 127.0.0.1 --port 8080 -a local -c 4096
```

After restarting the app, select **Digest → Generate summary**. The [adapter](server/digest.js) sends the first eight matching ratings and up to 360 characters per review to the loopback model. It omits author fields, though free text may still identify someone. Summaries are untrusted suggestions. Verify them against the reviews. They stay out of the exported page. Set `TEST_LOCAL_AI=1` to include the live browser test with the model alias `local`.

## Limits and next steps

The three providers simulate ingestion without network credentials. A real connector would need provider permission, pagination, rate-limit handling, edits, deletions and display rights. The UI filters the full collection in memory. Larger catalogs would benefit from server-side search and pagination. The exported showcase is a static snapshot.

## Build the hosted demo

After installing dependencies and Playwright Chromium, run these commands from the project root.

```sh
npm run build:demo
npm run test:demo
```

Serve the contents of `dist/` from a static HTTP server. The browser runs the application's domain logic against a temporary SQLite database via sql.js. Serve `.wasm` files as `application/wasm`. The browser test exercises the build under a nested URL and checks for unexpected network requests. Use fictional examples only. Files you download remain on your device after a reset.
