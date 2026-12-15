import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const emptyLibrary = () => ({ bookmarks: [], history: [] });
const bucket = { bookmark: 'bookmarks', history: 'history' };
const limit = 100;

export async function openLibrary({ uri = process.env.MONGODB_URI, name = process.env.MONGODB_DB || 'news_reading', directory = process.env.DATA_DIR || '.data' } = {}) {
  if (uri) {
    const { MongoClient } = await import('mongodb');
    const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
    try {
      await client.connect();
      const database = client.db(name);
      await database.command({ ping: 1 });
      const collection = database.collection('reading_libraries');
      return {
        mode: 'mongo',
        close: () => client.close(),
        async get(reader) {
          const record = await collection.findOne({ _id: reader }, { projection: { _id: 0, bookmarks: 1, history: 1 } });
          return { ...emptyLibrary(), ...record };
        },
        async update(reader, kind, article, enabled) {
          const field = bucket[kind];
          const without = { $filter: { input: { $ifNull: ['$' + field, []] }, as: 'item', cond: { $ne: ['$$item.article.id', article.id] } } };
          const append = { $slice: [{ $concatArrays: [{ $literal: [{ article, at: new Date().toISOString() }] }, without] }, limit] };
          const filter = { _id: reader };
          const changes = [{ $set: { [field]: enabled ? append : without } }];
          try {
            await collection.updateOne(filter, changes, { upsert: true });
          } catch (error) {
            if (error.code !== 11000) throw error;
            await collection.updateOne(filter, changes);
          }
        }
      };
    } catch (error) {
      await client.close();
      throw error;
    }
  }

  await mkdir(directory, { recursive: true });
  const queues = new Map();
  const filename = reader => join(directory, createHash('sha256').update(reader).digest('hex') + '.json');
  async function read(reader) {
    try {
      return { ...emptyLibrary(), ...JSON.parse(await readFile(filename(reader), 'utf8')) };
    } catch (error) {
      if (error.code === 'ENOENT') return emptyLibrary();
      throw error;
    }
  }
  return {
    mode: 'file',
    close: async () => {},
    get: read,
    async update(reader, kind, article, enabled) {
      const field = bucket[kind];
      const job = (queues.get(reader) ?? Promise.resolve()).catch(() => {}).then(async () => {
        const record = await read(reader);
        const previous = record[field].filter(entry => entry.article.id !== article.id);
        record[field] = enabled ? [{ article, at: new Date().toISOString() }, ...previous].slice(0, limit) : previous;
        const path = filename(reader);
        const temporary = path + '.' + randomUUID() + '.tmp';
        await writeFile(temporary, JSON.stringify(record), { mode: 0o600 });
        await rename(temporary, path);
      });
      queues.set(reader, job);
      try {
        await job;
      } finally {
        if (queues.get(reader) === job) queues.delete(reader);
      }
    }
  };
}
