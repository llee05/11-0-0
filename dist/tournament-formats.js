// Historical references describe the inspiration, not a historical reenactment.
// All formats retain eleven rounds and the shared 2/1/0 match scoring and tiebreaks.
export const FORMATS = Object.freeze([
  {id: 'swiss', teams: 50, rounds: 11, pairing: 'swiss',
    source: {title: 'FIDE Olympiad 2024 regulations', url: 'https://handbook.fide.com/files/handbook/Olympiad2024.pdf'}},
  {id: 'round-robin', teams: 12, rounds: 11, pairing: 'round-robin',
    source: {title: 'OlimpBase: London 1927', url: 'https://www.olimpbase.org/1927/1927in.html'}},
]);
export const formatById = id => FORMATS.find(format => format.id === (id ?? 'swiss'));
// Circle schedule: the first seed stays fixed, the other seeds rotate.
// Team order is registration order, independent of results and manual board moves.
export function roundRobinPairs(ids, round) {
  if (ids.length % 2 || round < 0 || round >= ids.length - 1) throw new Error('Invalid round robin.');
  let order = [...ids];
  for (let r = 0; r < round; r++) order = [order[0], order.at(-1), ...order.slice(1, -1)];
  return order.slice(0, order.length / 2).map((id, i) => [id, order[order.length - 1 - i]]);
}
