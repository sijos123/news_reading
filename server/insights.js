const stopWords = new Set('about after again almost also always among another article because been before being between could detail does during every first from further have here into itself just later like more most much news only other over really should since some still story than that their them then there these they thing this those through today under very want were what when where which while will with would your'.split(' '));

export async function summarize(article) {
  const sentences = article.sections.flatMap(({ text }) =>
    (text.match(/[^.!?]+(?:[.!?]+(?=\s|$)|$)/gu) ?? [text]).map(item => item.trim())
  ).filter(item => item.length > 18 && !/^https?:/u.test(item));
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
