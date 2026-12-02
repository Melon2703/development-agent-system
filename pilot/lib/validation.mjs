import { createHash } from 'node:crypto';

export function requireThat(condition, message) {
  if (!condition) throw new Error(message);
}

export function shape(value, required, optional = [], label = 'Pilot input') {
  requireThat(value && Object.getPrototypeOf(value) === Object.prototype, `${label}: expected object`);
  for (const key of required) requireThat(Object.hasOwn(value, key), `${label}: missing ${key}`);
  for (const key of Object.keys(value)) {
    requireThat(required.includes(key) || optional.includes(key), `${label}: unexpected ${key}`);
  }
}

export function id(value, label = 'ID') {
  requireThat(typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,99}$/.test(value)
    && !Object.hasOwn(Object.prototype, value), `Invalid ${label}`);
}

export function note(value, label = 'text') {
  requireThat(typeof value === 'string' && value.trim().length > 0 && value.length <= 4096, `Invalid ${label}`);
}

export function hash(value) {
  return createHash('sha256').update(value).digest('hex');
}

export const maxWorkflowText = 24 * 1024;

export function digest(value, budget = Infinity) {
  function canonical(item, depth = 0) {
    budget -= 1;
    requireThat(budget >= 0 && depth <= 24, 'Pilot JSON input exceeds structural limits');
    if (Array.isArray(item)) return `[${item.map(entry => canonical(entry, depth + 1)).join(',')}]`;
    if (item && typeof item === 'object') {
      const keys = Object.keys(item).sort();
      requireThat(Object.getPrototypeOf(item) === Object.prototype
        && keys.length <= 4096 && keys.every(key => key.length <= 260), 'Pilot JSON input has invalid fields');
      return `{${keys.map(key => `${JSON.stringify(key)}:${canonical(item[key], depth + 1)}`).join(',')}}`;
    }
    requireThat(item === null || typeof item === 'boolean' || Number.isSafeInteger(item)
      || (typeof item === 'string' && item.length <= maxWorkflowText), 'Pilot input: expected bounded JSON values');
    return JSON.stringify(item);
  }

  return hash(canonical(value));
}

export function sha(value) {
  requireThat(typeof value === 'string' && /^[0-9a-f]{64}$/.test(value), 'Invalid SHA-256 digest');
}

export function pathRef(value) {
  requireThat(typeof value === 'string' && value.length <= 260
    && value.normalize('NFC') === value
    && value.split('/').every(part => /^[a-zA-Z0-9_][a-zA-Z0-9_. -]{0,99}$/.test(part) && !/[ .]$/.test(part)),
  'Unsafe pilot artifact path');
}

export function ref(value, kind) {
  shape(value, ['kind', 'path', 'revision', 'sha256'], value?.kind === 'selected-ux' ? ['basis'] : []);
  id(value.kind, 'artifact kind');
  requireThat(!kind || value.kind === kind, `Expected artifact ${kind}`);
  if (value.kind !== 'evidence' || typeof value.path !== 'string'
    || !/^\.das-pilot\/check-[a-f0-9]{64}\.tap$/.test(value.path)) pathRef(value.path);
  id(value.revision, 'artifact revision');
  sha(value.sha256);
  if (value.kind === 'selected-ux') sha(value.basis);
  return value;
}

// Recognize only literal arguments. Shell operators, substitutions, globbing and
// environment assignments are outside this evidence path.
export function literalCommand(command) {
  if (typeof command !== 'string' || command.length > 4096 || /[\r\n\0]/.test(command)) return null;
  const tokens = [];
  const word = /(?:[a-zA-Z0-9_./:=,+-]+|'[^']*'|"[^"\\$`!]*"|\\')+/y;
  let cursor = 0;
  while (cursor < command.length) {
    if (/[ \t]/.test(command[cursor])) {
      cursor++;
      continue;
    }
    word.lastIndex = cursor;
    const match = word.exec(command);
    if (!match || word.lastIndex < command.length && !/[ \t]/.test(command[word.lastIndex])) return null;
    tokens.push(match[0].replace(/'([^']*)'|"([^"]*)"|\\'/g, (_, single, double) => single ?? double ?? "'"));
    cursor = word.lastIndex;
  }
  return tokens;
}
