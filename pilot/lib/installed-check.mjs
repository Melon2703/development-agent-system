import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

// The workflow validates artifact content and routes separately. This runner only
// confirms that the exact outputs accepted by those checks are readable.
test('scoped DAS output bytes are available', () => {
  assert.ok(!process.env.DAS_PILOT_RELEASE_CANDIDATE && !process.env.DAS_PILOT_RUNNABLE_FILES,
    'Runnable and release checks require an independently reviewed scoped verifier.');
  const files = JSON.parse(process.env.DAS_PILOT_OUTPUTS);
  assert.ok(Array.isArray(files) && files.length > 0);
  for (const file of files) assert.ok(readFileSync(file).length > 0);
});
