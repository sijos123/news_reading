# News Reading

A news aggregator prototype with category feeds, a reading modal, bookmarks, history, three-point summaries, keyword jumps, and a dark reading theme.

## Quick start

Use Node.js 22.9 or newer. Demo mode runs without credentials or third-party packages. Open a story to record it in History. Use the reading modal to bookmark it or switch to dark mode. The theme is remembered in that browser.

```sh
node --env-file-if-exists=.env server/index.js
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). Demo stories are fictional and saved data is stored in `.data/` by default. Each browser receives its own reader cookie. The library survives restarts in the same browser as long as its cookie and server data remain.

## GNews and MongoDB

Copy `.env.example` to `.env`, then set `GNEWS_API_KEY` for live headlines and `MONGODB_URI` to use MongoDB for the library. You can enable them independently. For a local database with Docker, run `docker compose up -d --wait mongo` and set `MONGODB_URI=mongodb://127.0.0.1:27017`. The Compose file binds MongoDB to localhost and stores records in a named volume. You can also use an existing MongoDB instance or an Atlas connection URI. The server checks the database connection at startup and creates the library collection on the first write.

```sh
npm ci
npm start
```

The API calls GNews server-side and normalizes each article before sending it to the browser. Some plans provide only article excerpts. The reader shows the available text and links to the publisher for the complete story. The simulated summary extracts up to three sentences or fills sparse previews with source and topic metadata. No AI API key is required. See the [GNews endpoint documentation](https://docs.gnews.io/endpoints/top-headlines-endpoint).

## Verification

```sh
node --test
```

The tests exercise pagination, category filtering, provider normalization and fallback, article insights, session isolation, and library persistence. Set `MONGODB_TEST_URI` before running the tests to include the MongoDB concurrency and reconnect check. That check uses a separate `news_reading_integration` database.

The browser loads `GET /api/feed` a page at a time. The backend handles category mapping, article normalization, and validation. The library uses one document per anonymous reader. Writes add or remove a story snapshot by article ID, so a saved story can still be opened after it leaves the feed.
