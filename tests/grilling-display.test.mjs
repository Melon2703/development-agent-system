import assert from 'node:assert/strict';
import { test } from 'node:test';
import { displayedGrillingRound, GrillingFormatError, grillingQuestionIds } from '../pilot/lib/records.mjs';

test('Grilling retains natural display formatting and preserves the original bytes', () => {
  const round = [
    '❓ **Q1** - **Who is it for?** Should we start with solo users?',
    '',
    '➡️ Start with solo users.',
    '',
    '### _Question 2_ — Where do tasks live?',
    '**Recommendation:** Keep them in this browser.',
    '',
    '3) **What should creation require?**  _My recommendation_ — A title only.',
  ].join('\r\n');
  assert.equal(displayedGrillingRound('First, the decisions we can make now.\r\n\r\n' + round), round);
  assert.deepEqual(grillingQuestionIds(round), ['Q1', 'Q2', 'Q3']);
  assert.deepEqual(grillingQuestionIds('1. Where should tasks live?\n### Recommendation\nIn this browser.'), ['Q1']);
  assert.deepEqual(grillingQuestionIds('## Q1\nShould we use local storage?\n- **Recommended answer:** Yes.'), ['Q1']);
});

test('Grilling still rejects ambiguous numbering and rounds missing substantive content', () => {
  for (const invalid of [
    'Q2 — Where should we start?\nRecommendation: Here.',
    'Q1 Start here?\nRecommendation: Yes.\nQ1 Again?\nRecommendation: No.',
    'Q1 Start here?\nRecommendation: Yes.\n3. Again?\nRecommendation: No.',
    'Q1 Start here?\nQ2 Continue?\nRecommendation: Yes.',
    'Q1\nRecommendation: Here.',
    'Q1 Start here?\nRecommendation: **',
    'Q1 Start here?\nRecommendation:',
    'Q1 Start here?\nRecommendation: Yes.\nRecommendation: No.',
  ]) assert.throws(() => grillingQuestionIds(invalid), GrillingFormatError, invalid);
});
