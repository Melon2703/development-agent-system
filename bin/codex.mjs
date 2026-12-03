import { spawn, spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { parse, stringify } from 'smol-toml';
import { assert, hash, info, json, TRANSACTION } from '../lib/core.mjs';
import { managedProductReads, privatePaths, protectPaths, scopedApproval, scopedApprovalFlag } from '../lib/approval-policy.mjs';
import { engineeringEnvironment } from '../lib/engineering-environment.mjs';
import { inspectWorkflow } from '../lib/workflow.mjs';
import { digest } from '../pilot/lib/validation.mjs';
import { semanticClient } from '../pilot/lib/semantic-client.mjs';
import { openNativeCheckpoint, verifiedFile } from '../pilot/lib/checkpoint.mjs';

const [runtime, ...args] = process.argv.slice(2);

function argumentsFor(argv) {
  const options = {};
  for (let index = 0; index < argv.length; index++) {
    const option = argv[index];
    assert(['--resume', '--login', '--doctor', '--figma', '--figma-login', '--lookup', '--browser', '--model', '--effort'].includes(option)
      && !Object.hasOwn(options, option), 'Use ./das-codex [--resume | --login | --doctor] [--model NAME] [--effort LEVEL] [--figma | --figma-login | --browser PORT | --lookup].');
    options[option] = ['--browser', '--model', '--effort'].includes(option) ? argv[++index] : true;
  }
  assert(Object.keys(options).filter(key => ['--figma', '--figma-login', '--lookup', '--browser'].includes(key)).length <= 1,
    'Select at most one scoped DAS capability.');
  assert(Object.keys(options).filter(key => ['--resume', '--login', '--doctor', '--figma-login'].includes(key)).length <= 1,
    'Select one startup action.');
  if (Object.hasOwn(options, '--model')) assert(/^[a-zA-Z][a-zA-Z0-9._-]{0,80}$/.test(options['--model'] ?? ''), 'Invalid native model name.');
  if (Object.hasOwn(options, '--effort')) assert(['none','minimal','low','medium','high','xhigh','max','ultra'].includes(options['--effort']), 'Invalid reasoning effort.');
  if (Object.hasOwn(options, '--browser')) assert(/^\d{4,5}$/.test(options['--browser'] ?? '')
    && Number(options['--browser']) >= 1024 && Number(options['--browser']) <= 65535, 'Choose one authorized loopback port.');
  return options;
}

function ownerDirectory(directory) {
  if (!info(directory)) fs.mkdirSync(directory, { mode: 0o700 });
  const stat = fs.lstatSync(directory);
  assert(stat.isDirectory() && stat.uid === process.getuid() && !(stat.mode & 0o077)
    && fs.realpathSync(directory) === directory, 'Unsafe private Codex directory.');
  return directory;
}

function sealed(file, value) {
  if (!info(file)) {
    try { fs.writeFileSync(file, value, { mode: 0o600, flag: 'wx' }); }
    catch (error) { if (error.code !== 'EEXIST') throw error; }
  }
  assert(verifiedFile(file, 128 * 1024, true).equals(Buffer.from(value)), 'Managed DAS configuration has changed. Restore the reviewed bytes before starting.');
}

function safeUserPreferences(file, product, expected) {
  const projects = { [product]: { trust_level: 'untrusted' } };
  if (!info(file)) {
    try { fs.writeFileSync(file, stringify({ ...expected, projects }), { mode: 0o600, flag: 'wx' }); }
    catch (error) { if (error.code !== 'EEXIST') throw error; }
  }
  const settings = parse(verifiedFile(file, 128 * 1024, true).toString('utf8'));
  const { projects: configuredProjects, model, model_reasoning_effort, notice, hooks, tui, ...managed } = settings;
  const { model: pinnedModel, ...required } = expected;
  assert(digest(managed) === digest(required) && digest(configuredProjects ?? {}) === digest(projects)
    && (!pinnedModel || model === pinnedModel), 'Unexpected isolated Codex settings. Project configuration remains disabled.');
  if (tui) {
    assert(Object.keys(tui).every(key => ['screen_reader_detection_done', 'model_availability_nux'].includes(key))
      && (tui.screen_reader_detection_done === undefined || typeof tui.screen_reader_detection_done === 'boolean')
      && Object.entries(tui.model_availability_nux ?? {}).every(([key, count]) =>
        /^[a-zA-Z][a-zA-Z0-9._-]{0,80}$/.test(key) && Number.isInteger(count) && count >= 0),
    'Unexpected native interface preferences in the isolated Codex profile.');
  }
  if (settings.hooks) {
    assert(Object.keys(settings.hooks).every(key => key === 'state'), 'Only native hook trust state may be saved here.');
    for (const state of Object.values(settings.hooks.state ?? {})) {
      assert(Object.keys(state).every(key => ['trusted_hash','enabled'].includes(key))
        && state.enabled !== false, 'A required native DAS hook has been disabled or altered.');
    }
  }
}

function inheritedAuth(codexHome, normalHome) {
  const target = path.join(codexHome, 'auth.json');
  const source = path.join(normalHome, '.codex/auth.json');
  const file = info(source);
  if (!info(target) && file?.isFile() && file.uid === process.getuid() && !(file.mode & 0o077)
      && fs.realpathSync(source) === source) {
    try { fs.symlinkSync(source, target); }
    catch (error) { if (error.code !== 'EEXIST') throw error; }
  }
}

function effective(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value === 'none' ? 'deny' : value;
  return Object.fromEntries(Object.entries(value).filter(([, item]) => item !== null)
    .map(([key, item]) => [key, effective(item)]));
}

async function preflight(codex, env, cwd, flags, expected, codexHome) {
  const child = spawn(codex, [...flags, 'app-server', '--listen', 'stdio://'],
    { cwd, env, stdio: ['pipe','pipe','ignore'] });
  const lines = createInterface({ input: child.stdout });
  const timer = setTimeout(() => child.kill(), 10000);
  child.stdin.on('error', () => {});
  try {
    const next = lines[Symbol.asyncIterator]();
    const send = frame => child.stdin.write(JSON.stringify(frame) + '\n');
    const rpc = async (id, method, params) => {
      send({ id, method, params });
      for (;;) {
        const line = await next.next();
        assert(!line.done, 'Codex did not return a safe effective configuration.');
        const response = JSON.parse(line.value);
        if (response.id !== id) continue;
        assert(!response.error, 'Codex rejected the protected DAS startup configuration.');
        return response.result;
      }
    };
    await rpc(1, 'initialize', { clientInfo: { name: 'das_launcher_preflight', version: '1' }, capabilities: { experimentalApi: true } });
    send({ method: 'initialized', params: {} });
    const { config, layers } = await rpc(2, 'config/read', { cwd, includeLayers: true });
    assert(Array.isArray(layers) && layers.every(layer => layer.disabledReason
      || layer.name.type === 'user' && path.dirname(layer.name.file) === codexHome
      || layer.name.type === 'sessionFlags'
      || layer.name.type === 'system' && Object.keys(layer.config).length === 0),
    'An unexpected native configuration layer is active. DAS startup held.');
    const servers = config.mcp_servers ?? {};
    assert(JSON.stringify(Object.keys(servers).sort()) === JSON.stringify(Object.keys(expected.mcp_servers).sort())
      && Object.entries(expected.mcp_servers).every(([name, server]) => Object.entries(server)
        .every(([key, value]) => servers[name]?.[key] !== undefined && digest(servers[name][key]) === digest(value))),
    'Codex has a different MCP inventory or transport. DAS startup held.');
    assert(config.default_permissions === expected.default_permissions && digest(config.approval_policy) === digest(expected.approval_policy)
      && config.approvals_reviewer === expected.approvals_reviewer
      && config.features.request_permissions_tool === expected.features.request_permissions_tool
      && config.features.exec_permission_approvals === false
      && config.web_search === 'disabled' && config.features.apps === false && config.features.plugins === false
      && config.features.hooks === true && config.allow_login_shell === false
      && (!expected.features.network_proxy || config.features.network_proxy === true)
      && digest(effective(config.permissions ?? {})) === digest(effective(expected.permissions))
      && digest(effective(config.shell_environment_policy ?? {})) === digest(effective(expected.shell_environment_policy))
      && config.forced_login_method === 'chatgpt' && config.check_for_update_on_startup === false, 'The effective Codex permission boundary differs. DAS startup held.');
    const hooks = (await rpc(3, 'hooks/list', { cwds: [cwd] })).data.flatMap(row => row.hooks);
    assert(hooks.length > 0 && hooks.every(h => h.sourcePath === path.join(codexHome, 'hooks.json')
      && h.trustStatus !== 'disabled'), 'Codex found unexpected or disabled hook definitions. DAS startup held.');
    return { profile: expected.default_permissions, approvalPolicy: config.approval_policy,
      approvalsReviewer: config.approvals_reviewer, requestPermissions: config.features.request_permissions_tool, mcp: Object.keys(servers).sort(),
      trustedHooks: hooks.filter(h => h.trustStatus === 'trusted').length, hookCount: hooks.length };
  } finally {
    clearTimeout(timer);
    lines.close();
    child.kill();
  }
}

async function main() {
  const options = argumentsFor(args);
  assert(runtime && fs.realpathSync(runtime) === runtime, 'Use the installed DAS launcher.');
  ownerDirectory(runtime);
  const install = json(path.join(runtime, 'installation.json'));
  const product = fs.realpathSync(process.cwd());
  const { home: normalHome, ...identity } = install;
  const selection = json(path.join(path.dirname(runtime), 'selection.json'));
  assert(!info(path.join(product, TRANSACTION)) && digest(identity) === digest(selection),
    'The DAS installation is being changed or this launcher is no longer selected.');
  assert(inspectWorkflow(product).receipt?.version === install.version,
    'The installed workflow and private runtime versions differ. Run the full DAS update.');
  assert(product === install.product && install.runtime === runtime && process.execPath === install.node
    && hash(fs.readFileSync(install.codex)) === install.codexSha256
    && openNativeCheckpoint(product, { privateRoot: runtime }).read().config.candidate === install.packageSha256,
  'The launcher, project, Codex executable, or private checkpoint differs from the installed DAS identity.');
  const mode = options['--figma'] || options['--figma-login'] ? 'figma' : options['--lookup'] ? 'lookup'
    : options['--browser'] ? `browser-${options['--browser']}` : 'product';
  assert(mode !== 'lookup' || !options['--model'], 'The independent lookup role uses its one reviewed native model.');
  const clientRoot = ownerDirectory(path.join(runtime, mode));
  const home = ownerDirectory(path.join(clientRoot, 'home'));
  const codexHome = ownerDirectory(path.join(clientRoot, 'codex-home'));
  const readHash = file => hash(fs.readFileSync(file));
  const nodeNpm = path.resolve(path.dirname(install.node), '../lib/node_modules/npm');
  const engineering = { nodeSha256: readHash(install.node),
    opensslConfigSha256: readHash('/System/Library/OpenSSL/openssl.cnf'),
    npm: { root: nodeNpm, entrySha256: readHash(path.join(nodeNpm, 'bin/npm-cli.js')) } };
  const localSearch = path.resolve(path.dirname(install.codex), '../codex-path/rg');
  const search = info(localSearch)?.isFile() && fs.realpathSync(localSearch) === localSearch ? localSearch : null;
  const shellPath = [path.dirname(install.node), ...(search ? [path.dirname(search)] : []), '/usr/bin', '/bin'].join(':');
  const browser = options['--browser'] && (() => {
    const packageRoot = path.join(runtime,'install/node_modules/development-agent-system/node_modules/chrome-devtools-mcp');
    return { packageRoot, port: Number(options['--browser']), scratch: ownerDirectory(path.join(home, 'devtools')),
      entrySha256: readHash(path.join(packageRoot,'out/Default/gen/src/bin/chrome-devtools-mcp.js')) };
  })();
  const figma = mode === 'figma' && JSON.parse(verifiedFile(path.join(runtime, 'figma-readback.json'), 32 * 1024, true));
  const factLookup = mode === 'lookup' && (() => {
    const catalog = path.join(codexHome,'lookup-model.json');
    const source = path.join(runtime,'install/node_modules/development-agent-system/workflow/integrations/codex-independent-lookup.json');
    sealed(catalog, fs.readFileSync(source));
    return { catalog, sha256: readHash(catalog) };
  })();
  const client = semanticClient({ product, privateRoot: runtime, codexHome, home, node: install.node,
    browser: browser || undefined, figma: figma || undefined, factLookup: factLookup || undefined,
    engineering: figma || factLookup ? undefined : engineering, managed: true,
    approvalsHome: figma || factLookup ? undefined : normalHome });
  const profile = parse(client.config);
  profile.forced_login_method = 'chatgpt';
  profile.check_for_update_on_startup = false;
  profile.features.remote_plugin = false;
  profile.features.tool_suggest = false;
  profile.cli_auth_credentials_store = 'file';
  profile.mcp_oauth_credentials_store = 'file';
  profile.allow_login_shell = false;
  profile.shell_environment_policy = { inherit: 'none', set: { PATH: shellPath } };
  const scoped = !figma && !factLookup;
  profile.approvals_reviewer = 'user';
  profile.features.request_permissions_tool = scoped;
  profile.features.exec_permission_approvals = false;
  if (scoped) profile.approval_policy = scopedApproval;
  const tools = scoped ? (() => {
    const shared = path.dirname(path.dirname(runtime));
    const engineeringRoot = ownerDirectory(path.join(shared, 'engineering-' + hash(runtime)));
    const modeRoot = ownerDirectory(path.join(engineeringRoot, mode));
    const bin = ownerDirectory(path.join(modeRoot, 'bin'));
    const shellHome = ownerDirectory(path.join(modeRoot, 'home'));
    return engineeringEnvironment({ node: install.node, cfg: profile, profile: client.profile,
      bin, shellHome, tmp: ownerDirectory(path.join(shellHome, 'tmp')) });
  })() : undefined;
  const controls = profile.permissions[client.profile].filesystem;
  for (const name of managedProductReads) controls[path.join(product, name)] = 'read';
  protectPaths(controls, [runtime, ...privatePaths(product, normalHome),
    path.join(path.dirname(runtime), 'selection.json')]);
  const shared = path.dirname(path.dirname(runtime));
  // Private project directories begin with hex. The Node and engineering
  // directories use distinct prefixes, so their needed portions stay usable.
  controls[path.join(shared, '[a-f0-9][a-f0-9]*', '**')] = 'none';
  protectPaths(controls, [path.join(shared, 'npm-cache')]);
  if (search) controls[search] = 'read';
  profile.permissions['das-review-hooks'] = {
    filesystem: { ...Object.fromEntries(Object.keys(controls).filter(key => key !== ':minimal')
      .map(key => [key, 'none'])), ':minimal': 'read' }, network: { enabled: false },
  };
  const settings = path.join(codexHome,'config.toml');
  safeUserPreferences(settings, product, profile);
  sealed(path.join(codexHome,'hooks.json'), JSON.stringify(client.hooks));
  if (!options['--login']) inheritedAuth(codexHome, normalHome);
  const environment = { HOME: home, CODEX_HOME: codexHome, TMPDIR: ownerDirectory(path.join(home,'tmp')),
    PATH: shellPath, TERM: process.env.TERM || 'xterm-256color',
    ...(process.env.COLORTERM && { COLORTERM: process.env.COLORTERM }) };
  const instructions = verifiedFile(path.join(product, 'AGENTS.md'), 64 * 1024).toString('utf8');
  const commonFlags = ['--strict-config','-c','developer_instructions=' + JSON.stringify(
    instructions + '\nRead applicable nested AGENTS.md before making changes. DAS delivers its pinned stage skills through the native hooks.'
      + '\nFor authorized Project Setup, follow workflow/setup/product.md. Ordinary project-local setup can proceed in the native session without a Pilot stage.'
      + (scoped ? ' For an additional filesystem permission, use request_permissions with the narrowest path. For authorized local Git staging or commits, request write access to the repository metadata for the current turn.' : '')
      + ' Host changes, credential use, external publication and deployment require their applicable explicit human authority.'),
  ];
  const flags = [...commonFlags, '--cd', product];
  if (options['--model']) flags.push('--model', options['--model']);
  if (options['--effort']) flags.push('-c','model_reasoning_effort=' + JSON.stringify(options['--effort']));
  const active = await preflight(install.codex, environment, product, commonFlags, profile, codexHome);
  if (options['--doctor']) {
    console.log(JSON.stringify({ ...active, ...(tools && { engineering: tools }) }));
    return;
  }
  const command = options['--login'] ? ['login'] : options['--figma-login'] ? ['mcp','login','figma']
    : options['--resume'] ? ['resume','--last'] : [];
  if (!options['--login']) {
    const status = spawnSync(install.codex, ['login','status'], { cwd: product, env: environment, encoding: 'utf8' });
    assert(status.status === 0 && /Logged in using ChatGPT/.test(status.stdout + status.stderr),
      'Run ./das-codex --login to sign in with ChatGPT.');
  } else {
    assert(!info(path.join(codexHome,'auth.json'))?.isSymbolicLink(), 'This isolated profile already uses the owner’s native ChatGPT login.');
  }
  if (!command.length && active.trustedHooks !== active.hookCount) {
    flags.push('-c', 'default_permissions="das-review-hooks"', '-c', 'approval_policy="never"',
      '-c', 'features.request_permissions_tool=false');
    for (const name of active.mcp) {
      flags.push('-c', `mcp_servers.${name}.enabled=false`, '-c', `mcp_servers.${name}.required=false`);
    }
    if (factLookup) flags.push('-c', 'agents.enabled=false', '-c', 'features.multi_agent=false');
    console.error('Review the native hooks, then relaunch DAS to begin product work.');
  } else {
    if (options['--resume']) {
      assert(active.trustedHooks === active.hookCount, 'Review the DAS hooks in a fresh startup before resuming.');
    }
    // Explicit launch controls take precedence over permissions saved in a previous thread.
    flags.push('-c', 'default_permissions=' + JSON.stringify(client.profile),
      '-c', 'approval_policy=' + (scoped ? scopedApprovalFlag : '"never"'), '-c', 'approvals_reviewer="user"');
  }
  const ownerAuth = options['--login'] || options['--figma-login'];
  const child = spawn(install.codex, ownerAuth ? command : [...flags, ...command], { cwd: product, env: environment, stdio: 'inherit' });
  child.on('error', error => { console.error(error.message); process.exitCode = 1; });
  child.on('exit', (code, signal) => { process.exitCode = code ?? (signal ? 1 : 0); });
}

main().catch(error => {
  console.error('DAS startup held. ' + error.message);
  process.exitCode = 1;
});
