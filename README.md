# News Reading

A news aggregator prototype with category feeds, a reading modal, bookmarks, history, three-point summaries, keyword jumps, article Q&A, and a dark reading theme.

The [public demo](https://sijos123.github.io/news_reading/) runs on GitHub Pages with expanded sample articles. History and bookmarks are saved in that browser. Use the local Node app for provider data and MongoDB storage.

## Quick start

Use Node.js 22.9 or newer. Demo mode runs without credentials or third-party packages. Open a story to record it in History. Use the reading modal to bookmark it or switch to dark mode. The theme is remembered in that browser.

```sh
node --env-file-if-exists=.env server/index.js
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). Demo stories are fictional and saved data is stored in `.data/` by default. Each browser receives its own reader cookie. The library survives restarts in the same browser as long as its cookie and server data remain.

## News providers and MongoDB

Copy `.env.example` to `.env`, then set `NEWSAPI_API_KEY` for NewsAPI.org or `GNEWS_API_KEY` for GNews. If both are set, the app uses GNews. Keep keys in the local environment. The server sends them in an authentication header. To use MongoDB, also set `MONGODB_URI`. For a local database with Docker, run `docker compose up -d --wait mongo` and set `MONGODB_URI=mongodb://127.0.0.1:27017`. The Compose file binds MongoDB to localhost and stores records in a named volume. You can also use an existing MongoDB instance or an Atlas connection URI. The server checks the database connection at startup and creates the library collection on the first write.

```sh
npm ci
npm start
```

The reader keeps the available article paragraphs and links previews to the complete story at the publisher. When asked to summarize a preview, the local server tries to read the public publisher page, subject to its access and indexing rules. It reads the page without signing in and uses the article paragraphs when available. If the publisher page is unavailable, the card labels the output as a preview summary and lets you paste article text you can access. The local server summarizes pasted text without saving it or sending it elsewhere. Summaries use up to three distinct, complete sentences and can show fewer points when the source is short. NewsAPI.org returns short excerpts, and its Developer plan is limited to development and testing. GNews provides longer bodies on eligible plans. See the [NewsAPI.org plan details](https://newsapi.org/pricing) and [GNews endpoint documentation](https://docs.gnews.io/endpoints/top-headlines-endpoint).

Open **Ask this article** in the reading modal to ask a question about the story. The app searches the loaded text, quotes a relevant sentence and links to its passage. Questions with no matching passage get a clear response. Summaries and article Q&A run without an AI API key.

## Verification

```sh
node --test
```

The tests exercise pagination, category filtering, provider normalization and fallback, article insights, session isolation, and library persistence. Set `MONGODB_TEST_URI` before running the tests to include the MongoDB concurrency and reconnect check. That check uses a separate `news_reading_integration` database.

The browser loads `GET /api/feed` a page at a time. The backend handles category mapping, article normalization, and validation. The library uses one document per anonymous reader. Writes add or remove a story snapshot by article ID, so a saved story can still be opened after it leaves the feed.

Run `npm run build:pages` to rebuild the credential-free demo in `.data/pages-dist/`. The deployment branch contains only those generated browser files.
