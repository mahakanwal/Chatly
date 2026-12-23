export function parseInvite(value) {
  return String(value || '').trim().match(/^(?:(?:https?:\/\/[^/]+\/|chatly:\/\/)join\/)?([a-zA-Z0-9]{8,20})\/?(?:[?#].*)?$/i)?.[1];
}

// Only route invites for our own origin. Leave unrelated /join/ pages in the browser.
export function chatlyInvite(url, apiUrl) {
  if (typeof url !== 'string') return;
  const base = apiUrl.replace(/\/+$/, '').toLowerCase();
  const lower = url.toLowerCase();
  if (lower.startsWith('chatly://join/') || lower.startsWith(base + '/join/')) {
    return parseInvite(url);
  }
}

// Odd entries are web links. Keep punctuation and whitespace in the original text.
const webLink = /\b(?:https?:\/\/|www\.|(?:(?:vm|vt|m)\.)?tiktok\.com(?=[/?#\s]|$))[^\s<>"'\u200b-\u200f]*/gi;

export function linkParts(text) {
  const source = String(text);
  const parts = [];
  let start = 0;
  for (const match of source.matchAll(webLink)) {
    const index = match.index;
    if (index && /[@./]/.test(source[index-1])) continue;
    let link = match[0].replace(/[.,!?;:\u060c\u061f\u06d4\u3002\u201d\u2019]+$/u, '');
    const balance = { ')':0, ']':0, '}':0 };
    for (const char of link) {
      if (char === '(') balance[')']++;
      if (char === '[') balance[']']++;
      if (char === '{') balance['}']++;
      if (char in balance) balance[char]--;
    }
    while (balance[link.slice(-1)] < 0) {
      balance[link.slice(-1)]++;
      link = link.slice(0,-1);
    }
    if (!/^[a-z0-9]/i.test(link.replace(/^https?:\/\//i, '')) || /^www$/i.test(link)) continue;
    parts.push(source.slice(start,index),link);
    start = index + link.length;
  }
  parts.push(source.slice(start));
  return parts;
}

export function webAddress(link) {
  return /^https?:\/\//i.test(link) ? link : 'https://' + link;
}

export function webInviteCode(hash) {
  return /^#invite=([GCM][a-zA-Z0-9]{7,19})$/.exec(hash || '')?.[1];
}
