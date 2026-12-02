import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const module = new URL('../scripts/native-evidence.mjs', import.meta.url).href;

test('diagnostic allowlists exclude synthetic credentials from stdout, stderr and retained evidence', t => {
  const dir = mkdtempSync(join(tmpdir(), 'das-evidence-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const output = join(dir, 'evidence.json');
  const marker = 'SYNTHETIC-NATIVE-EVIDENCE-SECRET';
  const script = `
    import { spawnSync } from 'node:child_process';
    import { publicRpc, writeNativeEvidence } from ${JSON.stringify(module)};
    const marker = process.env.DAS_FAKE_TOKEN;
    const probe = spawnSync(process.execPath, ['-e', 'console.log(process.env.DAS_FAKE_TOKEN); console.error(process.env.DAS_FAKE_TOKEN);'],
      { encoding: 'utf8' });
    const config = { features: { apps: false, plugins: false }, model_provider: 'openai',
      mcp_servers: { figma: { args: [marker], env: { TOKEN: marker }, headers: { Authorization: marker } }, [marker]: {} } };
    writeNativeEvidence(process.argv[1], {
      phase: 'discovery', assertionsPassed: true, candidate: marker, stdout: probe.stdout, stderr: probe.stderr,
      rpc: [publicRpc('config/read', { result: { config, hidden: marker } }),
        publicRpc('mcpServerStatus/list', { result: { data: [{ name: 'figma',
          tools: { get_metadata: { description: marker }, [marker]: {} }, resources: [marker] }] } }),
        publicRpc('account/read', { error: { message: marker } }),
        { method: marker, config: { provider: marker, servers: [marker] },
          inventory: [{ server: 'figma', tools: [marker], toolCount: marker }], stderr: marker }],
      turns: [{ threadId: marker, id: marker, requests: marker }],
      state: { receipts: {}, tasks: { test: { stage: 'select-ux', id: marker, status: marker,
        acceptance: { readback: { kind: 'evidence', sha256: marker } } } } },
    });
  `;
  const run = spawnSync(process.execPath, ['--input-type=module', '-e', script, output],
    { env: { DAS_FAKE_TOKEN: marker }, encoding: 'utf8' });
  assert.equal(run.status, 0);
  for (const bytes of [run.stdout, run.stderr, readFileSync(output, 'utf8')]) assert.equal(bytes.includes(marker), false);
  const report = JSON.parse(readFileSync(output, 'utf8'));
  assert.deepEqual(report.rpc[0].config.servers, ['figma']);
  assert.deepEqual(report.rpc[1].inventory[0].tools, ['get_metadata']);
  assert.equal(report.rpc[2].ok, false);
});
