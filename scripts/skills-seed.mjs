import * as fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assert, hash, info, LOCK, transaction } from '../lib/core.mjs';
import { prepareSkills } from '../lib/skills.mjs';
import { verifyStructure } from '../lib/workflow.mjs';

const integration = fileURLToPath(new URL('../workflow/integrations/', import.meta.url));
const workflow = path.dirname(path.resolve(integration));
const seed = path.join(integration, 'selected-skills-lock.json');

async function main([action, folder, reviewedHash, ...extra]) {
  assert(folder && ['prepare', 'accept'].includes(action) && extra.length === 0 &&
    (action === 'prepare' ? !reviewedHash : /^[a-f0-9]{64}$/.test(reviewedHash ?? '')),
  'Usage: npm run skills:seed -- prepare DIR | accept DIR REVIEWED_SHA256');
  const candidate = path.resolve(folder);
  assert(!info(candidate) || info(candidate).isDirectory(), 'Use an ordinary candidate directory.');
  if (action === 'prepare') {
    fs.mkdirSync(candidate, { recursive: true });
    assert(fs.readdirSync(candidate).length === 0, 'Candidate directory must be empty.');
    await transaction(candidate, async (staging, publish) => {
      const { changes, verify } = await prepareSkills(candidate, staging, integration, 'candidate');
      const [, candidateSeed] = changes.find(([target]) => target === LOCK);
      verifyStructure(workflow, candidateSeed);
      publish(changes, verify);
    });
    console.log(`Candidate lock SHA-256: ${hash(fs.readFileSync(path.join(candidate, LOCK)))}`);
    console.log('Review changes against the current pins before accepting.');
    return;
  }
  const lock = path.join(candidate, LOCK);
  assert(info(lock)?.isFile(), 'Candidate lock must be an ordinary file.');
  const bytes = fs.readFileSync(lock);
  assert(hash(bytes) === reviewedHash, 'Candidate lock changed after review.');
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'das-seed-'));
  try {
    fs.cpSync(integration, path.join(scratch, 'integration'), { recursive: true });
    const reviewedSeed = path.join(scratch, 'integration/selected-skills-lock.json');
    fs.writeFileSync(reviewedSeed, bytes);
    verifyStructure(workflow, reviewedSeed);
    // A fresh frozen restore checks the exact reviewed upstream content and its companions.
    await prepareSkills(scratch, scratch, path.join(scratch, 'integration'), 'seed');
    const temp = `${seed}.pending`;
    fs.writeFileSync(temp, bytes, { flag: 'wx' });
    try {
      fs.renameSync(temp, seed);
    } finally {
      fs.rmSync(temp, { force: true });
    }
    console.log('Accepted reviewed seed. Record the review and bump the toolkit version before release.');
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
}
main(process.argv.slice(2)).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
