/*
  Keeps the homepage card flow at its ten newest entries.
*/
(() => {
  const LIMIT = 10;
  const flow = document.querySelector('main > .container');
  if (!flow) return;

  const cards = Array.from(flow.querySelectorAll(':scope > .card'));
  if (cards.length <= LIMIT) return;

  const publishedAt = (card) => {
    const time = card.querySelector('time[datetime]');
    const value = time ? Date.parse(time.getAttribute('datetime')) : NaN;
    return Number.isNaN(value) ? -Infinity : value;
  };

  const ranked = cards
    .map((card, index) => ({ card, index, published: publishedAt(card) }))
    .sort((a, b) => b.published - a.published || a.index - b.index);

  ranked.slice(LIMIT).forEach(({ card }) => card.remove());

  console.warn(
    `[homepage] ${cards.length} cards found, only the ${LIMIT} newest are shown.`,
    'Remove the surplus from index.html so crawlers never see them.'
  );
})();
