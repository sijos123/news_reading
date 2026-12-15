import { api } from './api.js?v=3e86cdfe8240';

const byId = id => document.getElementById(id);
const cards = byId('cards');
const featured = byId('featured');
const status = byId('status');
const more = byId('more');
const reader = byId('reader');
const readerBody = byId('reader-body');
const readerArticle = byId('reader-article');
const historyButton = byId('reader-history');
const bookmarkButton = byId('reader-bookmark');
const themeButton = byId('reader-theme');
const tabs = [...document.querySelectorAll('[data-category]')];
const views = [...document.querySelectorAll('[data-view]')];
const titles = { feed: 'The Briefing', bookmarks: 'Bookmarks', history: 'Reading history' };
const moment = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const editionDate = byId('edition-date');
editionDate.dateTime = new Date().toISOString();
editionDate.textContent = new Intl.DateTimeFormat(undefined, { dateStyle: 'long' }).format(new Date());

let route;
let currentArticle;
let openVersion = 0;
let readerTrigger;
let library;
let libraryRequest;
let libraryQueue = Promise.resolve();
let toastTimeout;

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}

function action(text, className, handler) {
  const button = node('button', className, text);
  button.type = 'button';
  button.addEventListener('click', handler);
  return button;
}

function articleApi(article, operation, options) {
  return api('/api/articles/' + encodeURIComponent(article.id) + '/' + operation, options);
}

function summaryBullets(bullets) {
  if (!bullets.length) return node('p', '', 'There was too little article text to summarize.');
  const list = node('ul');
  for (const bullet of bullets) list.append(node('li', '', bullet));
  return list;
}

function suppliedSummary(article) {
  const panel = node('details', 'summary-paste');
  const form = node('form');
  const label = node('label', '', 'Paste the article text');
  const input = node('textarea');
  input.maxLength = 20_000;
  input.rows = 5;
  input.required = true;
  label.append(input);
  const submit = node('button', 'outline', 'Summarize pasted text');
  submit.type = 'submit';
  const result = node('div', 'summary-paste-result');
  result.setAttribute('aria-live', 'polite');
  form.append(label, submit);
  panel.append(node('summary', '', 'Summarize the full story from pasted text'), form, result);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text || submit.disabled) return;
    submit.disabled = true;
    result.replaceChildren(node('p', '', 'Reading the pasted text…'));
    try {
      const answer = await articleApi(article, 'summary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text })
      });
      result.replaceChildren(node('strong', '', 'Summary of pasted text'), summaryBullets(answer.bullets));
    } catch (error) {
      result.replaceChildren(node('p', '', error.message));
    } finally {
      submit.disabled = false;
    }
  });
  return panel;
}

function current(link, selected) {
  if (selected) link.setAttribute('aria-current', 'page');
  else link.removeAttribute('aria-current');
}

function showToast(message) {
  const toast = byId('toast');
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => { toast.hidden = true; }, 3500);
}

function showTopic(article) {
  const tag = node('span', 'tag', article.category);
  tag.dataset.topic = article.category;
  return tag;
}

function showByline(article, entry) {
  const line = node('p', 'byline', article.source);
  const value = entry?.at ?? article.publishedAt;
  if (value) {
    const time = node('time', '', moment.format(new Date(value)));
    time.dateTime = value;
    line.append(node('span', '', '·'), time);
  }
  return line;
}

function photo(article, eager) {
  if (!article.image) return null;
  const image = node('img');
  image.alt = '';
  image.loading = eager ? 'eager' : 'lazy';
  image.decoding = 'async';
  image.referrerPolicy = 'no-referrer';
  image.addEventListener('error', () => image.remove(), { once: true });
  image.src = article.image;
  return image;
}

function storyCard(article, { lead = false, entry } = {}) {
  const card = node('article', lead ? 'feature' : 'card');
  card.dataset.article = article.id;
  const picture = node('div', lead ? 'feature-image' : 'card-image');
  picture.dataset.topic = article.category;
  const image = photo(article, lead);
  if (image) picture.append(image);
  const copy = node('div', lead ? 'feature-copy' : 'card-copy');
  const heading = node(lead ? 'h2' : 'h3');
  const title = action(article.title, 'title-button', event => openReader(article, event.currentTarget));
  heading.append(title);
  card.addEventListener('click', event => {
    if (!event.target.closest('button, a, .insight-panel') && !window.getSelection()?.toString()) openReader(article, title);
  });

  const operations = node('div', 'story-actions');
  const insight = node('div', 'insight-panel');
  insight.hidden = true;
  insight.setAttribute('aria-live', 'polite');
  const panels = new Map();
  let openPanel = null;
  const controls = ['summary', 'keywords'].map(operation => {
    const label = operation === 'summary' ? 'Summarize' : 'Keywords';
    const button = action(label, 'outline', async () => {
      openPanel = openPanel === operation ? null : operation;
      controls.forEach(control => control.setAttribute('aria-expanded', String(control.dataset.operation === openPanel)));
      insight.hidden = !openPanel;
      if (!openPanel) return;
      insight.replaceChildren(node('p', '', operation === 'summary' ? 'Reading the article…' : 'Loading keywords…'));
      try {
        if (!panels.has(operation)) {
          const pending = ensureLibrary().then(() => articleApi(article, operation));
          panels.set(operation, pending);
          pending.catch(() => panels.delete(operation));
        }
        const result = await panels.get(operation);
        if (openPanel !== operation) return;
        if (operation === 'summary') {
          const summaryTitle = { publisher: 'Publisher article summary', preview: 'Preview summary', article: 'Article summary' };
          const labelNode = node('strong', '', summaryTitle[result.basedOn] ?? summaryTitle.article);
          insight.replaceChildren(labelNode, summaryBullets(result.bullets));
          if (result.basedOn === 'preview') {
            insight.append(node('p', 'summary-note', 'Only the publisher preview was available.'));
            if (article.url) {
              const source = node('a', 'summary-link', 'Read the full story at ' + article.source + ' ↗');
              source.href = article.url;
              source.target = '_blank';
              source.rel = 'noopener noreferrer';
              insight.append(source);
            }
            insight.append(suppliedSummary(article));
          }
        } else {
          const labelNode = node('strong', '', 'Jump to a keyword');
          const terms = node('div', 'terms');
          for (const term of result.keywords) {
            terms.append(action(term.label, '', event => openReader(article, event.currentTarget, term.section)));
          }
          insight.replaceChildren(labelNode, terms.childElementCount ? terms : node('p', '', 'No keywords are available.'));
        }
      } catch (error) {
        if (openPanel === operation) insight.replaceChildren(node('p', '', error.message));
      }
    });
    button.setAttribute('aria-expanded', 'false');
    button.dataset.operation = operation;
    return button;
  });
  if (lead) operations.append(action('Read story →', 'primary', event => openReader(article, event.currentTarget)));
  operations.append(...controls);
  copy.append(showTopic(article), heading);
  if (article.description) copy.append(node('p', 'description', article.description));
  copy.append(showByline(article, entry), operations);
  if (lead) card.append(copy, picture, insight);
  else {
    copy.append(insight);
    card.append(picture, copy);
  }
  return card;
}

const observer = new IntersectionObserver(entries => {
  if (entries.some(entry => entry.isIntersecting) && route?.view === 'feed' && !route.failed) {
    void loadPage(route);
  }
}, { rootMargin: '160px' });

async function loadPage(state) {
  if (state !== route || state.busy || state.page === null) return;
  state.busy = true;
  state.failed = false;
  observer.disconnect();
  more.hidden = true;
  status.textContent = 'Loading stories…';
  const page = state.page;
  const params = new URLSearchParams({ category: state.category, page: String(page) });
  if (state.mode) params.set('mode', state.mode);
  try {
    const data = await api('/api/feed?' + params, { signal: state.controller.signal });
    if (state !== route) return;
    state.mode = data.mode;
    state.page = data.nextPage;
    const badge = byId('edition');
    badge.querySelector('span').textContent = data.mode === 'demo' ? 'Demo edition' : 'Live headlines';
    badge.hidden = false;
    const warning = byId('feed-message');
    if (data.warning) {
      warning.textContent = data.warning;
      warning.hidden = false;
    }
    for (const article of data.items) {
      if (state.seen.has(article.id)) continue;
      const lead = state.category === 'All' && state.seen.size === 0;
      state.seen.add(article.id);
      const card = storyCard(article, { lead });
      if (lead) {
        featured.append(card);
        featured.hidden = false;
      } else cards.append(card);
    }
    byId('section-heading').hidden = cards.childElementCount === 0;
    more.textContent = 'Load more stories';
    status.textContent = state.page !== null ? '' : state.seen.size ? 'You’re all caught up.' : 'No stories are available.';
  } catch (error) {
    if (state !== route) return;
    state.failed = true;
    status.textContent = error.message;
    more.textContent = 'Retry';
  } finally {
    state.busy = false;
    if (state === route && state.page !== null) {
      more.hidden = false;
      if (!state.failed) observer.observe(more);
    }
  }
}

function ensureLibrary() {
  if (library) return Promise.resolve(library);
  if (!libraryRequest) {
    libraryRequest = api('/api/library')
      .then(data => { library = data; return data; })
      .finally(() => { libraryRequest = null; });
  }
  return libraryRequest;
}

async function renderLibrary(state) {
  more.hidden = true;
  try {
    await ensureLibrary();
    if (state !== route) return;
    const entries = library[state.view];
    const activeCard = document.activeElement?.closest('article[data-article]')?.dataset.article;
    cards.replaceChildren(...entries.map(entry => storyCard(entry.article, { entry })));
    if (activeCard) {
      (cards.querySelector('[data-article="' + activeCard + '"] .title-button') ??
        views.find(link => link.dataset.view === state.view)).focus({ preventScroll: true });
    }
    status.textContent = entries.length ? '' : state.view === 'bookmarks' ? 'Bookmark a story in reading mode to find it here.' : 'Open a story to start your reading history.';
  } catch (error) {
    if (state !== route) return;
    status.textContent = error.message;
    more.textContent = 'Retry';
    more.hidden = false;
  }
}

function navigate() {
  const [requested, slug] = location.hash.slice(1).split('/');
  if (requested === 'main') return;
  const view = Object.hasOwn(titles, requested) ? requested : 'feed';
  const selected = tabs.find(tab => tab.dataset.category.toLowerCase() === slug) ?? tabs[0];
  if (route?.view === view && route.category === selected.dataset.category) return;
  route?.controller.abort();
  const state = { view, category: selected.dataset.category, controller: new AbortController(), page: 1, seen: new Set() };
  route = state;
  for (const link of views) current(link, link.dataset.view === view);
  for (const tab of tabs) current(tab, tab === selected);
  byId('topics-wrap').hidden = view !== 'feed';
  byId('feed-message').hidden = true;
  byId('heading-label').textContent = view === 'feed' ? 'THE DAILY EDIT' : 'YOUR LIBRARY';
  byId('page-title').textContent = titles[view];
  editionDate.hidden = view !== 'feed';
  byId('section-heading').hidden = true;
  byId('section-title').textContent = state.category === 'All' ? 'Latest stories' : state.category + ' stories';
  observer.disconnect();
  featured.replaceChildren();
  featured.hidden = true;
  cards.replaceChildren();
  status.textContent = view === 'feed' ? 'Loading stories…' : 'Loading your library…';
  more.hidden = true;
  window.scrollTo(0, 0);
  if (view === 'feed') void loadPage(state);
  else void renderLibrary(state);
}

function setTheme(dark) {
  reader.dataset.theme = dark ? 'dark' : 'light';
  themeButton.setAttribute('aria-pressed', String(dark));
  byId('theme-label').textContent = dark ? 'Light mode' : 'Dark mode';
}

function syncReaderActions(article) {
  const has = field => library?.[field].some(entry => entry.article.id === article.id) ?? false;
  const saved = has('bookmarks');
  bookmarkButton.setAttribute('aria-pressed', String(saved));
  byId('bookmark-label').textContent = saved ? 'Bookmarked' : 'Bookmark';
  historyButton.title = has('history') ? 'Update this story in your reading history' : '';
}

function focusPassage(section) {
  const target = readerArticle.querySelector('[data-section="' + section + '"]');
  if (!target) return;
  readerArticle.querySelector('.is-highlighted')?.classList.remove('is-highlighted');
  target.classList.add('is-highlighted');
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: 'start' });
}

function questionPanel(article) {
  const panel = node('details', 'article-question');
  const form = node('form');
  const label = node('label', '', 'Question about this story');
  label.htmlFor = 'article-question-input';
  const input = node('input');
  input.id = label.htmlFor;
  input.type = 'text';
  input.maxLength = 240;
  input.required = true;
  input.autocomplete = 'off';
  const submit = node('button', 'reader-button primary', 'Ask');
  submit.type = 'submit';
  const controls = node('div', 'question-controls');
  const result = node('div', 'question-result');
  result.setAttribute('aria-live', 'polite');
  controls.append(input, submit);
  form.append(label, controls);
  panel.append(node('summary', '', 'Ask this article'), form, result);

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const question = input.value.trim();
    if (!question || submit.disabled) return;
    submit.disabled = true;
    result.replaceChildren(node('p', '', 'Looking for a passage…'));
    try {
      const { result: answer } = await articleApi(article, 'question', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question })
      });
      if (!answer) {
        result.replaceChildren(node('p', '', 'I couldn’t find an answer in the available article text. Try a more specific question.'));
        return;
      }
      const jump = action('Go to supporting passage', 'reader-button', () => focusPassage(answer.section));
      result.replaceChildren(node('blockquote', '', answer.answer), jump);
    } catch (error) {
      result.replaceChildren(node('p', '', error.message));
    } finally {
      submit.disabled = false;
    }
  });
  return panel;
}

function openReader(article, trigger, section) {
  currentArticle = article;
  readerTrigger = trigger;
  const version = ++openVersion;
  const title = node('h2', '', article.title);
  title.id = 'reader-title';
  const feedback = node('p', 'reader-feedback');
  feedback.id = 'reader-feedback';
  feedback.setAttribute('role', 'status');
  readerArticle.replaceChildren(showTopic(article), title, showByline(article));
  const image = photo(article, true);
  if (image) readerArticle.append(image);
  if (article.bodyStatus === 'preview') {
    readerArticle.append(node('p', 'preview-note', 'Article preview. Follow the publisher link for the full story.'));
  }
  readerArticle.append(questionPanel(article));
  article.sections.forEach((item, index) => {
    const block = node('section', 'reader-section');
    block.dataset.section = String(index);
    block.tabIndex = -1;
    if (article.demo) block.append(node('h3', '', item.heading));
    else block.setAttribute('aria-label', item.heading);
    block.append(node('p', '', item.text));
    readerArticle.append(block);
  });
  if (article.url) {
    const link = node('a', 'source-link', 'Read at ' + article.source + ' ↗');
    link.href = article.url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    readerArticle.append(link);
  }
  readerArticle.append(feedback);
  syncReaderActions(article);
  if (!reader.open) reader.showModal();
  readerBody.scrollTop = 0;
  if (section !== undefined) {
    focusPassage(section);
    image?.addEventListener('load', () => {
      if (version === openVersion && reader.open && readerBody.scrollTop === 0) focusPassage(section);
    }, { once: true });
  }
  void updateLibrary(article, 'history', false, version);
}

function updateLibrary(article, operation, manual, version = openVersion) {
  const button = operation === 'history' ? historyButton : bookmarkButton;
  button.disabled = true;
  const job = libraryQueue.catch(() => {}).then(async () => {
    await ensureLibrary();
    const remove = operation === 'bookmark' && library.bookmarks.some(entry => entry.article.id === article.id);
    await articleApi(article, operation, { method: remove ? 'DELETE' : 'PUT' });
    library = await api('/api/library');
    const message = operation === 'history' ? 'Added to your reading history.' : remove ? 'Bookmark removed.' : 'Bookmark saved.';
    if (version === openVersion && reader.open) {
      syncReaderActions(article);
      if (manual) byId('reader-feedback').textContent = message;
    } else if (manual) showToast(message);
    if (!reader.open && route.view !== 'feed') void renderLibrary(route);
  });
  libraryQueue = job;
  return job.catch(error => {
    if (version === openVersion && reader.open) byId('reader-feedback').textContent = error.message;
    else if (manual) showToast(error.message);
  }).finally(() => { button.disabled = false; });
}

themeButton.addEventListener('click', () => {
  const dark = reader.dataset.theme !== 'dark';
  setTheme(dark);
  try { localStorage.setItem('reader-theme', dark ? 'dark' : 'light'); } catch { /* Theme still works for this visit. */ }
});
try { setTheme(localStorage.getItem('reader-theme') === 'dark'); } catch { setTheme(false); }
historyButton.addEventListener('click', () => { if (currentArticle) void updateLibrary(currentArticle, 'history', true); });
bookmarkButton.addEventListener('click', () => { if (currentArticle) void updateLibrary(currentArticle, 'bookmark', true); });
byId('reader-close').addEventListener('click', () => reader.close());
reader.addEventListener('click', event => {
  if (event.target !== reader) return;
  const box = reader.getBoundingClientRect();
  if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) reader.close();
});
reader.addEventListener('close', () => {
  currentArticle = null;
  readerTrigger?.focus({ preventScroll: true });
  if (route.view !== 'feed') void renderLibrary(route);
});
more.addEventListener('click', () => {
  if (route.view === 'feed') void loadPage(route);
  else void renderLibrary(route);
});
window.addEventListener('hashchange', navigate);
void ensureLibrary().catch(() => {});
navigate();
