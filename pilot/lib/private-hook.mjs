import { codexHook, codexProtocol } from './codex-hook.mjs';

const [product, privateRoot, ...options] = process.argv.slice(2);
const managed = options.at(-1) === 'managed';
if (managed) options.pop();
const [profile] = options;
const figmaHash = /^figma:([0-9a-f]{64})$/.exec(profile ?? '')?.[1];
if (!product || !privateRoot || options.length > 1
  || (profile !== undefined && profile !== 'fact-lookup' && !figmaHash)) process.exit(2);
console.log(JSON.stringify(await codexHook(product, codexProtocol, process.stdin, { privateRoot, factLookup: profile === 'fact-lookup', figmaHash, managed })));
