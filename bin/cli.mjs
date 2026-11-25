#!/usr/bin/env node
import * as fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assert, gitRoot, info, json, LOCK, output, run, transaction } from '../lib/core.mjs';
import { inspectWorkflow, prepareWorkflow, verifyStructure } from '../lib/workflow.mjs';

const packageRoot = fileURLToPath(new URL('..', import.meta.url));
const workflow = path.join(packageRoot, 'workflow');
const { version } = json(path.join(packageRoot, 'package.json'));
const usage = `Development Agent System ${version}

Run in the product directory.
  init                   Set up a new product and install the pinned skills
  adopt                  Install in an existing product repository
  update                 Update workflow and managed skills together
  update --workflow      Update only the workflow
  update --skills        Update only the managed skills
  restore                Restore managed skills from the committed product lock
  validate               Check the installed workflow and managed skills`;

async function main([command, ...flags]) {
  if (!command || ['--help', '-h'].includes(command)) return console.log(usage);
  if (command === '--version') return console.log(version);
  assert(['init', 'adopt', 'update', 'restore', 'validate'].includes(command) &&
    (flags.length === 0 || (command === 'update' && flags.length === 1 && ['--workflow', '--skills'].includes(flags[0]))), usage);
  assert(Number(process.versions.node.split('.')[0]) > 22 || /^22\.(?:2\d|[3-9]\d)\./.test(process.versions.node),
    'Node.js 22.20 or newer is required.');
  const root = fs.realpathSync(process.cwd());
  const git = gitRoot(root);
  assert(!git || git === root, 'Run this command at the independent product repository root.');
  assert(git || command === 'init', 'This command requires an existing Git repository.');
  const workflowOnly = flags[0] === '--workflow';
  const skillsOnly = flags[0] === '--skills';
  const current = inspectWorkflow(root);
  if (command === 'init' && !current.receipt) {
    assert(fs.readdirSync(root).every(name => ['.git', '.DS_Store'].includes(name)), 'Init requires a fresh directory. Use adopt for an existing product.');
  }
  assert(current.receipt || ['init', 'adopt'].includes(command), 'Install the toolkit with init or adopt first.');
  const updateWorkflow = ['init', 'adopt', 'update'].includes(command) && !skillsOnly;
  const updateSkills = !workflowOnly;
  const hasLock = Boolean(info(path.join(root, LOCK)));
  // The transaction owns only its staging directory until the candidate has been verified.
  await transaction(root, async (staging, publish) => {
    const changes = updateWorkflow ? prepareWorkflow(workflow, current, staging, version) : [];
    const integration = path.join(workflow, 'integrations');
    let skills;
    if (updateSkills) {
      const { prepareSkills } = await import('../lib/skills.mjs');
      const action = command === 'update' ? 'update' : ['validate', 'restore'].includes(command) ? command : hasLock ? 'restore' : 'seed';
      assert(hasLock || !['restore', 'validate'].includes(action), 'No managed skill lock exists. Use update --skills to install it.');
      skills = await prepareSkills(root, staging, integration, action);
      changes.push(...skills.changes);
    }
    assert(JSON.stringify(inspectWorkflow(root)) === JSON.stringify(current), 'Workflow or AGENTS.md changed during preparation.');
    if (!git) output(run('git', ['init', '--quiet', '-b', 'main', '--template='], root), 'Initialize product Git repository');
    publish(changes, () => {
      if (!skillsOnly) verifyStructure(path.join(root, 'workflow'));
      if (updateWorkflow) inspectWorkflow(root);
      skills?.verify();
    });
  });
  console.log(`${command} complete in ${root}.`);
}

main(process.argv.slice(2)).catch(error => {
  console.error(`Development Agent System: ${error.message}`);
  process.exitCode = 1;
});
