import { codexHook, codexProtocol } from './codex-hook.mjs';

const [product, privateRoot, profile] = process.argv.slice(2);
const figmaHash = /^figma:([0-9a-f]{64})$/.exec(profile ?? '')?.[1];
if (!product || !privateRoot || process.argv.length > 5
  || (profile !== undefined && profile !== 'fact-lookup' && !figmaHash)) process.exit(2);
console.log(JSON.stringify(await codexHook(product, codexProtocol, process.stdin, { privateRoot, factLookup: profile === 'fact-lookup', figmaHash })));
