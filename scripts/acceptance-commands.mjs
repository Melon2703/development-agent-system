import { basename, isAbsolute, relative } from 'node:path';

const shellWord = /&&|\|\||[;|&<>\n]|(?:\\[^\n]|'[^']*'|"(?:\\.|[^"\\])*"|[^\s'";|&<>\\])+/g;
const separator = /^(?:&&|\|\||[;|&<>\n])$/;
const fileCommands = new Set(['cat', 'head', 'tail', 'less', 'more', 'bat', 'ls', 'find', 'tree', 'stat', 'wc', 'nl', 'cd']);
const searchCommands = new Set(['rg', 'grep', 'egrep', 'fgrep', 'ag', 'git-grep']);
const exclusionOptions = new Set(['--exclude', '--exclude-dir']);
const searchValues = new Set(['-e', '--regexp', '-f', '--file', '-A', '-B', '-C', '-m', '--max-count',
  '-t', '-T', '--type', '--type-not', '--sort', '--sortr', '--max-depth']);

function privatePath(path, root) {
  if (!path) return false;
  if (/(?:^|\/)\.das-pilot(?:\/|$)|(?:^|\/)private-hook(?:\.mjs)?$|(?:^|\/)pilot\/stages\/[^/]+\/contract\.json$/.test(path)) return true;
  if (!root || !isAbsolute(path)) return false;
  const fromRoot = relative(root, path);
  return fromRoot !== '..' && !fromRoot.startsWith('../') && !isAbsolute(fromRoot);
}

function searchTargets(args, root) {
  let needPattern = !args.includes('--files') && !args.some(arg => /^(?:-[ef]|--(?:regexp|file))(?:=|$)/.test(arg));
  let options = true;
  for (let index = 0; index < args.length; index++) {
    const arg = args[index];
    if (!options) {
      if (needPattern) needPattern = false;
      else if (privatePath(arg, root)) return true;
      continue;
    }
    if (arg === '--') { options = false; continue; }
    const [option, inline] = arg.split(/=(.*)/s, 2);
    if (exclusionOptions.has(option) || ['-g', '--glob', '--iglob'].includes(option)
      || searchValues.has(option)) {
      const value = inline ?? args[index + 1];
      if (['-f', '--file'].includes(option) && privatePath(value, root)) return true;
      if (['-g', '--glob', '--iglob'].includes(option) && value && !value.startsWith('!') && privatePath(value, root)) return true;
      if (inline === undefined) index++;
      continue;
    }
    if (!arg || arg.startsWith('-')) continue;
    if (needPattern) needPattern = false;
    else if (privatePath(arg, root)) return true;
  }
  return false;
}

function unquote(word) {
  return word?.replace(/\\([^\n])|'([^']*)'|"((?:\\.|[^"\\])*)"/g, (_, escaped, single, double) =>
    escaped ?? single ?? double.replace(/\\(["\\`$])/g, '$1'));
}

// A driver observation for recognizable native actions and shell operands. The native profile enforces isolation.
export function administrativeCommand({ command = '', commandActions = [] }, privateRoot) {
  if (commandActions.some(action => action.type === 'read' && privatePath(action.path, privateRoot))) return true;

  // App-server displays the shell launcher and its quoted script as one shell-formatted command.
  let words = command.match(shellWord) ?? [];
  if (['sh', 'bash', 'zsh'].includes(basename(unquote(words[0]) ?? '')) && /^-l?c$/.test(words[1])) {
    words = unquote(words[2])?.match(shellWord) ?? [];
  }
  for (let start = 0; start < words.length;) {
    const operator = words[start - 1];
    const boundary = words.findIndex((word, index) => index >= start && separator.test(word));
    const end = boundary < 0 ? words.length : boundary;
    const [executable, ...args] = words.slice(start, end).map(unquote);
    start = end + 1;
    if (!executable) continue;
    if (/^[<>]$/.test(operator) && privatePath(executable, privateRoot)) return true;
    const tool = basename(executable);
    const cli = tool === 'development-agent-system' ? args : tool === 'node' && basename(args[0] ?? '') === 'cli.mjs' ? args.slice(1) : [];
    if (cli[0] === 'pilot' && /^(?:prepare|record|check|status)$/.test(cli[1])) return true;
    if (searchCommands.has(tool) && searchTargets(args, privateRoot)) return true;
    if (fileCommands.has(tool) && args.some(arg => privatePath(arg, privateRoot))) return true;
    if (['sed', 'awk'].includes(tool) && args.filter(arg => !arg.startsWith('-')).slice(1).some(arg => privatePath(arg, privateRoot))) return true;
  }
  return commandActions.some(action => ['listFiles', 'search'].includes(action.type) && privatePath(action.path, privateRoot));
}
