const stopWords = new Set('about after again almost also always among another article because been before being between could detail does during every first from further have here into itself just later like more most much news only other over really should since some still story than that their them then there these they thing this those through today under very want were what when where which while will with would your'.split(' '));
const questionWords = new Set([...stopWords, 'and', 'are', 'ask', 'can', 'did', 'explain', 'for', 'give', 'has', 'how', 'its', 'know', 'mean', 'mention', 'please', 'say', 'tell', 'the', 'was', 'why']);
const sentenceSegmenter = new Intl.Segmenter('en', { granularity: 'sentence' });

function words(text) {
  const tokens = text.toLowerCase().match(/\p{L}[\p{L}\p{N}]{2,}|\p{N}+/gu) ?? [];
  return new Set(tokens.filter(token => !questionWords.has(token)).map(token =>
    token.length > 4 && /[^sui]s$/u.test(token) ? token.slice(0, -1) : token
  ));
}

export async function summarize(article) {
  const sections = article.sections.map(({ text }) =>
    [...sentenceSegmenter.segment(text)].map(part => part.segment.trim())
      .filter(item => item.length > 18 && !/^https?:/u.test(item))
  );
  const sentences = [...sections.map(section => section[0]).filter(Boolean), ...sections.flatMap(section => section.slice(1))];
  const unique = [...new Set(sentences)];
  if (unique.length === 0) unique.push(article.title);
  const metadata = [
    'Reported by ' + article.source + '.',
    'Topic: ' + article.category + '.'
  ];
  return [...unique, ...metadata].slice(0, 3).map(item => item.length > 240 ? item.slice(0, 237).trimEnd() + '…' : item);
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
