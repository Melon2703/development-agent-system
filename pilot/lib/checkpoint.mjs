import { figmaAcceptance, figmaComparison, figmaObservation, figmaScope, figmaTool } from './native-figma.mjs';
import { nativeDiagnosisCapture, nativeExecutionTool } from './native-execution-evidence.mjs';
import { attachHistory, canRollover, checkpointHistory, completeState, receiptAt, receiptLimit, shouldSeal, sessionAt, taskAt, taskReceipts, successorTasks } from './checkpoint-history.mjs';
import { experienceBasis, experienceStage } from './semantic-experience.mjs';
import { currentFigmaReadback } from './design-evidence.mjs';
import { designHandoff, designStage, semanticDesignBasis } from './semantic-design.mjs';
import { semanticStage } from './session-policy.mjs';
import {
  closeSync, constants, existsSync, fstatSync, fsyncSync, lstatSync, mkdirSync, openSync, readSync,
  realpathSync, renameSync, rmdirSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { randomUUID } from 'node:crypto';
import { dirname, join, relative, resolve } from 'node:path';
import { CHECKPOINT_DIRECTORY } from '../../lib/core.mjs';
import { loadContracts, pilotStages } from './contracts.mjs';
import { artifactProducer, createState, inspect, observationRefs, recoveryLimit, staleProducer, taskArtifacts, transition } from './state.mjs';
import { recordingEvent } from './records.mjs';
import { recordedResult } from './record-evidence.mjs';
import { renderRecord } from './record-view.mjs';
import { ExecutionHold, methodFacts, methodLocators, preparedContext, prepareView } from './execution.mjs';
import { assertCurrent, resultCheck } from './results.mjs';
import { createExecutionCheck } from './execution-check.mjs';
import { checkIdentity, prepareCheckRunner, readRunner } from './runner.mjs';
import { digest, hash, id, ref, requireThat, shape } from './validation.mjs';
import { nativeFlow, ownerGate, ownerPrompt } from './native-flow.mjs';
import { assignmentRefs, challengedInput, requireProfile, workflowProducers, workflowReadiness } from './workflow-bindings.mjs';
import { observeMethodRead, shownMethodQuestion } from './native-methods.mjs';
import { uxHandoff } from './semantic-ux.mjs';
import { semanticName } from './semantic-protocol.mjs';
import { pendingChildren, taskChildren } from './native-observations.mjs';

export const maxCheckpoint = 4 * 1024 * 1024;
export const maxArtifact = 1024 * 1024;
const writerWait = new Int32Array(new SharedArrayBuffer(4));
const writerWaitMs = 1500;
const { O_DIRECTORY, O_NOFOLLOW, O_NONBLOCK, O_RDONLY, O_WRONLY, O_CREAT, O_EXCL } = constants;
const stages = pilotStages;

function directory(path) {
  requireThat(realpathSync(path) === path && lstatSync(path).isDirectory(), 'Unsafe pilot directory');
  return path;
}

export function verifiedFile(path, max, control = false) {
  requireThat(realpathSync(path) === path, 'Unsafe pilot file path');
  const fd = openSync(path, O_RDONLY | O_NOFOLLOW | O_NONBLOCK);
  try {
    const before = fstatSync(fd, { bigint: true });
    requireThat(before.isFile() && before.nlink === 1n, 'Unsafe pilot file type');
    if (control) requireThat((before.mode & 0o077n) === 0n, 'Unsafe checkpoint permissions');
    requireThat(before.size <= BigInt(max), 'Pilot file exceeds size limit');
    const size = Number(before.size);
    const content = Buffer.alloc(size);
    let offset = 0;
    while (offset < size) {
      const count = readSync(fd, content, offset, size - offset);
      if (count === 0) break;
      offset += count;
    }
    const after = fstatSync(fd, { bigint: true });
    requireThat(offset === size && before.size === after.size
      && before.mtimeNs === after.mtimeNs && before.ctimeNs === after.ctimeNs, 'Pilot file changed during read');
    return content;
  } finally {
    closeSync(fd);
  }
}

export function flushDirectory(path) {
  const fd = openSync(path, O_RDONLY | O_DIRECTORY | O_NOFOLLOW);
  try {
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
}

function readEnvelope(folder) {
  directory(folder);
  requireThat((lstatSync(folder).mode & 0o077) === 0, 'Unsafe checkpoint directory permissions');
  const envelope = JSON.parse(verifiedFile(join(folder, 'checkpoint.json'), maxCheckpoint, true));
  shape(envelope, ['state', 'sha256'], [], 'Checkpoint');
  requireThat(envelope.sha256 === digest(envelope.state), 'Checkpoint checksum mismatch');
  return envelope.state;
}

const managedPath = /^das-private\/([a-f0-9]{64})\.txt$/;

function storeAt(root, config, { runner, privateRoot, boundary = () => {} } = {}) {
  requireThat(typeof root === 'string' && resolve(root) === root, 'Use a canonical absolute pilot root');
  directory(root);
  const expected = createState(config);
  if (config.native) runner = config.execution.path;
  requireThat(!config.semantic || privateRoot, 'Semantic execution requires an explicit private checkpoint location');
  requireThat(!privateRoot || config.native, 'Private storage requires a native checkpoint');
  if (privateRoot) {
    directory(privateRoot);
    requireThat((!config.semantic || config.semantic.product === root) && relative(root, privateRoot).startsWith('../')
      && relative(privateRoot, root).startsWith('../'), 'Product and private runtime must be distinct sibling scopes');
  }
  const folder = join(privateRoot ?? root, CHECKPOINT_DIRECTORY);
  const checkpoint = join(folder, 'checkpoint.json');
  const lock = join(folder, 'writer.lock');
  const contracts = loadContracts();
  const configDigest = digest(expected.config);
  const archive = privateRoot && checkpointHistory(folder, { verifiedFile, flushDirectory, maxCheckpoint, boundary });

  function checkFolder() {
    directory(root);
    directory(folder);
    requireThat((lstatSync(folder).mode & 0o077) === 0, 'Unsafe checkpoint directory permissions');
  }

  function read() {
    checkFolder();
    let state;
    try {
      state = readEnvelope(folder);
      shape(state, Object.keys(expected), archive ? ['history'] : [], 'Checkpoint');
      const through = state.history?.through ?? 0;
      requireThat(state.version === expected.version && Number.isSafeInteger(state.revision) && state.revision >= 0
        && Object.keys(state.receipts).length === state.revision - through
        && Object.keys(state.receipts).length <= receiptLimit, 'Unsupported checkpoint version or revision');
      if (archive) attachHistory(state, archive.view(state));
    } catch (error) {
      throw new Error(`Checkpoint unavailable or corrupt (${error.code ?? error.message}); hold for recovery`);
    }
    requireThat(digest(state.config) === configDigest, 'Checkpoint project, candidate or namespace mismatch');
    return state;
  }

  let publicationUncertain = false;
  function write(state) {
    archive?.assertHealthy();
    if (archive && shouldSeal(state)) state = archive.seal(state);
    const contents = JSON.stringify({ state, sha256: digest(state) }) + '\n';
    requireThat(Buffer.byteLength(contents) <= maxCheckpoint, 'Checkpoint size limit reached; hold for retention review');
    flushDirectory(folder);
    const staging = join(folder, `checkpoint-${randomUUID()}.tmp`);
    let renamed = false;
    try {
      const fd = openSync(staging, O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW, 0o600);
      try {
        writeFileSync(fd, contents);
        fsyncSync(fd);
      } finally {
        closeSync(fd);
      }
      boundary('before-checkpoint-activation');
      renameSync(staging, checkpoint);
      renamed = true;
      publicationUncertain = true;
      boundary('after-checkpoint-activation');
      flushDirectory(folder);
      publicationUncertain = false;
    } finally {
      if (!renamed) {
        try {
          unlinkSync(staging);
        } catch (error) {
          if (error.code !== 'ENOENT') throw error;
        }
      }
    }
  }

  const writerOwner = join(lock, 'owner.json');
  function singleWriter(operation) {
    checkFolder();
    // A complete nonempty directory is published atomically for private writers.
    // New contenders cannot replace it, and interrupted writers always have an owner record.
    const claim = archive && join(folder, `writer-claim-${randomUUID()}`);
    let acquired = false;
    try {
      if (claim) {
        mkdirSync(claim, { mode: 0o700 });
        const fd = openSync(join(claim, 'owner.json'), 'wx', 0o600);
        try {
          writeFileSync(fd, JSON.stringify({ pid: process.pid, token: randomUUID() }));
          fsyncSync(fd);
        } finally {
          closeSync(fd);
        }
        flushDirectory(claim);
      }
      const deadline = performance.now() + writerWaitMs;
      for (;;) {
        try {
          if (!claim) mkdirSync(lock, { mode: 0o700 });
          else {
            // An existing empty directory can be a legacy lock awaiting explicit recovery.
            if (!existsSync(lock)) renameSync(claim, lock);
            else throw Object.assign(new Error('Writer already exists'), { code: 'EEXIST' });
          }
          acquired = true;
          break;
        } catch (error) {
          if (!['EEXIST', 'ENOTEMPTY'].includes(error.code)) throw error;
          const remaining = deadline - performance.now();
          if (remaining <= 0) {
            throw new ExecutionHold('checkpoint_writer_busy', 'writer.lock',
              'Retry if another hook is still running. For an abandoned writer use the owner recovery procedure.',
              'Checkpoint writer is busy or interrupted; this hook could not confirm persistence');
          }
          Atomics.wait(writerWait, 0, 0, Math.min(remaining, 20));
        }
      }
      if (claim) flushDirectory(folder);
      return operation();
    } finally {
      if (acquired && !publicationUncertain) {
        // Make release atomic as well. An empty canonical lock could be mistaken for a legacy lock.
        if (claim) renameSync(lock, claim);
        else rmdirSync(lock);
      }
      if (claim && (!acquired || !publicationUncertain)) {
        const owner = join(claim, 'owner.json');
        if (existsSync(owner)) unlinkSync(owner);
        if (existsSync(claim)) rmdirSync(claim);
      }
      if (acquired && !publicationUncertain) flushDirectory(folder);
    }
  }

  function recoverWriter(checksum) {
    requireThat(archive, 'Writer recovery requires a private native checkpoint');
    checkFolder();
    const gate = join(folder, 'writer-recovery.lock');
    mkdirSync(gate, { mode: 0o700 });
    try {
      const { pid, token } = JSON.parse(verifiedFile(writerOwner, 1024, true));
      requireThat(Number.isSafeInteger(pid) && pid > 1 && /^[0-9a-f-]{36}$/.test(token ?? ''), 'Unverified checkpoint writer owner');
      let live = true;
      try {
        process.kill(pid, 0);
      } catch (error) {
        if (error.code !== 'ESRCH') throw error;
        live = false;
      }
      requireThat(!live, 'Checkpoint writer is still running');
      requireThat(hash(verifiedFile(checkpoint, maxCheckpoint, true)) === checksum,
        'Recovery authorization must match the current checkpoint bytes');
      const state = read();
      const full = completeState(state);
      for (const task of Object.values(full.tasks)) if (task.acceptance || task.inheritedApproval) acceptedSnapshots(full, task);
      renameSync(lock, join(folder, `writer-abandoned-${token}`));
      flushDirectory(folder);
      return { status: 'writer_recovered', revision: state.revision };
    } finally {
      rmdirSync(gate);
      flushDirectory(folder);
    }
  }

  function artifactPath(path) {
    const managed = privateRoot && managedPath.exec(path);
    if (managed) return join(folder, `semantic-${managed[1]}.txt`);
    if (privateRoot && /^\.das-pilot\/(?:check-[a-f0-9]{64}\.tap|artifact-[a-f0-9]{64}\.snapshot)$/.test(path)) {
      return join(folder, path.slice(CHECKPOINT_DIRECTORY.length + 1));
    }
    return join(root, path);
  }

  function observe(refs, diagnostic = false) {
    const observed = Object.create(null);
    for (const ref of refs) {
      if (Object.hasOwn(observed, ref.path)) continue;
      try {
        observed[ref.path] = hash(verifiedFile(artifactPath(ref.path), maxArtifact));
      } catch (error) {
        if (!diagnostic && error.code !== 'ENOENT') throw error;
      }
    }
    return observed;
  }

  function commit(state, event, channel, refs) {
    const result = transition(state, event, channel, contracts, observe(refs), new Date().toISOString());
    if (!result.replay) write(result.state);
    const { record, ...receipt } = result.receipt;
    if (record) Object.assign(receipt, {
      record: record.id, at: record.at, source: canRollover(state) ? `checkpoint-receipt:${receipt.id}`
        : `.das-pilot/checkpoint.json#/state/receipts/${receipt.id}/record`,
    });
    return { receipt, replay: result.replay };
  }

  function eventFor(state, id, task, type, data, expectedRevision = state.revision) {
    const { project, mode, fixture } = state.config;
    return { id, task, type, data, expectedRevision, project, mode, ...(fixture === undefined ? {} : { fixture }) };
  }

  const readLocal = path => verifiedFile(artifactPath(path), maxArtifact);

  function recheckPrepared(task) {
    const contract = contracts[task.stage];
    if (contract?.sha256 !== task.contract) {
      throw new ExecutionHold('stale_contract', task.stage,
        'Prepare and launch under the current contract.', 'Task contract changed');
    }
    let current;
    try {
      current = preparedContext(root, contract, { ...task, facts: task.execution.context.facts,
        native: config.native }, readLocal);
    } catch (error) {
      if (error instanceof ExecutionHold) throw error;
      throw new ExecutionHold('stale_prepared', task.stage,
        'Restore the pinned workflow instructions or obtain a new prepared binding.', 'Prepared instructions could not be revalidated');
    }
    if (digest(current) !== digest(task.execution.context)) {
      throw new ExecutionHold('stale_prepared', task.stage,
        'Obtain a new prepared binding for the changed prerequisite.', 'Prepared instruction or method bytes changed');
    }
  }

  function recheckResult(state, task, observed, seen = new Set()) {
    if (seen.has(task.id)) return;
    seen.add(task.id);
    recheckPrepared(task);
    const readback = (task.acceptance ?? task.reviewAcknowledgement)?.readback;
    if (readback) assertCurrent([readback], observe([readback], true));
    const refs = taskArtifacts(task, state);
    observed ??= observe(refs, true);
    const stale = refs.find(item => observed[item.path] !== item.sha256);
    if (stale) {
      throw new ExecutionHold('stale_check_artifact', stale,
        'Restore the exact bytes. For changed inputs obtain a fresh prepared assignment, or for changed results request revision and run a new check.',
        `Missing or stale ${stale.kind} at ${stale.path}`);
    }
    recheckProducers(state, task, observed, seen);
    const row = receiptAt(state, task.result);
    const pinned = row?.executionCheck?.methodBindings;
    if (pinned) {
      const observed = methodLocators(root, contracts[task.stage], task.track, row.record.body.facts, readLocal);
      if (digest(observed) !== digest(pinned)) {
        throw new ExecutionHold('stale_method', task.stage,
          'Recheck genuine method coverage against the exact original.', 'Checked method bytes changed');
      }
    }
    const record = row?.record;
    if (record?.kind !== 'result' || !(record.body.outcome === 'ready' || record.body.review)) return;
    const check = row.executionCheck?.result?.check;
    const { observation, ...body } = record.body;
    const batch = receiptAt(state, observation);
    const tool = resultCheck(contracts[task.stage], body.facts, task);
    const incomplete = () => new ExecutionHold('check_identity_unavailable', task.id,
      'Request revision and submit a fresh check in an authorized turn. For a completed task, prepare a fresh authorized assignment.',
      'The historical check lacks a verifiable current identity');
    if (row.task !== task.id || record.contract !== task.contract || record.scope !== task.scope
      || record.candidate !== state.config.candidate || digest(record.input) !== digest(task.input)
      || digest(record.binding) !== digest(task.binding)
      || check?.tool !== tool || check.exitCode !== 0 || batch?.task !== task.id
      || batch.record?.kind !== 'observation' || batch.record.body.target !== digest(body)
      || digest(batch.record.binding) !== digest(record.binding)
      || !batch.record.body.checks.some(item => digest(item) === digest(check))) throw incomplete();
    if (Object.keys(body.methods).length && !pinned) throw incomplete();
    if (config.native && Object.keys(body.methods).length) {
      recordedResult(state, task, { binding: record.binding, content: record.body }, contracts[task.stage]);
    }
    const identity = row.executionCheck.identity;
    if (!identity) {
      if (tool !== 'artifact-readback') throw incomplete();
      try {
        const captured = JSON.parse(verifiedFile(artifactPath(check.output.path), maxArtifact, true));
        const { refs } = recordedResult(state, task, { binding: record.binding, content: record.body }, contracts[task.stage]);
        if (captured.check === 'local exact-byte readback'
          && digest(captured.refs) === digest(refs.filter(item => item.path !== check.output.path))) return;
      } catch {
        // Preserve the original receipt when its legacy readback cannot be established.
      }
      throw incomplete();
    }
    const operands = refs.filter(item => item.path !== check.output.path);
    const node = tool === 'node-test' ? prepareCheckRunner(root, runner, state.config.execution.runner,
      verifiedFile, task, contracts[task.stage], body.outputs, artifactPath, body.runnableFiles).identity : undefined;
    if (node && digest(node.runtime) !== digest(identity.runner?.runtime ?? null)) {
      throw new ExecutionHold('stale_check_runtime', task.id,
        'Restore the checked Node runtime or request revision and submit a fresh check using the current runtime.',
        'Node runtime identity changed since the check');
    }
    const current = checkIdentity(root, task, state, tool, operands, body.outputs, node);
    if (digest(current) !== digest(identity)) {
      throw new ExecutionHold('stale_check_identity', task.id,
        'Restore the exact check operands and options, or obtain authorization for a fresh check.',
        'Check options or bound operands changed');
    }
  }

  function recheckProducers(state, assignment, observed, seen = new Set()) {
    const producers = workflowProducers(assignment);
    if (!producers.length) return;
    observed ??= observe(producers.flatMap(id => taskArtifacts(taskAt(state, id), state)), true);
    for (const id of producers) recheckResult(state, taskAt(state, id), observed, seen);
  }

  function apply(event, channel, fromRecord = false) {
    requireThat(!channel?.via?.startsWith('native-') && event.type !== 'native_facts', 'Use the bound native entry point');
    requireThat(fromRecord || !event.type?.startsWith('record_'), 'Use the checkpoint recording API');
    return singleWriter(() => {
      const state = read();
      if (state.config.execution) {
        requireThat(!['prepare', 'fixture_observe', 'record_result', 'check_failed', 'execution_failed'].includes(event.type),
          'Use the Stage 04 execution API');
      }
      const refs = observationRefs(state, event, channel, contracts);
      if (state.config.execution) {
        const task = taskAt(state, event.task);
        if (refs.length && ['confirm_inputs', 'grant', 'start', 'resume_turn', 'retry', 'accept', 'record_decision', 'answer'].includes(event.type)) {
          if (event.type === 'accept') recheckResult(state, task);
          else {
            recheckPrepared(task);
            recheckProducers(state, task);
          }
          if (['grant', 'start', 'resume_turn', 'retry'].includes(event.type)) {
            readRunner(root, runner, state.config.execution.runner, verifiedFile);
          }
          if (event.type === 'record_decision') {
            methodLocators(root, contracts[task.stage], task.track, methodFacts(event.data.content.methodFacts, config.native), readLocal);
          }
        }
      }
      return commit(state, event, channel, refs);
    });
  }

  function retainBytes(bytes, kind) {
    const sha256 = hash(bytes);
    const path = kind === 'semantic' ? `das-private/${sha256}.txt`
      : `.das-pilot/${kind === 'check' ? `check-${sha256}.tap` : `artifact-${sha256}.snapshot`}`;
    const file = artifactPath(path);
    if (!existsSync(file)) {
      // An unreferenced content-addressed log can survive a crash before checkpoint publication.
      // It never grants authority or stands in for the checkpoint.
      const temporary = join(folder, `check-${randomUUID()}.tmp`);
      try {
        const fd = openSync(temporary, O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW, 0o600);
        try {
          writeFileSync(fd, bytes);
          fsyncSync(fd);
        } finally {
          closeSync(fd);
        }
        renameSync(temporary, file);
        flushDirectory(folder);
      } finally {
        if (existsSync(temporary)) unlinkSync(temporary);
      }
    }
    requireThat(hash(verifiedFile(file, maxArtifact, true)) === sha256, 'Retained bytes changed');
    return { path, sha256 };
  }

  function acceptedSnapshots(state, task) {
    const accepted = task?.acceptance ?? task?.inheritedApproval;
    requireThat(accepted, 'Exact accepted artifact required');
    return receiptAt(state, accepted.result).record.body.outputs.map(artifact => {
      const path = `.das-pilot/artifact-${artifact.sha256}.snapshot`;
      requireThat(hash(verifiedFile(artifactPath(path), maxArtifact, true)) === artifact.sha256,
        'Accepted artifact snapshot differs from its approved digest');
      return { artifact, path };
    });
  }

  function currentNextPrompt(task, state) {
    if (task.supersededBy || staleProducer(state, task)) {
      return { blocker: 'The formerly accepted input is stale. Review the applicable revision before preparing the next task.' };
    }
    try {
      recheckResult(state, task);
    } catch (error) {
      if (error instanceof ExecutionHold) return { blocker: error.message, ...error.disposition(task.scope) };
      throw error;
    }
    return nextPrompt(task, state);
  }

  function nextPrompt(task, state) {
    const result = receiptAt(state, task.result).record.body;
    const destination = task.next.destination;
    if (task.semantic && task.stage === 'ux-definition' && !['blocked', 'complete'].includes(destination)) return uxHandoff(task, result);
    if (task.semantic && designStage(task.stage)) return designHandoff(task, result);
    if (destination === 'complete') return { recommendation: destination, launch: 'none' };
    const outputs = result.outputs.map(item => `${item.path} @ ${item.revision}`).join(', ');
    const decisions = result.decisionRefs.map(id => receiptAt(state, id).record.id).join(', ');
    const provisional = task.next.code === 'provisional_join_authorized';
    const prompt = `stage: ${destination}\nscope: ${task.scope}\n${provisional ? 'mode: provisional\nUse the exact validation-only authority and dependencies bound to the source task.\n' : ''}\n${result.handoff.slice(0, 1200)}\n${task.acceptance || task.inheritedApproval ? 'Accepted outputs' : 'Recorded outputs'}: ${outputs}. Source task: ${task.id}.`
      + (decisions ? ` Confirmed decisions: ${decisions}.` : '');
    return { recommendation: destination, prompt, launch: 'separate_grant' };
  }

  function captureBlob(sha256) {
    const bytes = verifiedFile(join(folder, `capture-blob-${sha256}`), maxArtifact, true);
    requireThat(hash(bytes) === sha256 && bytes.length > 0, 'Trusted scoped capture bytes differ');
    return bytes;
  }

  function nativeHook(input, { factLookup = false, figmaHash } = {}) {
    requireThat(config.native, 'Native hooks require a native checkpoint');
    return singleWriter(() => {
      let state = read();
      const original = state;
      const figma = figmaHash && (() => {
        const bytes = verifiedFile(join(privateRoot, 'figma-readback.json'), 32 * 1024, true);
        requireThat(hash(bytes) === figmaHash, 'The private Figma policy changed');
        return figmaScope(JSON.parse(bytes));
      })();
      let currentFigma;
      const readFigmaBlob = sha256 => {
        const artifact = `das-private/${sha256}.txt`;
        const bytes = readLocal(artifact);
        requireThat(hash(bytes) === sha256, 'Retained Figma bytes changed');
        return bytes;
      };
      const runtime = { via: 'native-runtime', source: config.native, actor: 'codex' };
      const apply = (taskId, type, data, channel = runtime, id = `native-op-${digest([input.session_id, input.turn_id ?? null, type, state.revision])}`) => {
        const task = taskAt(state, taskId);
        if (type === 'accept' && task.semantic && (designStage(task.stage) || experienceStage(task.stage))) {
          const comparison = task.prerequisites.find(item => item.artifact.kind === 'ux-comparison');
          const producer = taskAt(state, comparison?.producer);
          const candidate = task.gate.review ?? task.gate.releaseDesignReview ?? receiptAt(state, producer?.result)?.record?.body.review;
          if (candidate) {
            const target = task.gate.target;
            const file = join(folder, `readback-${digest([task.id, task.prepared, target])}.json`);
            const retain = (text, kind) => {
              const row = retainBytes(Buffer.from(text), 'semantic');
              return { ...row, kind, revision: row.sha256 };
            };
            const capture = figma ? figmaAcceptance(figma, task, candidate, currentFigma)
              : JSON.parse(verifiedFile(file, 64 * 1024, true));
            data = { ...data, readback: currentFigmaReadback({ capture,
              task, target, candidate, retain, readBlob: figma ? readFigmaBlob : captureBlob,
              expectedSource: receiptAt(state, task.result)?.record?.body.captureSource }) };
          }
        }
        const event = eventFor(state, id, taskId, type, data);
        const refs = observationRefs(state, event, channel, contracts);
        if (task && ['confirm_inputs', 'grant', 'start', 'resume_turn', 'reconcile_turn', 'retry', 'accept', 'answer'].includes(type)) {
          if (type === 'accept') recheckResult(state, task);
          else {
            recheckPrepared(task);
            recheckProducers(state, task);
          }
          if (type === 'start') {
            if (contracts[task.stage].version === 2) workflowReadiness(state, task, contracts[task.stage]);
            if (resultCheck(contracts[task.stage], task.execution.context.facts, task) === 'node-test') {
              readRunner(root, runner, config.execution.runner, verifiedFile);
            }
            if (task.revisit) acceptedSnapshots(state, taskAt(state, task.revisit));
          }
        }
        const result = transition(state, event, channel, contracts, observe(refs), new Date().toISOString());
        if (type === 'accept') {
          for (const output of data.outputs) {
            const bytes = readLocal(output.path);
            requireThat(hash(bytes) === output.sha256, 'Artifact changed during retention');
            retainBytes(bytes, 'artifact');
          }
        }
        state = result.state;
        return id;
      };
      function inspectContext(task) {
        requireThat(!staleProducer(state, task), 'Accepted upstream revision was superseded');
        recheckResult(state, task);
        if (contracts[task.stage].version === 2 && task.status === 'running') workflowReadiness(state, task, contracts[task.stage]);
        if (task.semantic && experienceStage(task.stage) && task.status === 'running')
          experienceBasis(task, path => readLocal(path).toString('utf8'), state);
        const facts = task.nativeFacts ?? task.execution.context.facts;
        return { facts, methods: methodLocators(root, contracts[task.stage], task.track, facts, readLocal),
          question: task.gate?.question ?? receiptAt(state, task.gate?.id)?.record?.body.question };
      }
      if (input.tool_name !== figmaTool && (input.hook_event_name === 'PreToolUse' || input.hook_event_name === 'PostToolUse'
        && (!semanticName(input.tool_name) || input.agent_id !== undefined))) {
        const output = nativeExecutionTool({ state, input, apply, read: readLocal,
          factLookup });
        if (state !== original) {
          write(state);
          return output;
        }
        if (input.hook_event_name === 'PreToolUse' || input.agent_id !== undefined) return output;
        const read = !config.semantic && observeMethodRead(root, state, input, recheckPrepared);
        if (read) {
          apply(read.task, 'native_method_read', read.data, runtime, read.id);
          write(state);
        }
        return {};
      }
      const semantic = config.semantic && {
        verify: refs => assertCurrent(refs, observe(refs)),
        intakeChallenge: item => challengedInput(state, { prerequisites: [item] }),
        verifyIntakeProducer(task) {
          if (staleProducer(state, task)) return false;
          try {
            recheckResult(state, task);
            return true;
          } catch (error) {
            if (error instanceof ExecutionHold) return false;
            throw error;
          }
        },
        figma,
        observeFigma(task) {
          currentFigma = figmaObservation(figma, input, task, text => {
            const row = retainBytes(Buffer.from(text), 'semantic');
            return { ...row, kind: 'evidence', revision: row.sha256 };
          });
          return currentFigma;
        },
        captureBlob: figma ? readFigmaBlob : captureBlob,
        capture(task, binding, kind, proposal) {
          if (figma && task.stage === 'compare-ux') {
            return figmaComparison(figma, task, binding, sessionAt(state, binding.thread).figmaObservation,
              path => readLocal(path).toString('utf8'));
          }
          const file = join(folder, `capture-${digest([task.id, binding.thread, binding.turn])}.json`);
          if (existsSync(file)) return JSON.parse(verifiedFile(file, 64 * 1024, true));
          const captured = nativeDiagnosisCapture(state, task, binding, kind, proposal, readLocal);
          return captured ?? JSON.parse(verifiedFile(file, 64 * 1024, true));
        },
        readText: path => readLocal(path).toString('utf8'),
        readMethod(file) {
          const bytes = readLocal(file.path);
          requireThat(bytes.length === file.bytes && hash(bytes) === file.sha256, 'A pinned instruction changed before delivery');
          return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
        },
        readHash: path => hash(readLocal(path)),
        retain(text, kind) {
          const retained = retainBytes(Buffer.from(text), 'semantic');
          return { ...retained, kind, revision: retained.sha256 };
        },
        prepare(taskId, assignment, thread, facts) {
          const contract = contracts[assignment.stage];
          recheckProducers(state, assignment);
          const context = preparedContext(root, contract, { ...assignment, facts, semantic: true, native: config.native }, readLocal);
          if (experienceStage(assignment.stage)) experienceBasis({ ...assignment, id: taskId }, path => readLocal(path).toString('utf8'), state);
          if (designStage(assignment.stage)) semanticDesignBasis(assignment, state, path => readLocal(path).toString('utf8'));
          return apply(taskId, 'prepare', { ...assignment, semantic: true, execution: { context, preparedIn: thread } });
        },
        methods: (task, facts) => methodLocators(root, contracts[task.stage], task.track, facts, readLocal),
        check(task, operation, binding, content) {
          return executionCheck(() => state, next => { state = next; }, operation => operation())(
            { kind: 'result', operation, task: task.id, expectedRevision: state.revision, binding, content }, []);
        },
        attempt(operation) {
          const before = state;
          try {
            return operation();
          } catch (error) {
            state = before;
            throw error;
          }
        },
      };
      const output = nativeFlow({ get: () => state, apply, contracts, inspectContext, stages, semantic, factLookup, read: readLocal,
        nextPrompt: task => currentNextPrompt(task, state), verify: refs => assertCurrent(refs, observe(refs)) }, input);
      if (state !== original) write(state);
      return output;
    });
  }

  function recordNativeAnswer(submission) {
    requireThat(config.native, 'Native answer interpretation requires a native checkpoint');
    shape(submission, ['kind', 'operation', 'task', 'expectedRevision', 'binding', 'content'], [], 'Native answer');
    id(submission.operation, 'operation');
    id(submission.task, 'task');
    shape(submission.binding, ['thread', 'turn']);
    const { thread, turn } = submission.binding;
    id(thread, 'thread');
    id(turn, 'turn');
    shape(submission.content, ['request', 'message'], ['choice', 'disposition', 'rationale', 'roundAnswers'], 'Answer interpretation');
    const { request, message, ...meaning } = submission.content;
    id(request, 'pending question');
    id(message, 'native message');
    const fingerprint = digest(submission, 512);
    return singleWriter(() => {
      let state = read();
      const replay = receiptAt(state, submission.operation);
      if (replay) {
        requireThat(replay.answerSubmission === fingerprint, 'Conflicting replay');
        const { answerSubmission, ...receipt } = replay;
        return { receipt, replay: true };
      }
      requireThat(state.revision === submission.expectedRevision, 'Stale checkpoint revision');
      const task = taskAt(state, submission.task);
      const session = sessionAt(state, thread);
      const observed = session?.answerMessage;
      requireThat(task?.status === 'waiting_input' && task.gate.id === request && task.binding?.thread === thread
        && task.activity === 'idle' && !session?.closed && session?.turn === turn && observed?.open
        && observed.task === task.id && observed.request === request && observed.ref === message
        && observed.turn === turn && receiptAt(state, message)?.task === thread && receiptAt(state, message).nativeInput,
      'Answer interpretation requires the exact pending question and current native user message.');
      recheckPrepared(task);
      recheckProducers(state, task);
      const owner = { via: 'native-owner', source: config.native, actor: config.owner,
        wording: observed.wording, binding: submission.binding, message };
      const answer = eventFor(state, submission.operation, task.id, 'answer',
        { request, response: observed.wording, ...meaning });
      const at = new Date().toISOString();
      const apply = (event, channel) => transition(state, event, channel, contracts,
        observe(observationRefs(state, event, channel, contracts)), at);
      let recorded;
      try {
        recorded = apply(answer, owner);
      } catch (error) {
        if (error instanceof ExecutionHold && task.gate.methodStep) return error.disposition(task.scope);
        throw error;
      }
      state = recorded.state;
      if (task.gate.methodStep) delete state.sessions[thread].answerMessage;
      if (taskAt(state, task.id).status === 'running') {
        state = apply(eventFor(state, `answer-turn-${hash(submission.operation)}`, task.id, 'resume_turn',
          { previous: task.binding, turn }), { via: 'native-runtime', source: config.native, actor: 'codex' }).state;
      }
      receiptAt(state, submission.operation).answerSubmission = fingerprint;
      write(state);
      return { receipt: recorded.receipt, replay: false };
    });
  }

  const executionCheck = (read, write, singleWriter) => createExecutionCheck({ root, config: expected.config, contracts, runner, read, write, observe, readLocal,
      verifiedFile, artifactPath, singleWriter, eventFor, recheckPrepared, recheckResult, recheckProducers, checkEvidence(bytes) {
        const evidence = retainBytes(bytes, 'check');
        return { ...evidence, kind: 'evidence', revision: evidence.sha256 };
      }, retainReview(refs) {
        for (const ref of refs) {
          const bytes = readLocal(ref.path);
          requireThat(hash(bytes) === ref.sha256, 'Figma candidate evidence changed during retention');
          retainBytes(bytes, 'artifact');
        }
      } });

  return {
    read: () => completeState(read()),
    verifyActive: read,
    verifyHistory() {
      const active = read();
      const full = completeState(active);
      const retained = Object.values(full.tasks).filter(task => task.acceptance || task.inheritedApproval);
      for (const task of retained) acceptedSnapshots(full, task);
      return { revision: full.revision, activeReceipts: Object.keys(active.receipts).length,
        archivedReceipts: active.history?.through ?? 0, acceptedTasks: retained.length,
        tasks: Object.keys(full.tasks).length, sessions: Object.keys(full.sessions ?? {}).length };
    },
    recoverWriter,
    nativeHook,
    check(submission, ...args) {
      requireThat(!taskAt(read(), submission.task)?.semantic, 'Semantic results require observed semantic tool processing');
      return executionCheck(read, write, singleWriter)(submission, ...args);
    },
    next(taskId) {
      requireThat(expected.config.execution, 'Execution is disabled');
      id(taskId, 'task');
      const state = read();
      const task = taskAt(state, taskId);
      requireThat(task, 'Unknown pilot task');
      if (existsSync(lock)) return { status: 'blocked', code: 'reconcile_writer', task: taskId };
      if (['cancelled', 'declined'].includes(task.status)) return { status: task.status, task: taskId,
        ...(task.semantic && task.next?.destination === 'complete' && { destination: 'complete', launch: 'none' }) };
      const producer = staleProducer(state, task);
      if (producer || task.supersededBy) return { status: 'blocked', code: 'superseded_revision', task: taskId,
        producer: producer ?? task.id, action: 'Review the applicable accepted revision before preparing dependent work.' };
      const refs = taskArtifacts(task, state);
      const observed = observe(refs, true);
      const stale = refs.find(item => observed[item.path] !== item.sha256);
      if (stale) return { status: 'blocked', code: 'stale_input', evidence: stale, producer: artifactProducer(task, state, stale),
        action: 'Return to the owning producer and obtain authorization for revised inputs.' };
      if (task.status !== 'completed') {
        return { status: task.status, task: taskId,
          ...(task.status === 'running' && task.next && { feedback: task.next.destination }),
          ...(task.semantic && task.status === 'blocked' && task.next?.destination === 'blocked'
            && { destination: 'blocked', launch: 'none', reason: task.blocker }) };
      }
      try {
        recheckResult(state, task, observed);
      } catch (error) {
        if (error instanceof ExecutionHold) return error.disposition(task.scope);
        throw error;
      }
      const record = receiptAt(state, task.result).record;
      const result = record.body;
      const native = state.config.native ? nextPrompt(task, state) : {};
      const destination = task.next?.destination;
      if (destination === 'complete') return { status: 'completed', task: taskId, destination, launch: 'none' };
      if (task.semantic && task.stage === 'ux-definition') return { status: 'proposal', task: taskId, destination, ...native };
      if (contracts[task.stage].version === 2 || config.native && contracts[destination]?.version === 2) {
        return { status: 'proposal', task: taskId, destination, recommendedStage: destination,
          launch: 'separate_grant', handoff: task.next.handoff, inputs: result.outputs, decisions: result.decisionRefs,
          source: { task: taskId, result: task.result, ...(task.acceptance && { acceptance: task.acceptance.event }) },
          ...native };
      }
      if (destination !== 'ux-definition') {
        return { status: 'proposal', task: taskId, destination: task.next.destination, launch: 'separate_grant',
          handoff: task.next.handoff, inputs: result.outputs, decisions: result.decisionRefs, ...native };
      }
      const contract = contracts['ux-definition'];
      const input = result.outputs.find(item => item.kind === contract.input.kind);
      const assignment = { stage: contract.stage, objective: state.config.native ? result.handoff : 'Define UX using the accepted brief.',
        scope: task.scope, track: task.track, depth: task.depth, lane: task.lane, input, predecessor: taskId };
      const previous = successorTasks(state, taskId).find(item => item.predecessor === taskId
        && !item.supersededBy && !['declined', 'cancelled'].includes(item.status));
      if (previous) return { status: 'assigned', task: previous.id, destination: contract.stage,
        launch: previous.grant?.status ?? 'separate_grant' };
      return { status: 'ready', launch: 'separate_grant', destination: contract.stage,
        assignment, contract: contract.sha256, acceptance: task.acceptance.event, decisions: result.decisionRefs,
        proposal: digest({ version: 1, config: state.config, assignment, contract: contract.sha256,
          acceptance: task.acceptance, decisions: result.decisionRefs }), ...native };
    },
    prepare(request) {
      requireThat(expected.config.execution, 'Execution is disabled');
      shape(request, ['task', 'thread', 'intent', 'assignment'], [], 'Prepare request');
      id(request.task, 'task');
      return singleWriter(() => {
        const state = read();
        const bound = inspect(state, request.thread);
        const intake = inspect(state, request.thread, request.intent, bound && observe(taskArtifacts(bound, state), true));
        const { assignment } = request;
        const contract = Object.hasOwn(contracts, assignment?.stage) ? contracts[assignment.stage] : null;
        shape(assignment, ['stage', 'objective', 'scope', 'track', 'depth', 'input', 'lane'],
          ['predecessor', 'facts', ...(state.config.native ? ['revisit'] : []),
            ...(contract?.version === 2 ? ['mode', 'prerequisites'] : []),
            ...(state.config.native && contract?.stage === 'ux-definition' ? ['inputEvidence'] : [])]);
        const selected = sessionAt(state, request.thread)?.selection;
        if (selected && (selected.stage !== assignment.stage || (selected.task && selected.task !== (assignment.revisit ?? request.task))
          || (selected.scope && selected.scope !== assignment.scope))) {
          return { action: 'hold', stage: selected.stage, blocker: 'Preparation conflicts with the explicit user selection.' };
        }
        if (request.intent.kind === 'new_task' && (intake.action !== 'propose' || intake.stage !== assignment.stage)
          && selected?.stage !== assignment.stage) return intake;
        if (request.intent.kind === 'assigned' && request.intent.stage !== assignment.stage) return { action: 'clarify' };
        if (!['assigned', 'new_task'].includes(request.intent.kind)) return intake;
        requireThat(contract, 'Stage is outside the pilot workflow');
        if (request.intent.kind === 'new_task' && request.intent.entry === 'greenfield') {
          requireThat(assignment.track === 'greenfield', 'Greenfield intake requires the greenfield track');
        }
        const { facts, ...data } = assignment;
        if (config.semantic && semanticStage(data.stage)) data.semantic = true;
        if (selected?.objective) data.objective = selected.objective;
        if (Object.hasOwn(assignment, 'predecessor')) id(assignment.predecessor, 'producer');
        if (assignment.revisit !== undefined) {
          id(assignment.revisit, 'revisit');
          acceptedSnapshots(state, taskAt(state, assignment.revisit));
        }
        ref(assignment.input, contract.input?.kind);
        if (Object.hasOwn(assignment, 'inputEvidence')) ref(assignment.inputEvidence, 'evidence');
        if (contract.version === 2) {
          workflowReadiness(state, contract.releaseScopeVersion ? { ...data, facts: {} } : { ...data, facts }, contract);
          if (data.semantic && experienceStage(data.stage)) experienceBasis({ ...data, id: request.task }, path => readLocal(path).toString('utf8'), state);
          if (data.semantic && designStage(data.stage)) semanticDesignBasis(data, state, path => readLocal(path).toString('utf8'));
        }
        const producer = taskAt(state, assignment.predecessor);
        const dependencies = workflowProducers(assignment)
          .filter(id => taskAt(state, id) !== undefined).flatMap(id => taskArtifacts(taskAt(state, id), state));
        const refs = [...assignmentRefs(assignment), ...dependencies];
        const observed = observe(refs, true);
        const stale = refs.find(item => observed[item.path] !== item.sha256);
        if (stale) return { status: 'blocked', code: 'stale_input', scope: assignment.scope, evidence: stale,
          producer: producer?.id ?? null, action: 'Restore or obtain approval for the exact input.' };
        try {
          const context = preparedContext(root, contract, { ...assignment, facts, semantic: data.semantic, native: config.native }, readLocal);
          recheckProducers(state, assignment, observed);
          if (producer?.acceptance || contract.version === 2 && producer?.result) {
            data.execution = { context, source: { task: producer.id,
              ...(producer.acceptance && { acceptance: producer.acceptance.event }),
              result: producer.result, decisions: receiptAt(state, producer.result).record.body.decisionRefs,
              ...(config.native && { recommendedStage: producer.next.destination, selectedStage: assignment.stage }),
            } };
          } else data.execution = { context };
          const prior = taskAt(state, request.task);
          const preparedIn = prior ? prior.execution?.preparedIn
            : sessionAt(state, request.thread) && !sessionAt(state, request.thread).closed ? request.thread : null;
          if (preparedIn) data.execution.preparedIn = preparedIn;
          if (prior?.selectedOverride || (!prior && selected && producer?.next
            && producer.next.destination !== assignment.stage)) data.selectedOverride = true;
        } catch (error) {
          if (error instanceof ExecutionHold) return error.disposition(assignment.scope);
          throw error;
        }
        const event = eventFor(state, `prepare-${hash(request.task)}`, request.task, 'prepare', data);
        const prior = taskAt(state, request.task);
        if (prior) {
          requireThat(digest({ ...data, task: prior.id, config: state.config, contract: contract.sha256 }) === prior.prepared,
            'Task already exists with a different prepared binding');
          assertCurrent(taskArtifacts(prior, state), observe(taskArtifacts(prior, state), true));
          return { ...prepareView(prior, contract, recoveryLimit(config, contract)),
            ...(config.native && { ownerAction: ownerGate(prior, state.revision), ownerPrompt: ownerPrompt(prior) }) };
        }
        commit(state, event, { via: 'agent' }, observationRefs(state, event, { via: 'agent' }, contracts));
        const prepared = read();
        const task = taskAt(prepared, request.task);
        return { ...prepareView(task, contract, recoveryLimit(config, contract)),
          ...(config.native && { ownerAction: ownerGate(task, prepared.revision), ownerPrompt: ownerPrompt(task) }) };
      });
    },
    methods(taskId, binding, facts) {
      requireThat(expected.config.execution, 'Execution is disabled');
      id(taskId, 'task');
      const resolve = () => {
        const state = read();
        const task = taskAt(state, taskId);
        requireThat(!task?.semantic, 'Semantic facts require observed semantic tool processing');
        requireThat(task?.status === 'running' && task.activity === 'active'
          && digest(task.binding) === digest(binding), 'Current authorized task and turn required');
        requireThat(!staleProducer(state, task), 'Accepted upstream revision was superseded');
        const refs = taskArtifacts(task, state);
        assertCurrent(refs, observe(refs, true));
        try {
          recheckPrepared(task);
          const current = task.nativeFacts ?? task.execution.context.facts;
          const contract = contracts[task.stage];
          if (contract.version === 2) workflowReadiness(state, task, contract);
          if (config.native) methodFacts(facts, true, contract);
          if (contract.releaseScopeVersion) {
            const bound = task.execution.context.facts;
            const conflict = [...contract.facts, 'nodeCheck']
              .find(key => Object.hasOwn(facts, key) && facts[key] !== bound[key]);
            if (conflict) return { status: 'blocked', code: 'release_scope_conflict', scope: task.scope, evidence: conflict,
              action: 'Use the approved scope requirements, or obtain approval for a new work-scope revision.' };
          }
          const selected = methodFacts(config.native ? { ...current, ...facts } : facts, config.native, contract);
          if (contract.version === 2) requireProfile(task, contract, selected);
          let revision = state.revision;
          let methods;
          let held;
          try {
            methods = methodLocators(root, contracts[task.stage], task.track, selected, readLocal);
          } catch (error) {
            if (!(error instanceof ExecutionHold)) throw error;
            held = error;
            methods = [];
          }
          if (config.native && digest(selected) !== digest(current)) {
            const event = eventFor(state, `facts-${digest([taskId, state.revision, selected])}`, taskId,
              'native_facts', { binding, facts: selected, methods });
            const { receipt } = commit(state, event, { via: 'agent' }, []);
            revision = receipt.revision;
          }
          if (held) return held.disposition(task.scope);
          return { status: 'ready', methods, ...(config.native && { facts: selected, revision }) };
        } catch (error) {
          if (error instanceof ExecutionHold) return error.disposition(task.scope);
          throw error;
        }
      };
      if (config.native) return singleWriter(resolve);
      requireThat(!existsSync(lock), 'Current authorized task and turn required');
      return resolve();
    },
    nativeStatus({ task: taskId, thread }) {
      requireThat(config.native && !existsSync(lock), 'Native status requires a readable native checkpoint');
      requireThat(Boolean(taskId) !== Boolean(thread), 'Select one task or thread');
      id(taskId ?? thread, 'status reference');
      const state = read();
      const task = taskId ? taskAt(state, taskId) : inspect(state, thread);
      const session = sessionAt(state, task?.binding?.thread ?? thread);
      const sessionView = session ? { closed: session.closed ?? 'unknown',
        transcriptAvailable: session.transcriptAvailable ?? 'unknown',
        transcriptCoverage: session.transcriptPath ? 'locator_only' : 'missing_locator',
        continuityHold: session.hold ?? null,
        ...(session.transcriptPath && { transcriptPath: session.transcriptPath }) } : null;
      if (!task) return { status: 'unbound', revision: state.revision, selection: session?.selection ?? null,
        ...(sessionView && { session: sessionView }) };
      const producer = staleProducer(state, task);
      const refs = taskArtifacts(task, state);
      const methodDecision = task.gate?.methodStep ? receiptAt(state, task.gate.id) : undefined;
      if (methodDecision) refs.push(...methodDecision.record.body.sources);
      const observed = observe(refs, true);
      let checkHold;
      if (!producer && !task.supersededBy && task.status === 'waiting_acceptance') {
        try {
          recheckResult(state, task, observed);
        } catch (error) {
          if (!(error instanceof ExecutionHold)) throw error;
          checkHold = error;
        }
      }
      const stale = producer || task.supersededBy || checkHold || refs.some(ref => observed[ref.path] !== ref.sha256);
      const awaitingDisplay = methodDecision && !shownMethodQuestion(state, task, methodDecision);
      const childPending = pendingChildren(state, task);
      const canReconcile = session?.hold && !session.closed && !childPending
        && !['completed', 'declined', 'cancelled'].includes(task.status);
      return { task: task.id, stage: task.stage, status: task.status, activity: task.activity, revision: state.revision,
        binding: task.binding,
        blocker: checkHold?.message ?? (stale ? 'Current accepted inputs or artifacts require reconciliation.'
          : awaitingDisplay ? 'Display the exact recorded Grilling question before accepting an owner answer.' : task.blocker),
        ...(checkHold && { checkHold: checkHold.disposition(task.scope),
          ...(checkHold.code !== 'stale_contract' && !task.gate.review && !childPending && !session?.closed && !session?.hold
            && { revisionAction: `revise: ${task.id} ${state.revision} ${task.gate.target}\n<revision feedback>` }) }),
        ...(task.gate?.review && { review: task.gate.review, reviewTarget: task.gate.target,
          reviewCurrent: task.gate.current, reviewRevisedFrom: task.gate.revisedFrom ?? null }),
        ownerAction: childPending || session?.closed ? null : canReconcile
          ? `reconcile: ${task.id} ${state.revision} ${task.binding.turn}`
          : session?.hold || methodDecision ? null : stale ? (task.gate?.review && !producer && !task.supersededBy
            ? `review: ${task.id} ${state.revision} ${task.gate.target}` : null)
            : ownerGate(task, state.revision, receiptAt(state, task.result)?.record?.body),
        ownerPrompt: stale || childPending || session?.hold || session?.closed ? null : ownerPrompt(task),
        childPending, children: taskChildren(state, task).map(([id, child]) => ({
          id, startObserved: Boolean(child.start), stopObserved: Boolean(child.stop),
          parent: child.parent ?? null, disposition: child.assignment?.disposition ?? 'unknown',
        })),
        producer, supersededBy: task.supersededBy ?? null,
        session: task.binding ? sessionView ?? { closed: 'unknown', transcriptAvailable: 'unknown' } : null };
    },
    acceptedArtifacts(taskId) {
      requireThat(config.native, 'Artifact snapshots require a native checkpoint');
      id(taskId, 'task');
      const state = read();
      return acceptedSnapshots(state, taskAt(state, taskId));
    },
    inspect(thread, intent) {
      const state = read();
      const task = inspect(state, thread);
      if (intent === undefined) return task;
      if (existsSync(lock)) {
        return { task: task?.id ?? null, status: task?.status ?? null, action: 'hold',
          blocker: 'Checkpoint writer is busy or interrupted; verify ownership' };
      }
      return inspect(state, thread, intent, task ? observe(taskArtifacts(task, state), Boolean(state.config.recording)) : {});
    },
    apply: (event, channel) => apply(event, channel),
    record(submission) {
      if (submission?.kind === 'answer') return recordNativeAnswer(submission);
      return apply(recordingEvent(expected.config, submission), { via: 'agent' }, true);
    },
    renderRecord(taskId, options = {}) {
      id(taskId, 'task');
      shape(options, [], ['after', 'limit'], 'Work record page');
      const { after = 0, limit = 8 } = options;
      requireThat(Number.isSafeInteger(after) && after >= 0 && Number.isInteger(limit)
        && limit >= 1 && limit <= 8, 'Invalid work record page');
      const state = read();
      requireThat(taskAt(state, taskId) !== undefined, 'Unknown pilot task');
      const rows = taskReceipts(state, taskId, after).filter(row => row.task === taskId
        && ['decision', 'result'].includes(row.record?.kind))
        .sort((left, right) => left.revision - right.revision);
      const page = rows.slice(0, limit);
      const remainder = rows.length > limit ? page.at(-1).revision : null;
      const task = taskAt(state, taskId);
      const predecessorRefs = task.predecessor ? taskArtifacts(taskAt(state, task.predecessor), state) : [];
      return renderRecord(state, task, page, remainder, (refs, resultId) => {
        if (config.execution && resultId !== undefined) {
          if (resultId !== task.result || staleProducer(state, task) || task.supersededBy) return false;
          try {
            recheckResult(state, task);
          } catch (error) {
            if (error instanceof ExecutionHold) return false;
            throw error;
          }
        }
        const dependencies = [...refs, ...predecessorRefs];
        const observed = observe(dependencies, true);
        return dependencies.every(item => observed[item.path] === item.sha256);
      });
    },
    initialize() {
      mkdirSync(folder, { mode: 0o700 });
      flushDirectory(dirname(folder));
      singleWriter(() => write(expected));
    },
  };
}

export function initializeCheckpoint(root, config, options) {
  const { initialize, ...store } = storeAt(root, config, options);
  initialize();
  return store;
}

export function openCheckpoint(root, config, options) {
  const { initialize, ...store } = storeAt(root, config, options);
  store.verifyActive();
  return store;
}

export function openNativeCheckpoint(root, options = {}) {
  directory(root);
  const { config } = readEnvelope(join(options.privateRoot ?? root, CHECKPOINT_DIRECTORY));
  requireThat(config?.native, 'Project has no native pilot checkpoint');
  return openCheckpoint(root, config, options);
}
