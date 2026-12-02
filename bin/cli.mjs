#!/usr/bin/env node
import * as fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assert, CHECKPOINT_DIRECTORY, gitRoot, info, json, LOCK, output, RECEIPT, run, TRANSACTION, transaction, transactionConflict, writeJSON } from '../lib/core.mjs';
import { inspectWorkflow, prepareWorkflow, verifyStructure } from '../lib/workflow.mjs';

const packageRoot = fileURLToPath(new URL('..', import.meta.url));
const workflow = path.join(packageRoot, 'workflow');
const { version } = json(path.join(packageRoot, 'package.json'));
const usage = `Development Agent System ${version}

Run in the product directory.
  init                   Set up DAS and the protected ./das-codex launcher
  adopt                  Install DAS in an existing product repository
  init/adopt --workflow  Install the workflow without managed skills
  update                 Update the complete installation where checkpoint-compatible
  update --workflow      Update only the workflow
  update --skills        Update only the managed skills
  restore                Restore pinned skills and the protected launcher
  validate               Check the workflow, managed skills, and the private runtime
  pilot <command>        Use the execution harness with JSON stdin`;

function prepareInstallIgnore(root, staging, complete) {
  const target = '.gitignore';
  const file = path.join(root, target);
  const stat = info(file);
  assert(!stat || stat.isFile(), 'Expected an ordinary .gitignore file.');
  const existing = stat ? fs.readFileSync(file) : Buffer.alloc(0);
  const rules = existing.toString('utf8').split(/\r?\n/).filter(line => line.trim() && !line.startsWith('#'));
  const managed = complete ? ['/.workflow-transaction/', '/das-codex'] : ['/.workflow-transaction/'];
  const endsWith = entries => entries.every((entry, index) =>
    [entry, entry.slice(1)].includes(rules.at(index - entries.length)));
  if (endsWith(managed) || !complete && endsWith(['/.workflow-transaction/', '/das-codex'])) return [];
  const newline = existing.includes('\r\n') ? '\r\n' : '\n';
  const separator = existing.length && existing.at(-1) !== 10 ? newline : '';
  const next = path.join(staging, target);
  fs.writeFileSync(next, Buffer.concat([existing, Buffer.from(separator + managed.join(newline) + newline)]));
  if (stat) fs.chmodSync(next, stat.mode & 0o777);
  return [[target, next]];
}

async function main([command, ...flags]) {
  if (!command || ['--help', '-h'].includes(command)) return console.log(usage);
  if (command === '--version') return console.log(version);
  const [major, minor] = process.versions.node.split('.').map(Number);
  assert(major > 22 || (major === 22 && minor >= 20), 'Node.js 22.20 or newer is required.');
  const root = fs.realpathSync(process.cwd());
  if (command === 'pilot') {
    const { pilotCommand } = await import('../pilot/lib/commands.mjs');
    return console.log(JSON.stringify(await pilotCommand(root, flags)));
  }
  assert(['init', 'adopt', 'update', 'restore', 'validate'].includes(command) &&
    (flags.length === 0 || (flags.length === 1 &&
      ((['init', 'adopt', 'update'].includes(command) && flags[0] === '--workflow') ||
        (command === 'update' && flags[0] === '--skills')))), usage);
  const git = gitRoot(root);
  assert(!git || git === root, 'Run this command at the independent product repository root.');
  const staging = path.join(root, TRANSACTION);
  if (info(staging)) throw transactionConflict(staging);
  assert(git || command === 'init', 'This command requires an existing Git repository.');
  const workflowOnly = flags[0] === '--workflow';
  const skillsOnly = flags[0] === '--skills';
  const installing = ['init', 'adopt'].includes(command);
  const current = inspectWorkflow(root);
  if (command === 'init' && !current.receipt) {
    assert(fs.readdirSync(root).every(name => ['.git', '.DS_Store'].includes(name)), 'Init requires a fresh directory. Use adopt for an existing product.');
  }
  assert(current.receipt || ['init', 'adopt'].includes(command), 'Install the toolkit with init or adopt first.');
  assert(!(installing && workflowOnly && current.receipt && current.receipt.skills !== false),
    'This product already manages skills. Use update --workflow to retain them.');
  const updateWorkflow = ['init', 'adopt', 'update'].includes(command) && !skillsOnly;
  const withoutSkills = current.receipt ? current.receipt.skills === false : workflowOnly;
  const updateSkills = skillsOnly || (!workflowOnly && !withoutSkills);
  const complete = !workflowOnly && !skillsOnly && !withoutSkills;
  const hasLock = Boolean(info(path.join(root, LOCK)));
  assert(!(withoutSkills && hasLock), 'The workflow-only receipt conflicts with an existing managed skill lock.');
  // The transaction owns only its staging directory until the candidate has been verified.
  await transaction(root, async (staging, publish) => {
    const changes = updateWorkflow ? prepareWorkflow(workflow, current, staging, version, withoutSkills) : [];
    if (changes.length) {
      assert(!info(path.join(root, CHECKPOINT_DIRECTORY)),
        'An execution checkpoint already exists. Reconcile it with the owner before replacing the workflow.');
    }
    const integration = path.join(updateWorkflow ? workflow : path.join(root, 'workflow'), 'integrations');
    let skills;
    if (updateSkills || (workflowOnly && current.receipt && !withoutSkills)) {
      const { prepareSkills } = await import('../lib/skills.mjs');
      const action = workflowOnly ? 'validate' : command === 'update' ? 'seed'
        : ['validate', 'restore'].includes(command) ? command : hasLock ? 'restore' : 'seed';
      assert(hasLock || !['restore', 'validate'].includes(action), 'No managed skill lock exists. Use update --skills to install it.');
      skills = await prepareSkills(root, staging, integration, action);
      changes.push(...skills.changes);
    }
    if (skillsOnly && withoutSkills) {
      const { skills: _disabled, ...receipt } = current.receipt;
      const file = path.join(staging, RECEIPT);
      writeJSON(file, receipt);
      changes.push([RECEIPT, file]);
    }
    assert(JSON.stringify(inspectWorkflow(root)) === JSON.stringify(current), 'Workflow or AGENTS.md changed during preparation.');
    if (installing || command === 'update' || complete && command === 'restore') {
      changes.push(...prepareInstallIgnore(root, staging, complete));
    }
    if (complete) {
      const { prepareNativeInstall, validateNativeInstall } = await import('../lib/native-install.mjs');
      if (command === 'validate') validateNativeInstall(root);
      else {
        const installedVersion = updateWorkflow ? version : current.receipt.version;
        assert(installedVersion === version, 'Use the Git release matching the installed workflow to restore DAS.');
        const native = prepareNativeInstall(root, staging, installedVersion);
        try {
          if (!git) output(run('git', ['init', '--quiet', '-b', 'main', '--template='], root), 'Initialize product Git repository');
          publish([...changes, ...native.changes], () => {
            verifyStructure(path.join(root, 'workflow'));
            inspectWorkflow(root);
            skills?.verify();
            native.verify();
          });
        } catch (error) {
          native.rollback();
          throw error;
        }
        return;
      }
    }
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
