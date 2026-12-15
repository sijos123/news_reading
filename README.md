# News Reading

A news aggregator prototype with category feeds, a reading modal, bookmarks, history, three-point summaries, keyword jumps, and a dark reading theme.

## Quick start

Use Node.js 22.9 or newer. Demo mode runs without credentials or third-party packages.

```sh
node --env-file-if-exists=.env server/index.js
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). Demo stories are fictional and saved data is stored in `.data/` by default. Each browser receives its own reader cookie. The library survives restarts in the same browser as long as its cookie and server data remain.

## GNews and MongoDB

Copy `.env.example` to `.env`, then set `GNEWS_API_KEY` for live headlines and `MONGODB_URI` to use MongoDB for the library. You can enable them independently. Use `mongodb://127.0.0.1:27017` for a running local MongoDB instance or copy the connection URI from your Atlas deployment. The server checks the database connection at startup and creates the library collection on the first write.

```sh
npm install
npm start
```

The API calls GNews server-side and normalizes each article before sending it to the browser. Some plans provide only article excerpts. The reader shows the available text and links to the publisher for the complete story. The simulated summary extracts up to three sentences or fills sparse previews with source and topic metadata. No AI API key is required. See the [GNews endpoint documentation](https://docs.gnews.io/endpoints/top-headlines-endpoint).

## Verification

```sh
node --test
```

The tests exercise pagination, category filtering, provider normalization and fallback, article insights, session isolation, and library persistence.
