export function parseInvite(value) {
  return String(value || '').trim().match(/^(?:(?:https?:\/\/[^/]+\/|chatly:\/\/)join\/)?([a-zA-Z0-9]{8,20})\/?(?:[?#].*)?$/i)?.[1];
}

export function linkParts(text) {
  return String(text).split(/((?:https?:\/\/|www\.)[^\s<>"']*[a-z0-9/#=_~%-])/gi);
}
