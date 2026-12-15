const stopWords = new Set('about after again almost also always among another article because been before being between could detail does during every first from further have here into itself just later like more most much news only other over really should since some still story than that their them then there these they thing this those through today under very want were what when where which while will with would your'.split(' '));
const questionWords = new Set([...stopWords, 'and', 'are', 'ask', 'can', 'did', 'explain', 'for', 'give', 'has', 'how', 'its', 'know', 'mean', 'mention', 'please', 'say', 'tell', 'the', 'was', 'why']);
const sentenceSegmenter = new Intl.Segmenter('en', { granularity: 'sentence' });

function words(text) {
  const tokens = text.toLowerCase().match(/\p{L}[\p{L}\p{N}]{2,}|\p{N}+/gu) ?? [];
  return new Set(tokens.filter(token => !questionWords.has(token)).map(token =>
    token.length > 4 && /[^sui]s$/u.test(token) ? token.slice(0, -1) : token
  ));
}

function similarity(left, right) {
  let shared = 0;
  for (const term of left) if (right.has(term)) shared += 1;
  return shared / Math.min(left.size, right.size);
}

export function summarize(article) {
  const title = words(article.title);
  const candidates = [];
  const frequency = new Map();
  for (const [section, { text }] of article.sections.entries()) {
    if (text.trim() === article.title.trim()) continue;
    for (const [position, { segment }] of [...sentenceSegmenter.segment(text)].entries()) {
      const sentence = segment.trim().replace(/\s+/gu, ' ');
      if (sentence.length < 35 || sentence.length > 280 || !/[.!?]["’”')\]]*$/u.test(sentence) ||
          /(?:\.{3}|…)["’”')\]]*$/u.test(sentence) ||
          /^(?:https?:|click here|read more|sign up|subscribe|copyright|advertisement)/iu.test(sentence)) continue;
      const terms = words(sentence);
      if (terms.size < 5) continue;
      for (const term of terms) frequency.set(term, (frequency.get(term) ?? 0) + 1);
      candidates.push({ sentence, terms, section, position });
    }
  }
  for (const candidate of candidates) {
    const terms = [...candidate.terms];
    const topic = terms.filter(term => title.has(term)).length;
    const relevance = terms.reduce((score, term) => score + Math.log2(frequency.get(term)), 0) / terms.length;
    candidate.weight = Math.min(topic, 4) * 0.55 + relevance +
      (candidate.position === 0 ? 0.75 : 0) + (candidate.section === 0 ? 0.35 : 0);
  }

  const selected = [];
  while (selected.length < 3) {
    let best;
    let bestScore = -Infinity;
    for (const candidate of candidates) {
      const overlap = selected.map(item => similarity(item.terms, candidate.terms));
      if (overlap.some(value => value >= 0.68)) continue;
      const sameSection = selected.some(item => item.section === candidate.section);
      const score = candidate.weight - Math.max(0, ...overlap) * 3.2 - (sameSection ? 1.6 : 0);
      if (score <= bestScore) continue;
      best = candidate;
      bestScore = score;
    }
    if (!best) break;
    selected.push(best);
  }
  return selected.sort((a, b) => a.section - b.section || a.position - b.position).map(item => item.sentence);
}

export function keywords(article) {
  if (article.demo) return article.sections.map(({ heading }, section) => ({ label: heading, section }));
  const found = new Map();
  article.sections.forEach(({ text }, section) => {
    const words = text.toLowerCase().match(/\p{L}[\p{L}-]{3,}/gu) ?? [];
    for (const word of words) {
      if (stopWords.has(word)) continue;
      const entry = found.get(word) ?? { label: word, section, count: 0 };
      entry.count += 1;
      found.set(word, entry);
    }
  });
  return [...found.values()].sort((a, b) => b.count - a.count).slice(0, 6).map(({ label, section }) => ({ label, section }));
}

export function answerQuestion(article, question) {
  const query = words(question);
  if (!query.size) return null;
  const minMatches = query.size > 2 ? 2 : 1;
  let best = null;
  for (const [section, { heading, text }] of article.sections.entries()) {
    const titleTerms = words(heading);
    for (const { segment } of sentenceSegmenter.segment(text)) {
      const sentence = segment.trim();
      if (sentence.length < 18) continue;
      const terms = words(sentence);
      const matched = [...query].filter(term => terms.has(term) || titleTerms.has(term));
      if (matched.length < minMatches) continue;
      const score = matched.length * 3 + matched.filter(term => terms.has(term)).length;
      if (best && score <= best.score) continue;
      const excerpt = sentence.length > 360 ? sentence.slice(0, 357).replace(/\s+\S*$/u, '') + '…' : sentence;
      best = { score, answer: excerpt, section };
    }
  }
  return best ? { answer: best.answer, section: best.section } : null;
}
