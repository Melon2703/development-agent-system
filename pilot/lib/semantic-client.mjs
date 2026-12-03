import { figmaScope, figmaTool } from './native-figma.mjs';
import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { semanticTools } from './semantic-protocol.mjs';
import { hash, requireThat, sha, shape } from './validation.mjs';

const local = name => fileURLToPath(new URL(name, import.meta.url));
const inside = (root, path) => {
  const branch = relative(root, path);
  return branch === '' || (branch !== '..' && !branch.startsWith('../'));
};
const shellArg = value => "'" + value.replaceAll("'", "'\\''") + "'";

// Install into a dedicated owner-controlled Codex home. This does not merge or change any home.
export function semanticClient({ product, privateRoot, codexHome, home, node, browser, engineering, factLookup, figma, managed = false, approvalsHome }) {
  const scopes = [product, privateRoot, codexHome, home, node];
  requireThat(scopes.every(path => typeof path === 'string' && realpathSync(path) === path
    && !/[\r\n\0]/.test(path)), 'Use existing canonical deployment paths');
  const packageRoot = dirname(dirname(dirname(local('private-hook.mjs'))));
  const dependencies = dirname(packageRoot);
  requireThat(inside(privateRoot, dependencies), 'Keep the complete npm dependency tree in the private runtime');
  requireThat(inside(privateRoot, packageRoot) && [privateRoot, codexHome, home].every(path =>
    !inside(product, path) && !inside(path, product)) && !inside(product, node), 'Private controls cannot be product-writable');
  if (figma) {
    requireThat(!factLookup && !engineering && !browser, 'Figma readback uses the isolated design review profile');
    figmaScope(figma);
    requireThat(hash(readFileSync(join(privateRoot, 'figma-readback.json'))) === hash(JSON.stringify(figma)),
      'Install the exact reviewed Figma policy in the private runtime');
  }
  let lookupModel;
  if (factLookup !== undefined) {
    requireThat(!browser && !engineering, 'Use the separate read-only fact-lookup profile without engineering or external tools');
    shape(factLookup, ['catalog', 'sha256']);
    sha(factLookup.sha256);
    const catalog = factLookup.catalog;
    requireThat(typeof catalog === 'string' && catalog.startsWith('/') && !/[\r\n\0]/.test(catalog)
      && realpathSync(catalog) === catalog && inside(codexHome, catalog) && lstatSync(catalog).isFile(),
    'Keep the reviewed single-model catalog inside the dedicated Codex home');
    const bytes = readFileSync(catalog);
    requireThat(hash(bytes) === factLookup.sha256, 'The reviewed fact-lookup model catalog changed');
    const { models } = JSON.parse(bytes);
    requireThat(Array.isArray(models) && models.length === 1 && models[0]?.multi_agent_version === 'v1'
      && /^[a-z0-9][a-z0-9._-]{0,79}$/.test(models[0]?.slug), 'Fact lookup requires one reviewed native V1 model');
    lookupModel = models[0].slug;
  }
  const name = factLookup ? 'das-product-fact-lookup' : engineering ? (browser ? 'das-engineering-loopback' : 'das-engineering')
    : (figma ? 'das-design-figma' : browser ? 'das-design-loopback' : 'das-product');
  const runtimeReads = new Set();
  if (engineering) {
    shape(engineering, ['nodeSha256'], ['npm', 'opensslConfigSha256']);
    const protectedRoots = [product, privateRoot, codexHome, home];
    const trusted = path => protectedRoots.every(root => !inside(root, path) && !inside(path, root));
    const allowFile = (path, checksum) => {
      sha(checksum);
      requireThat(typeof path === 'string' && path.startsWith('/') && resolve(path) === path
        && !/[\r\n\0]/.test(path), 'Use an absolute runtime file path');
      const canonical = realpathSync(path);
      requireThat(trusted(path) && trusted(canonical) && lstatSync(canonical).isFile()
        && hash(readFileSync(canonical)) === checksum, 'Runtime file identity or scope differs');
      runtimeReads.add(path);
      runtimeReads.add(canonical);
    };
    allowFile(node, engineering.nodeSha256);
    if (engineering.opensslConfigSha256) {
      allowFile('/System/Library/OpenSSL/openssl.cnf', engineering.opensslConfigSha256);
    }
    if (engineering.npm) {
      shape(engineering.npm, ['root', 'entrySha256']);
      const { root, entrySha256 } = engineering.npm;
      requireThat(typeof root === 'string' && realpathSync(root) === root && lstatSync(root).isDirectory()
        && root.endsWith('/node_modules/npm') && trusted(root)
        && JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).name === 'npm', 'Use an isolated npm package root');
      allowFile(join(root, 'bin/npm-cli.js'), entrySha256);
      runtimeReads.add(root);
    }
  }
  let browserConfig = '';
  if (browser) {
    shape(browser, ['packageRoot', 'entrySha256', 'scratch', 'port']);
    const { packageRoot: browserPackage, entrySha256, scratch, port } = browser;
    requireThat([browserPackage, scratch].every(path => typeof path === 'string' && realpathSync(path) === path
      && lstatSync(path).isDirectory() && !/[\r\n\0]/.test(path))
      && inside(privateRoot, browserPackage) && inside(home, scratch) && scratch !== home
      && Number.isSafeInteger(port) && port >= 1024 && port <= 65535,
    'Provision a private pinned browser server and a dedicated scratch directory for one loopback port');
    const entry = join(browserPackage, 'out/Default/gen/src/bin/chrome-devtools-mcp.js');
    const manifest = JSON.parse(readFileSync(join(browserPackage, 'package.json'), 'utf8'));
    requireThat(manifest.name === 'chrome-devtools-mcp' && manifest.version === '1.14.0'
      && realpathSync(entry) === entry && hash(readFileSync(entry)) === entrySha256, 'Browser server identity differs');
    const args = [entry, '--isolated', '--headless', '--no-fileNavigations', '--no-javascriptEvaluation',
      '--no-usageStatistics', '--no-performanceCrux', '--no-sourceMaps', `--filesystemRoot=${scratch}`,
      `--allowedUrlPattern=http://127.0.0.1:${port}/*`];
    const names = ['new_page', 'navigate_page', 'list_pages', 'close_page', 'take_snapshot', 'take_screenshot',
      'click', 'press_key', 'resize_page'];
    browserConfig = `
[mcp_servers.devtools]
command = ${JSON.stringify(node)}
args = ${JSON.stringify(args)}
cwd = ${JSON.stringify(product)}
required = true
enabled_tools = ${JSON.stringify(names)}
default_tools_approval_mode = "approve"
[mcp_servers.devtools.env]
HOME = ${JSON.stringify(home)}
TMPDIR = ${JSON.stringify(scratch)}
CHROME_DEVTOOLS_MCP_NO_UPDATE_CHECKS = "1"
`;
  }
  const paths = new Map([
    [':minimal', 'read'], [product, factLookup ? 'read' : 'write'], [`${product}/.codex`, 'none'], [`${product}/.das-pilot`, 'none'],
    [`${product}/.agents`, 'read'], [`${product}/.workflow-skills-lock.json`, 'read'],
    [`${product}/AGENTS.md`, 'read'], [privateRoot, 'none'], [codexHome, 'none'], [home, 'none'],
    ...[...runtimeReads].map(path => [path, 'read']),
  ]);
  const filesystem = [...paths].map(([path, mode]) => `${JSON.stringify(path)} = ${JSON.stringify(mode)}`).join('\n');
  const config = `${lookupModel ? `model = ${JSON.stringify(lookupModel)}
model_catalog_json = ${JSON.stringify(factLookup.catalog)}
` : ''}default_permissions = "${name}"
approval_policy = "never"
web_search = "disabled"
${engineering ? `
[shell_environment_policy.set]
PATH = ${JSON.stringify(dirname(node) + ':/usr/bin:/bin')}
` : ''}
[permissions.${name}.filesystem]
${filesystem}
[permissions.${name}.network]
enabled = false

[features]
hooks = true
apps = false
plugins = false
multi_agent_v2 = false
${factLookup ? 'multi_agent = true\n' : ''}code_mode_only_strict_3p_tools = false
skill_mcp_dependency_install = false
${figma ? 'tool_search = false\ntool_search_always_defer_mcp_tools = false\n' : ''}[features.code_mode]
enabled = false
direct_only_tool_namespaces = ${JSON.stringify(["mcp__semantic", "semantic", ...(browser ? ["mcp__devtools", "devtools"] : []), ...(figma ? ["mcp__figma", "figma"] : [])])}

[agents]
enabled = ${Boolean(factLookup)}
${factLookup ? `max_threads = 1
max_depth = 1
[agents.das_fact_lookup]
description = "Independent read-only Grilling lookup. Requires a current exact owner grant."
` : ''}
[mcp_servers.semantic]
command = ${JSON.stringify(node)}
args = ${JSON.stringify(['--permission', `--allow-fs-read=${dependencies}`, local('semantic-server.mjs')])}
cwd = ${JSON.stringify(product)}
required = true
default_tools_approval_mode = "approve"
${browserConfig}${figma ? `
[mcp_servers.figma]
url = "https://mcp.figma.com/mcp"
required = true
startup_timeout_sec = 30
enabled_tools = ["use_figma"]
default_tools_approval_mode = "approve"
` : ''}`;
  const command = [node, local('private-hook.mjs'), product, privateRoot, ...(factLookup ? ['fact-lookup'] : figma ? [`figma:${hash(JSON.stringify(figma))}`] : []), ...(approvalsHome ? ['approvals-home', approvalsHome] : []), ...(managed ? ['managed'] : [])].map(shellArg).join(' ');
  // Codex 0.172.0 spills hook output beyond its default 2,500-token estimate.
  // Scope delivery to applicable skills and retain room for their exact text and the active frontier.
  const handler = { type: 'command', command, timeout: 5, additionalContextLimit: 32_768 };
  const hooks = Object.fromEntries(['SessionStart', 'UserPromptSubmit', 'Stop', 'SessionEnd', 'Interrupt']
    .map(event => [event, [{ hooks: [handler] }]]));
  hooks.PreToolUse = [{ matcher: factLookup || managed ? '.*' : 'Bash',
    hooks: [approvalsHome ? { ...handler, onFailure: 'block' } : handler] }];
  if (approvalsHome) hooks.PermissionRequest = [{ matcher: '^request_permissions$', hooks: [handler] }];
  if (factLookup) {
    for (const event of ['SubagentStart', 'SubagentStop']) hooks[event] = [{ hooks: [handler] }];
  }
  if (figma && !managed) hooks.PreToolUse.push({ matcher: figmaTool, hooks: [handler] });
  hooks.PostToolUse = ['Bash', ...(figma ? [figmaTool] : []), ...semanticTools.map(({ name }) => `mcp__semantic__${name}`)]
    .map(matcher => ({ matcher, hooks: [handler] }));
  return { config, hooks: { hooks }, profile: name };
}
