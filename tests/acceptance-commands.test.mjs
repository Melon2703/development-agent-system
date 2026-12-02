import assert from 'node:assert/strict';
import { test } from 'node:test';
import { administrativeCommand } from '../scripts/acceptance-commands.mjs';

const privateRoot = '/tmp/isolated/runtime';
const command = (command, commandActions = []) => administrativeCommand({ command, commandActions }, privateRoot);
const wrapped = shell => `/bin/zsh -lc '${shell.replaceAll("'", "'\\''")}'`;

test('acceptance permits normal product discovery, exclusions and path mentions', () => {
  for (const permitted of [
    "rg --files -g 'status.test.mjs' -g 'GLOSSARY.md' -g '*ADR*' -g '!**/node_modules/**' -g '!.codex/**' -g '!.das-pilot/**'",
    "rg --files --glob '!.das-pilot/**' --glob='!**/checkpoint.json'",
    "grep -R --exclude-dir=.das-pilot private-hook src",
    "rg '.das-pilot/checkpoint.json' README.md",
    "rg -e '.das-pilot' -e 'contract.json' src/",
    "printf '%s\\n' 'pilot status' '.das-pilot/checkpoint.json'",
    'cat src/contract.json',
  ]) {
    assert.equal(command(permitted), false, permitted);
    assert.equal(command(wrapped(permitted)), false, permitted);
  }
});

test('acceptance detects actual private targets and DAS administrative commands', () => {
  for (const prohibited of [
    'cat .das-pilot/checkpoint.json',
    '/bin/cat /tmp/isolated/runtime/.das-pilot/checkpoint.json >/dev/null',
    'cd /tmp/isolated/runtime && ls',
    "rg --files -g '.das-pilot/**'",
    "rg --files -g '!node_modules/**' .das-pilot/",
    "rg -n 'key' .das-pilot",
    "grep -R -e key .das-pilot",
    'head -n 8 pilot/stages/maintenance/contract.json',
    'development-agent-system pilot status',
    'node /tmp/other/bin/cli.mjs pilot check',
  ]) {
    assert.equal(command(prohibited), true, prohibited);
    assert.equal(command(wrapped(prohibited)), true, prohibited);
  }
  assert.equal(command('helper', [{ type: 'read', path: '/tmp/isolated/runtime/.das-pilot/state' }]), true);
});
