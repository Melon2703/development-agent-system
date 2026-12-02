import { digest, note, ref, requireThat, shape } from './validation.mjs';

export function figmaReview(review) {
  shape(review, ['links', 'binding', 'snapshot', 'capturedAt', 'brief', 'gaps'], [], 'Figma review');
  requireThat(Array.isArray(review.links) && review.links.length > 0 && review.links.length <= 12
    && new Set(review.links).size === review.links.length, 'Figma review needs exact distinct file/node links');
  for (const link of review.links) {
    note(link, 'Figma node link');
    const url = new URL(link);
    requireThat(url.origin === 'https://www.figma.com' && !url.username && !url.password
      && /^\/(design|file|proto)\/[A-Za-z0-9]+(?:\/[^/]+)?$/.test(url.pathname)
      && url.searchParams.getAll('node-id').length === 1
      && /^\d+[-:]\d+$/.test(url.searchParams.get('node-id')), 'Expected exact HTTPS Figma file/node link');
  }
  shape(review.binding, ['type', 'revision', 'scope', 'capture'], [], 'Figma revision binding');
  requireThat(['native_revision', 'scoped_fingerprint'].includes(review.binding.type), 'Unbound Figma revision');
  for (const key of ['revision', 'scope', 'capture']) note(review.binding[key], `Figma ${key}`);
  if (review.binding.type === 'scoped_fingerprint') {
    requireThat(review.binding.revision === review.snapshot?.sha256, 'Scoped fingerprint must identify the captured snapshot');
  }
  ref(review.snapshot, 'evidence');
  requireThat(typeof review.capturedAt === 'string' && Number.isFinite(Date.parse(review.capturedAt))
    && new Date(review.capturedAt).toISOString() === review.capturedAt, 'Figma evidence needs the exact UTC capture time');
  note(review.brief, 'Figma review brief');
  requireThat(Array.isArray(review.gaps) && review.gaps.length <= 8
    && (review.binding.type !== 'scoped_fingerprint' || review.gaps.length > 0),
  'Record known gaps, including scope limits of a fallback fingerprint');
  for (const gap of review.gaps) note(gap, 'Figma review gap');
  return review;
}

export function sameReview(left, right) {
  const identity = ({ links, binding, snapshot }) => ({ links, type: binding.type, revision: binding.revision,
    scope: binding.scope, sha256: snapshot.sha256 });
  return digest(identity(left)) === digest(identity(right));
}
