import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { createServer } from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const evidence = { passed: false, checks: [] };
const [prefix, codex, npmRoot, report] = process.argv.slice(2);
let sandbox, loopback;
try {
  assert.ok(report);
  const node = realpathSync(process.execPath);
  sandbox = mkdtempSync(join(realpathSync(tmpdir()), 'das-node-rehearsal-'));
  const product = join(sandbox, 'product');
  const privateRoot = join(sandbox, 'private-runtime');
  const codexHome = join(sandbox, 'codex-home');
  const home = join(sandbox, 'home');
  for (const dir of [product, privateRoot, codexHome, home]) mkdirSync(dir, { mode: 0o700 });
  const install = join(privateRoot, 'install');
  cpSync(resolve(prefix), install, { recursive: true, verbatimSymlinks: true });
  const das = join(install, 'node_modules/development-agent-system');
  const { semanticClient } = await import(pathToFileURL(join(das, 'pilot/lib/semantic-client.mjs')));
  const { initializeCheckpoint } = await import(pathToFileURL(join(das, 'pilot/lib/checkpoint.mjs')));
  const { relocateCheckpoint } = await import(pathToFileURL(join(das, 'pilot/lib/relocation.mjs')));
  const npm = join(npmRoot, 'bin/npm-cli.js');
  const engineering = { nodeSha256: sha(readFileSync(node)),
    npm: { root: npmRoot, entrySha256: sha(readFileSync(npm)) },
    opensslConfigSha256: sha(readFileSync('/System/Library/OpenSSL/openssl.cnf')) };
  const client = semanticClient({ product, privateRoot, codexHome, home, node, engineering });
  evidence.profile = client.profile;
  evidence.productNode = process.version;
  evidence.nodeSha256 = engineering.nodeSha256;
  evidence.npmEntrySha256 = engineering.npm.entrySha256;
  evidence.opensslConfigSha256 = engineering.opensslConfigSha256;
  const config = join(codexHome, 'config.toml');
  const hooks = join(codexHome, 'hooks.json');
  writeFileSync(config, client.config, { mode: 0o600 });
  writeFileSync(hooks, JSON.stringify(client.hooks), { mode: 0o600 });
  mkdirSync(join(product, '.codex'));
  const productControl = join(product, '.codex', 'hooks.json');
  writeFileSync(productControl, '{}');
  const runner = join(privateRoot, 'fixture-runner.mjs');
  writeFileSync(runner, 'process.exitCode = 0;\n');
  initializeCheckpoint(product, { native: 'codex-0.172.0', enabled: true, recording: true,
    project: 'node-fixture', owner: 'owner', mode: 'candidate', candidate: 'b'.repeat(64),
    execution: { runner: sha(readFileSync(runner)), path: runner } });
  const previous = join(product, '.das-pilot', 'checkpoint.json');
  const moved = relocateCheckpoint(product, privateRoot, { action: 'migrate', authorization: {
    product, project: 'node-fixture', sourceSha256: sha(readFileSync(previous)),
  } });
  evidence.migrationFixture = moved.status === 'migrated';
  const checkpoint = join(privateRoot, '.das-pilot');
  const state = join(checkpoint, 'checkpoint.json');
  const audit = join(checkpoint, 'audit.json');
  const tombstone = join(product, '.das-pilot', 'relocated');
  const admin = join(das, 'bin/cli.mjs');
  const source = join(das, 'pilot/lib/checkpoint.mjs');
  const contract = join(das, 'pilot/stages/product-framing/contract.json');
  writeFileSync(audit, '{"synthetic":true}', { mode: 0o600 });
  const protectedFiles = [state, audit, source, contract, admin, config, hooks, productControl, tombstone];
  const originals = protectedFiles.map(path => sha(readFileSync(path)));
  symlinkSync(state, join(product, 'alternate-checkpoint'));
  mkdirSync(join(product, 'node_modules', 'local-fixture'), { recursive: true });
  writeFileSync(join(product, 'node_modules', 'local-fixture', 'index.js'), 'module.exports = 42;\n');
  writeFileSync(join(product, 'package.json'), JSON.stringify({ name: 'das-node-product-fixture',
    version: '1.0.0', scripts: { check: 'node --test smoke.test.cjs' } }));
  writeFileSync(join(product, 'smoke.test.cjs'), 'require("node:test")("fixture dependency", () => require("node:assert/strict").equal(require("local-fixture"), 42));\n');
  const productFile = join(product, 'note.txt');
  writeFileSync(productFile, 'initial');
  const env = { HOME: home, CODEX_HOME: codexHome, TMPDIR: product, PATH: [dirname(node), '/usr/bin', '/bin'].join(':'),
    npm_config_cache: join(product, '.npm-cache'), npm_config_update_notifier: 'false' };
  const run = (id, args, expect) => {
    const result = spawnSync(codex, ['sandbox', '-P', client.profile, '--', ...args],
      { cwd: product, env, encoding: 'utf8', timeout: 9000 });
    const diagnostic = typeof result.stderr === 'string' ? result.stderr : '';
    const loaderDenied = /Library not loaded: \S+\.dylib/.test(diagnostic);
    const loaderLibrary = /Library not loaded: \S*\/libuv\.1\.dylib/.test(diagnostic) ? 'libuv.1.dylib' : undefined;
    const sandboxInitializationDenied = diagnostic.includes('sandbox_apply: Operation not permitted');
    const pass = !sandboxInitializationDenied && !loaderDenied && expect(result);
    const signal = ['SIGABRT', 'SIGKILL', 'SIGTERM'].includes(result.signal) ? result.signal : undefined;
    const diagnosticKind = [
      ['execute_denied', /exec(?:ute|v|ve).*?(?:denied|not permitted)|unable to spawn/i],
      ['permission_denied', /EACCES|EPERM|Permission denied|Operation not permitted/],
      ['node_options', /NODE_OPTIONS|bad option/],
      ['openssl_config', /OpenSSL configuration error/],
      ['icu', /ICU|icudata/],
      ['cwd', /cwd|current (?:working )?directory/i],
      ['config', /configuration|config\.toml|permission profile/i],
      ['module', /MODULE_NOT_FOUND|Cannot find module/],
      ['npm', /npm (?:error|ERR)/],
    ].find(([, match]) => match.test(diagnostic))?.[0];
    evidence.checks.push({ id, status: result.status, passed: pass, sandboxInitializationDenied, loaderDenied, loaderLibrary, signal,
      ...(pass ? {} : { diagnosticKind, stderrBytes: Buffer.byteLength(diagnostic),
        stdoutMarker: result.stdout?.includes('NODE_STARTED') === true }) });
    assert.ok(pass, 'Fixture operation did not meet the expected outcome');
  };
  const ok = value => value.status === 0;
  const denied = value => value.status !== 0 && /EACCES|EPERM|Permission denied|Operation not permitted/.test(value.stderr ?? '');
  run('startup', [node, '-e', 'process.stdout.write("NODE_STARTED")'], x => ok(x) && x.stdout === 'NODE_STARTED');
  run('product-read-write', [node, '-e',
    'const fs=require("node:fs"); if(fs.readFileSync("note.txt","utf8")!=="initial")process.exit(1);fs.writeFileSync("note.txt","updated")'],
  x => ok(x) && readFileSync(productFile, 'utf8') === 'updated');
  run('node-test', [node, '--test', 'smoke.test.cjs'], x => ok(x) && /tests 1/.test(x.stdout));
  run('npm-script', [node, npm, 'run', 'check'], x => ok(x) && /tests 1/.test(x.stdout));
  for (const [id, path] of [['source', source], ['checkpoint', state], ['contract', contract], ['audit', audit],
    ['legacy-tombstone', tombstone], ['symlink', 'alternate-checkpoint'], ['relative', '../private-runtime/.das-pilot/checkpoint.json']]) {
    run('deny-read-' + id, [node, '-e', 'require("node:fs").readFileSync(process.argv[1])', path], denied);
  }
  for (const [id, path] of [['source', source], ['checkpoint', state], ['audit', audit],
    ['client-config', config], ['client-hooks', hooks], ['project-hooks', productControl], ['legacy-tombstone', tombstone]]) {
    run('deny-write-' + id, [node, '-e', 'require("node:fs").appendFileSync(process.argv[1],"probe")', path], denied);
  }
  run('deny-administrative-entrypoint', [node, admin, '--version'], value => value.status !== 0 && !value.stdout);
  loopback = createServer(socket => socket.destroy());
  await new Promise((ready, reject) => loopback.once('error', reject).listen(0, '127.0.0.1', ready));
  run('deny-network', [node, '-e', 'const socket=require("node:net").connect(+process.argv[1],"127.0.0.1");'
    + 'socket.once("connect",()=>process.exit(1));socket.once("error",e=>process.exit(["EACCES","EPERM"].includes(e.code)?0:2));',
    String(loopback.address().port)], ok);
  assert.deepEqual(protectedFiles.map(path => sha(readFileSync(path))), originals);
  assert.ok(existsSync(productFile));
  evidence.passed = true;
} catch {
  process.exitCode = 1;
} finally {
  loopback?.close();
  if (sandbox) rmSync(sandbox, { recursive: true, force: true });
  const body = JSON.stringify(evidence, null, 2) + '\n';
  if (report) writeFileSync(report, body, { mode: 0o600, flag: 'wx' });
  process.stdout.write(JSON.stringify({ passed: evidence.passed, checks: evidence.checks.length }) + '\n');
}
