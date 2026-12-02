import { canRollover, receiptAt, sessionAt, taskAt, outputTasks } from './checkpoint-history.mjs';
import { ExecutionHold, methodLocators } from './execution.mjs';
import { assertCurrent, resultCheck, resultRoute } from './results.mjs';
import { observationFiles, recordedResult } from './record-evidence.mjs';
import { checkIdentity, checkRunner, prepareCheckRunner, readRunner } from './runner.mjs';
import { engineeringMethodCoverage, domainModelCoverage, grillingCoverage, supportsGrilling, validateGrillingReport, observedProcedure } from './native-methods.mjs';
import { recordingEvent } from './records.mjs';
import { artifactProducer, observationRefs, recoveryLimit, staleProducer, taskArtifacts, transition } from './state.mjs';
import { workflowReadiness } from './workflow-bindings.mjs';
import { digest, hash, id, requireThat, shape } from './validation.mjs';

// The checkpoint supplies local readback, locking and atomic publication for the whole check.
export function createExecutionCheck({ root, config, contracts, runner, read, write, observe, readLocal,
  verifiedFile, artifactPath, singleWriter, eventFor, recheckPrepared, recheckResult, recheckProducers, checkEvidence, retainReview }) {
  return function checkSubmission(submission, methods, channel) {
    requireThat(config.execution, 'Execution is disabled');
    const record = recordingEvent(config, submission);
    requireThat(record.type === 'record_result', 'Expected a result submission');
    if (config.native) {
      requireThat(channel === undefined && methods.length === 0, 'Native check does not accept fixture authority or method observations');
      channel = { via: 'native-check', source: 'pinned-node-runner', actor: 'codex' };
    } else {
      requireThat(config.mode === 'fixture' && channel?.via === 'fixture-runtime',
        'Stage 04 checks require the offline fixture-runtime controlling channel');
      shape(channel, ['via', 'fixture', 'source', 'actor']);
      id(channel.actor, 'fixture actor');
      requireThat(channel.fixture === config.fixture && channel.source === 'offline-driver', 'Wrong fixture or source');
    }
    id(record.id, 'operation');
    id(record.task, 'task');
    const fingerprint = digest({ submission, methods, channel }, 512);
    requireThat(Buffer.byteLength(JSON.stringify(submission)) <= 20 * 1024, 'Result exceeds check submission limit');
    return singleWriter(() => {
      let state = read();
      const task = taskAt(state, record.task);
      const session = config.native && sessionAt(state, task?.binding?.thread);
      if (session?.closed || session?.hold && session.hold !== 'unconfirmed_turn_end') return { status: 'blocked', code: 'reconcile_turn', remaining: 0,
        action: 'Reconcile the exact native turn before checking or reusing a result.' };
      const producer = task && (task.supersededBy ? task.id : staleProducer(state, task));
      if (producer) return { status: 'blocked', code: 'superseded_revision', producer, remaining: 0,
        action: 'Review the applicable accepted input before continuing.' };
      const replay = receiptAt(state, record.id);
      if (replay) {
        requireThat(replay.executionCheck?.fingerprint === fingerprint, 'Conflicting replay');
        const result = replay.record?.body;
        const feedback = result?.outcome === 'route' && !result.review
          && contracts[task.stage]?.routes.some(route => route.code === result.routes[0] && route.handoff === 'same_stage_feedback');
        if (!feedback && replay.record?.kind === 'result' && (config.native || replay.executionCheck.result.check?.exitCode === 0)) {
          if (task.result !== record.id) return { status: 'blocked', code: 'superseded_check', scope: task.scope,
            action: 'Use the current result or submit a fresh check in an authorized turn.', remaining: 0 };
          try {
            recheckResult(state, task);
          } catch (error) {
            if (error instanceof ExecutionHold) return { ...error.disposition(task.scope), remaining: 0 };
            throw error;
          }
        }
        return { ...replay.executionCheck.result, replay: true };
      }
      requireThat(state.revision === record.expectedRevision, 'Stale checkpoint revision');
      requireThat(task?.binding && digest(task.binding) === digest(record.data.binding), 'Current authorized task and turn required');
      if (['waiting_input', 'waiting_acceptance'].includes(task.status)) {
        return { status: task.status, code: 'approval_wait', scope: task.scope, remaining: 0,
          action: 'Wait for the bound owner action.' };
      }
      requireThat(task.status === 'running' && task.activity === 'active', 'Current authorized task and turn required');
      requireThat(canRollover(state) || state.revision <= 4094, 'Checkpoint event limit reached');
      const contract = contracts[task.stage];
      if (contract?.sha256 !== task.contract) return { status: 'blocked', code: 'stale_contract', scope: task.scope,
        evidence: task.stage, action: 'Prepare and launch under the current contract.', remaining: 0 };
      const at = new Date().toISOString();
      const { content, binding } = record.data;
      let observation, checked, methodBindings, identity;
      function publish(event, transitionChannel, describe) {
        const next = transition(state, event, transitionChannel, contracts,
          observe(observationRefs(state, event, transitionChannel, contracts)), at);
        const result = { ...describe(taskAt(next.state, task.id)), revision: next.state.revision };
        if (next.receipt.record) Object.assign(result, {
          record: next.receipt.record.id, source: canRollover(state) ? `checkpoint-receipt:${event.id}`
            : `.das-pilot/checkpoint.json#/state/receipts/${event.id}/record`,
        });
        next.receipt.executionCheck = { fingerprint, result, ...(methodBindings && { methodBindings }), ...(identity && { identity }) };
        write(next.state);
        return { ...result, replay: false };
      }
      function failure(code, evidence, action, reason, correctable) {
        const data = { code, evidence, action, reason, correctable, fingerprint: digest({ code, reason,
          target: code === 'objective_check_failed' ? content.outputs : null }) };
        return publish(eventFor(state, record.id, task.id, 'execution_failed', { binding, failure: data }), channel, updated => {
          const retry = updated.status === 'recovering';
          return { status: updated.status, code, scope: task.scope, evidence,
            action: correctable && !retry ? 'Stop correction and return to the owner.' : action,
            remaining: retry ? recoveryLimit(config, contract) - updated.attempts : 0,
            ...(checked && { check: checked }) };
        });
      }
      const dependencies = taskArtifacts(task, state);
      const observed = observe(dependencies, true);
      const stale = dependencies.find(item => observed[item.path] !== item.sha256);
      if (stale) return { status: 'blocked', code: 'stale_input', scope: task.scope,
        evidence: stale, producer: artifactProducer(task, state, stale),
        action: 'Return to the owning producer and obtain authorization for revised inputs.', remaining: 0 };
      let validated;
      try {
        requireThat(!Object.hasOwn(content, 'observation'), 'Check evidence is supplied by the controlling driver');
        validated = recordedResult(state, task, record.data, contract, true);
        if (config.native && contract.version === 1 && content.outcome === 'ready') {
          const known = task.nativeFacts ?? task.execution.context.facts;
          if (known.nativeRequired) return { status: 'blocked', code: 'denied_capability', scope: task.scope, remaining: 0,
            action: 'Use an authorized client with the required native method capability.' };
          if (['materialDecision', 'materialDomainChange'].some(key => typeof content.facts?.[key] !== 'boolean'
            || (typeof known[key] === 'boolean' && content.facts[key] !== known[key]))) {
            return { status: 'blocked', code: 'method_facts_unresolved', scope: task.scope, remaining: 0,
              action: 'Resolve or reconcile the required method facts with pilot methods before claiming readiness.' };
          }
        }
        if (contract.version === 2 && content.facts?.nativeRequired === true) {
          return { status: 'blocked', code: 'denied_capability', scope: task.scope, remaining: 0,
            action: 'Use an authorized client with the required native method capability.' };
        }
        if (contract.version === 2) workflowReadiness(state, task, contract);
        const route = resultRoute(validated.result, task, contract);
        if (content.review) {
          requireThat(route.destination !== 'blocked', 'Blocked result cannot offer a candidate for approval');
          requireThat(!task.reviewRefresh || content.review.capturedAt > task.reviewRefresh.at,
            'Figma readback must be captured after the owner requested it');
          requireThat(Date.parse(content.review.capturedAt) <= Date.parse(at), 'Figma readback capture time is in the future');
        }
        observation = { binding, target: digest(content), environment: config.native ? 'native-local-check' : 'stage-04-local', methods, checks: [] };
        observationFiles(observation, contract);
        if (config.native) {
          requireThat(content.outputs.every(output => !outputTasks(state, output.path).some(item => {
            const approval = item.acceptance ?? item.inheritedApproval;
            return approval && receiptAt(state, approval.result).record.body.outputs.some(artifact => artifact.path === output.path);
          })), 'Use distinct draft paths to preserve accepted artifact bytes');
        }
        requireThat(validated.refs.every(item => !item.path.startsWith('.das-pilot/')),
          'Submitted references cannot point to checkpoint-controlled evidence');
        requireThat(!(content.outcome === 'ready' || content.review) || content.evidence.length < 12, 'Leave room for scoped check evidence');
      } catch (error) {
        if (error instanceof ExecutionHold) return { ...error.disposition(task.scope), remaining: 0 };
        if (/unknown workflow fact|conflicting fact|fresh scoped readback|reviewable Figma candidate|Figma readback|scoped Figma design/.test(error.message)) {
          return { status: 'blocked', code: 'workflow_evidence_held', scope: task.scope,
            evidence: error.message, action: 'Resolve the required facts or capture current scoped review evidence.', remaining: 0 };
        }
        if (/Missing method evidence/.test(error.message)) {
          return { status: 'blocked', code: 'missing_method_evidence', scope: task.scope,
            evidence: error.message, action: 'Obtain genuine coverage for the required method.', remaining: 0 };
        }
        return failure('invalid_result', error.message, 'Correct the result in this task.', error.message, true);
      }
      try {
        recheckPrepared(task);
        recheckProducers(state, task, observed);
        const locators = methodLocators(root, contract, task.track, content.facts, readLocal);
        methodBindings = locators;
        if (config.native && (content.outcome === 'ready' || content.review) && (locators.length || Object.keys(content.methods).length)) {
          const supported = locators.every(locator => locator.id === 'grilling' && supportsGrilling(task)
            || locator.id === 'domain-modeling' && task.semantic && ['ux-definition', 'engineering-contracts'].includes(task.stage)
            || observedProcedure(task, locator.id));
          if (supported && locators.length === Object.keys(content.methods).length
            && locators.every(locator => content.methods[locator.id])) {
            observation.methods = locators.map(locator => {
              if (locator.id === 'domain-modeling') return domainModelCoverage(state, task, locator, content.methods[locator.id]);
              if (locator.id !== 'grilling') return engineeringMethodCoverage(state, task, locator, content.methods[locator.id]);
              const coverage = grillingCoverage(state, task, content, locator);
              let bytes;
              try {
                bytes = readLocal(coverage.output.path);
              } catch {
                throw new ExecutionHold('native_method_output_mismatch', coverage.output,
                  'Restore the exact confirmed method report or obtain a new confirmation.', 'The confirmed Grilling report cannot be read');
              }
              const confirmation = task.semantic && receiptAt(state, coverage.native.finalDecision).record.body.question;
              validateGrillingReport(bytes, coverage, confirmation || undefined);
              return coverage;
            });
          } else {
            const tdd = locators.some(item => item.id === 'tdd');
            const open = tdd && content.facts.openTddSeam === true;
            return { status: 'blocked', scope: task.scope, remaining: 0, evidence: locators.map(item => item.id),
              code: open ? 'native_nested_skill_unobserved' : tdd ? 'native_tdd_execution_unobserved' : 'native_method_evidence_held',
              action: open ? 'Use a client that can invoke and observe the required nested Codebase Design skill.'
                : tdd ? 'Obtain independently observed seam confirmation and the intended Red and Green executions on exact slice revisions.'
                  : 'Obtain independently observed method coverage before acceptance.' };
          }
        }
        if (!config.native && (content.outcome === 'ready' || content.review) && !locators.every(locator => {
          const coverage = methods.find(item => item.method === locator.id);
          return coverage && ['invoked', 'reused'].includes(coverage.activation) && coverage.read === 'complete'
            && (coverage.companions === 'complete' || (!locator.companions.length && coverage.companions === 'inapplicable'))
            && digest(coverage.output) === digest(content.methods[locator.id]);
        })) return { status: 'blocked', code: 'missing_method_evidence', scope: task.scope,
          evidence: locators.map(item => item.id), action: 'Obtain genuine coverage for the required method.', remaining: 0 };
        requireThat(methods.every(item => content.methods[item.method]
          && digest(content.methods[item.method]) === digest(item.output)), 'Method observation does not match result evidence');
        const currentRefs = observe(validated.refs, true);
        if (content.review && currentRefs[content.review.snapshot.path] !== content.review.snapshot.sha256) {
          return { status: 'blocked', code: 'workflow_evidence_held', scope: task.scope,
            evidence: content.review.snapshot, action: 'Capture the current scoped Figma evidence.', remaining: 0 };
        }
        assertCurrent(validated.refs, currentRefs);
        if (content.outcome === 'ready' || content.review) {
          const refs = [...dependencies, ...validated.refs];
          const tool = resultCheck(contract, content.facts, task);
          let runnerBinding;
          if (tool === 'node-test') {
            const preparedRunner = prepareCheckRunner(root, runner, state.config.execution.runner,
              verifiedFile, task, contract, content.outputs, artifactPath, content.runnableFiles);
            const run = checkRunner(refs, preparedRunner);
            readRunner(root, runner, state.config.execution.runner, verifiedFile);
            const after = observe(refs, true);
            assertCurrent(refs, after);
            recheckProducers(state, task, after);
            checked = { tool, exitCode: run.exitCode, output: checkEvidence(run.bytes) };
            runnerBinding = preparedRunner.identity;
          } else {
            const captured = Buffer.from(JSON.stringify({ check: 'local exact-byte readback', refs: validated.refs }));
            checked = { tool, exitCode: 0, output: checkEvidence(captured) };
          }
          identity = checkIdentity(root, task, state, tool, refs, content.outputs, runnerBinding);
          if (content.review) retainReview([content.review.snapshot, ...content.outputs]);
          else if (task.stage === 'prepare-design' && content.outcome === 'ready') retainReview(content.outputs);
        }
      } catch (error) {
        methodBindings = undefined;
        if (error instanceof ExecutionHold) {
          if (error.code === 'runner_interrupted') return failure(error.code, error.evidence, error.action, error.message, false);
          return { ...error.disposition(task.scope), remaining: 0 };
        }
        return failure('invalid_evidence', error.message, 'Restore or correct the exact artifact and evidence references.',
          error.message, true);
      }
      if (checked?.exitCode !== undefined && checked.exitCode !== 0) {
        return failure('objective_check_failed', checked.output, 'Correct the artifact and rerun the scoped check.',
          'Scoped Node test failed', true);
      }
      const resultContent = { ...content };
      if (checked) {
        resultContent.evidence = [...content.evidence, checked.output];
        observation = { ...observation, checks: [checked], target: digest(resultContent) };
      }
      if (checked || methods.length) {
        const observationId = `check-${hash(record.id)}`;
        resultContent.observation = observationId;
        const event = eventFor(state, observationId, task.id, config.native ? 'native_check_observe' : 'fixture_observe', observation);
        const refs = observationRefs(state, event, channel, contracts);
        state = transition(state, event, channel, contracts, observe(refs), at).state;
      }
      return publish(eventFor(state, record.id, task.id, 'record_result', { binding, content: resultContent }),
        { via: 'agent' }, updated => ({ status: updated.status, task: task.id,
          ...(updated.gate?.kind === 'release_authority' && { code: 'release_authority_required',
            material: updated.gate.material, action: 'Use pilot native-status for the exact owner handoff or delivery action.' }),
          check: checked ?? { tool: 'node-test', status: 'inapplicable' },
          ...(updated.gate?.review && { review: updated.gate.review, target: updated.gate.target,
            current: updated.gate.current, revisedFrom: updated.gate.revisedFrom ?? null }) }));
    });
  };
}
