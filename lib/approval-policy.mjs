import { realpathSync } from 'node:fs';
import path from 'node:path';

export const scopedApproval = {
  granular: { sandbox_approval: false, rules: false, mcp_elicitations: false,
    request_permissions: true, skill_approval: false },
};

export const scopedApprovalFlag = '{ granular = { ' + Object.entries(scopedApproval.granular)
  .map(([key, value]) => key + ' = ' + value).join(', ') + ' } }';

export const managedProductReads = ['das-codex', 'workflow', 'AGENTS.md', '.agents',
  '.workflow-install.json', '.workflow-skills-lock.json'];

export function privatePaths(product, normalHome) {
  return [
    ...['.codex', '.das-pilot', '.workflow-transaction'].map(name => path.join(product, name)),
    ...['.codex', '.ssh', '.aws', '.docker', '.config', '.gnupg', 'Library/Keychains',
      '.npmrc', '.netrc', '.gitconfig', '.git-credentials'].map(name => path.join(normalHome, name)),
  ];
}

// The glob is separate from the exact denial. Seatbelt applies a glob denial
// even when a later native grant names a more specific path in that subtree.
export function protectPaths(filesystem, paths) {
  for (const root of paths) {
    filesystem[root] = 'none';
    const literal = [...root].map(char => '\\*?[]{}'.includes(char) ? '\\' + char : char).join('');
    filesystem[literal + '/**'] = 'none';
  }
}

const includesPath = (parent, target) => target === parent || target.startsWith(parent + '/');

function canonicalTarget(target) {
  try { return realpathSync(target); }
  catch (error) {
    if (error.code !== 'ENOENT') throw error;
    const parent = path.dirname(target);
    return parent === target ? target : path.join(canonicalTarget(parent), path.basename(target));
  }
}

// The native reviewer authorizes the request. The hook only rejects requests
// that would cross a permanent policy boundary.
export function scopedRequestAllowed(input, { product, normalHome, shared }) {
  const permissions = input?.permissions;
  if (!permissions || permissions.network != null
    || Object.keys(permissions).some(key => !['file_system', 'network'].includes(key))) return false;
  const fileSystem = permissions.file_system;
  if (!fileSystem || Object.keys(fileSystem).some(key => !['entries', 'read', 'write', 'glob_scan_max_depth'].includes(key))) return false;
  const { entries = [], read = [], write = [] } = fileSystem;
  if (![entries, read, write].every(Array.isArray) || fileSystem.glob_scan_max_depth != null) return false;
  const grants = [
    ...entries.map(entry => [entry?.access, entry?.path?.type === 'path' ? entry.path.path : undefined]),
    ...read.map(target => ['read', target]),
    ...write.map(target => ['write', target]),
  ];
  const protectedRoots = [shared, ...privatePaths(product, normalHome)];
  const managedReads = managedProductReads.map(name => path.join(product, name));
  return grants.length > 0 && grants.every(([access, requested]) => {
    if (!['read', 'write'].includes(access) || typeof requested !== 'string' || !requested
      || /[\u0000-\u001f*?\[\]{}\\]/.test(requested)) return false;
    const logical = path.resolve(product, requested);
    const canonical = canonicalTarget(logical);
    return [logical, canonical].every(target => {
      if (target === '/' || protectedRoots.some(root => includesPath(root, target) || includesPath(target, root))) return false;
      if (includesPath(product, target)) {
        return access === 'read' || managedReads.every(root => !includesPath(root, target) && !includesPath(target, root));
      }
      return access === 'read' && includesPath(normalHome, target) && target !== normalHome;
    });
  });
}
