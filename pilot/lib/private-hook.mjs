import { codexHook, codexProtocol } from './codex-hook.mjs';

const [product, privateRoot, ...options] = process.argv.slice(2);
const managed = options.at(-1) === 'managed';
if (managed) options.pop();
const approvalsIndex = options.indexOf('approvals-home');
const approvalsHome = approvalsIndex < 0 ? undefined : options.splice(approvalsIndex, 2)[1];
if (approvalsIndex >= 0 && (!managed || !approvalsHome?.startsWith('/'))) process.exit(2);
const [profile] = options;
const figmaHash = /^figma:([0-9a-f]{64})$/.exec(profile ?? '')?.[1];
if (!product || !privateRoot || options.length > 1
  || (profile !== undefined && profile !== 'fact-lookup' && !figmaHash)) process.exit(2);
console.log(JSON.stringify(await codexHook(product, codexProtocol, process.stdin, { privateRoot, factLookup: profile === 'fact-lookup', figmaHash, managed, approvalsHome })));
