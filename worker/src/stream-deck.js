// The Stream Deck buttons shown on the Setup page (and in stream-deck-links.txt).
export const STREAM_DECK_LINKS = [
  ["Spin 2 Choose 1", "spin-2-choose-1"],
  ["Stash or Pass", "stash-or-pass"],
  ["Fire (big hit)", "fire"],
  ["Auto-mark on/off", "automark-toggle"],
  ["Undo last sale", "undo-last"],
];

export function linkUrl(origin, action, key) {
  return `${origin.replace(/\/$/, "")}/go/${action}?key=${encodeURIComponent(key)}`;
}
