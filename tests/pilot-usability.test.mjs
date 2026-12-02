import assert from 'node:assert/strict';
import test from 'node:test';
import { localTestPath, localTestPrefix } from '../pilot/lib/native-execution-evidence.mjs';
import { methodReadPath } from '../pilot/lib/native-methods.mjs';
import { intakeProposal, IntakeFeedback } from '../pilot/lib/semantic-continuity.mjs';

const file = '.agents/skills/grilling/SKILL.md';
test('complete-content observation can select literal equivalent reads without accepting shell syntax', () => {
  for (const command of [
    `cat ${file}`, `/bin/cat -- "./${file}"`, `cat '/product/${file}'`, `sed -n '1,220p' ${file}`,
  ]) assert.equal(methodReadPath('/product', command), file);
  for (const command of [
    `cat ${file} | head`, `cat ${file} other`, `cat "${file}$(pwd)"`, `cat ${file} > out`,
    'cat .agents/skills/*/SKILL.md', 'sed -n 3p file', 'cat .agents/../secret',
  ]) assert.equal(methodReadPath('/product', command), null, command);
  assert.notEqual(methodReadPath('/product', `cat '/other/${file}'`), file);
});

test('recognizes a bounded Node test, rejecting expansion, chaining and alternate runners', () => {
  for (const command of ['node --test sample.test.mjs', 'node --test "./sample.test.mjs"',
    localTestPrefix + "'./sample.test.mjs'"]) assert.equal(localTestPath(command), 'sample.test.mjs');
  assert.equal(localTestPath('node --test tests/status-check.cjs'), 'tests/status-check.cjs');
  for (const command of ['node --test', 'node --test ../sample.test.mjs', 'node --test *.test.mjs', 'node --test notes.txt',
    'node --test a.test.mjs b.test.mjs', 'node --test a.test.mjs; echo done', 'node --test --import x a.test.mjs',
    './node --test sample.test.mjs']) assert.equal(localTestPath(command), null, command);
});

const route = { code: 'routine_intent', outputs: ['intake-note'] };
const proposal = { sections: {
  intended_change: 'Match current approved spacing.', product_context: 'Existing density variants.',
  reusable_bindings: 'Approved scope covers this mechanical change.', open_decisions: 'None.',
  gaps: 'Check both densities.', verification_risk: 'targeted',
} };
test('routine intake derives the route consequences and still requires substantive judgments', () => {
  const result = intakeProposal(proposal, route, { materialDecision: false });
  assert.deepEqual(result.sections, { ...proposal.sections, next_disposition: 'bounded_routine',
    execution_depth: 'routine', evaluation: 'inline' });
  assert.throws(() => intakeProposal(proposal, route, {}), /stage_facts/);
  assert.throws(() => intakeProposal({}, route, { materialDecision: false }), /intended_change.*verification_risk/);
  assert.throws(() => intakeProposal({ sections: { ...proposal.sections, execution_depth: 'complex' } },
    route, { materialDecision: false }), IntakeFeedback);
});
