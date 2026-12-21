/**
 * Proposal store + service lifecycle tests (temp directory).
 */

import { mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ProposalService } from '../../src/plugin/proposal-service.js';
import { FlowRevisionConflictError } from '../../src/runtime/errors.js';
import type { FlowAdapter, UpdateFlowParams } from '../../src/runtime/types.js';
import { AuditLog } from '../../src/storage/audit-log.js';
import { ensureAiAccessDirs, resolveAiAccessPaths } from '../../src/storage/paths.js';
import { ProposalConcurrentApproveError, ProposalStore } from '../../src/storage/proposals.js';

describe('ProposalStore + ProposalService', () => {
  let root: string;
  let store: ProposalStore;
  let audit: AuditLog;
  let updateFlow: ReturnType<
    typeof vi.fn<(params: UpdateFlowParams) => Promise<{ flowId: string; rev: string }>>
  >;
  let adapter: FlowAdapter;
  let service: ProposalService;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'ai-access-'));
    const paths = resolveAiAccessPaths(root);
    ensureAiAccessDirs(paths);
    store = new ProposalStore(paths, { randomId: () => 'abc' });
    audit = new AuditLog(paths);
    updateFlow = vi.fn(() => Promise.resolve({ flowId: 'tab-1', rev: 'rev-2' }));
    adapter = {
      kind: 'red',
      getFlows: () =>
        Promise.resolve({
          rev: 'rev-1',
          flows: [
            { id: 'tab-1', type: 'tab', label: 'Old' },
            { id: 'n1', type: 'inject', z: 'tab-1' },
          ],
        }),
      getFlow: () =>
        Promise.resolve({ rev: 'rev-1', flow: { id: 'tab-1', type: 'tab', nodes: [] } }),
      updateFlow,
    };
    service = new ProposalService(store, audit, adapter, () => 'nodes');
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  function createPending() {
    return store.create({
      type: 'replace_flow',
      expectedRev: 'rev-1',
      payload: {
        flowId: 'tab-1',
        flow: { label: 'Main', nodes: [{ id: 'n1', type: 'inject' }] },
      },
      baseFlow: { id: 'tab-1', type: 'tab', label: 'Old', nodes: [{ id: 'n1', type: 'inject' }] },
      title: 'Edit n1 (inject)',
      createdBy: { kind: 'access-link', linkId: 'link-1', label: 'bot' },
    });
  }

  it.each(['approved', 'rejected', 'failed', 'withdrawn', 'expired', 'superseded'] as const)(
    'persists the supplied %s close snapshot across store reloads',
    status => {
      const p = createPending();
      const tab = {
        id: 'tab-1',
        type: 'tab',
        nodes: [{ id: 'n1', type: 'inject', x: 42, y: 80 }],
        configs: [{ id: 'c1', type: 'config' }],
      };
      if (status === 'approved') store.markApproved(p.id, { kind: 'admin' }, 'rev-2', tab);
      else if (status === 'rejected') store.markRejected(p.id, { kind: 'admin' }, 'no', tab);
      else if (status === 'failed') store.markFailed(p.id, { kind: 'admin' }, 'failed', tab);
      else if (status === 'withdrawn')
        store.markWithdrawn(p.id, { kind: 'admin' }, 'withdrawn', tab);
      else store.markClosed(p.id, status, 'closed', undefined, tab);
      expect(new ProposalStore(resolveAiAccessPaths(root)).get(p.id).closedFlow).toEqual(tab);
    }
  );

  it.each(['approved', 'rejected', 'failed', 'withdrawn', 'expired', 'superseded'] as const)(
    'uses the stored base when %s closes without a live snapshot',
    status => {
      const p = createPending();
      if (status === 'approved') store.markApproved(p.id, { kind: 'admin' }, 'rev-2');
      else if (status === 'rejected') store.markRejected(p.id, undefined, 'no');
      else if (status === 'failed') store.markFailed(p.id, undefined, 'failed');
      else if (status === 'withdrawn') store.markWithdrawn(p.id, { kind: 'admin' }, 'withdrawn');
      else store.markClosed(p.id, status, 'closed');
      const client1 = new ProposalStore(resolveAiAccessPaths(root)).get(p.id);
      const client2 = new ProposalStore(resolveAiAccessPaths(root)).get(p.id);
      expect(client1.closedFlow).toEqual(p.baseFlow);
      expect(client2.closedFlow).toEqual(client1.closedFlow);
    }
  );

  it('uses the latest observed live tab when closure cannot capture the runtime', () => {
    const p = createPending();
    const live = {
      id: 'tab-1',
      type: 'tab',
      label: 'Later',
      nodes: [{ id: 'n1', type: 'inject', x: 42, password: 'secret-value' }],
    };
    store.recordRebase(
      p.id,
      {
        rev: 'rev-2',
        state: 'merged',
        conflicts: [],
        liveChangedCount: 1,
        checkedAt: new Date().toISOString(),
      },
      live
    );
    const closed = store.markRejected(p.id, { kind: 'admin' }, 'no');
    expect(closed.closedFlow?.label).toBe('Later');
    expect(closed.closedFlow?.nodes?.[0]).toMatchObject({ id: 'n1', x: 42 });
    expect(JSON.stringify(closed.closedFlow)).not.toContain('secret-value');
    expect(new ProposalStore(resolveAiAccessPaths(root)).get(p.id).closedFlow).toEqual(
      closed.closedFlow
    );
  });

  it('normalizes a stored conflict row to live pending plus conflict metadata and accepts both filters', () => {
    const p = createPending();
    const path = join(resolveAiAccessPaths(root).proposals, p.id + '.json');
    writeFileSync(path, JSON.stringify({ ...p, status: 'conflict' }));
    expect(store.get(p.id)).toMatchObject({ status: 'pending', rebase: { state: 'conflict' } });
    expect(store.list({ status: 'pending' }).map(p => p.id)).toEqual([p.id]);
    expect(store.list({ status: 'conflict' }).map(p => p.id)).toEqual([p.id]);
    expect(store.beginApprove(p.id).status).toBe('pending');
    store.releaseLock(p.id);
    expect(store.markWithdrawn(p.id, { kind: 'admin' }, 'Stop').status).toBe('withdrawn');
    expect(JSON.parse(readFileSync(path, 'utf8')).status).toBe('withdrawn');
  });

  it.each(['withdrawn', 'rejected', 'expired', 'superseded', 'failed'] as const)(
    'retains unknown deploy blocks when %s',
    status => {
      const p = createPending();
      store.recordDeployPending(p.id, {
        mergedHash: 'a'.repeat(64),
        reason: 'Unknown',
        queueReleased: true,
      });
      if (status === 'withdrawn') store.markWithdrawn(p.id, { kind: 'admin' }, 'Stop');
      else if (status === 'rejected') store.markRejected(p.id, { kind: 'admin' }, 'Stop');
      else if (status === 'failed') store.markFailed(p.id, { kind: 'admin' }, 'Stop');
      else store.markClosed(p.id, status, 'TTL');
      expect(store.get(p.id).deployPending?.queueReleased).toBe(true);
      expect(
        new ProposalStore(resolveAiAccessPaths(root)).get(p.id).deployPending?.queueReleased
      ).toBe(true);
    }
  );

  it.each([undefined, 'previous-boot'])('ignores unknown deploy flags from boot %s', bootId => {
    const p = createPending();
    store.recordDeployPending(p.id, {
      mergedHash: 'a'.repeat(64),
      reason: 'Unknown',
      queueReleased: true,
    });
    const file = join(resolveAiAccessPaths(root).proposals, p.id + '.json');
    const raw = JSON.parse(readFileSync(file, 'utf8'));
    raw.deployPending.bootId = bootId;
    writeFileSync(file, JSON.stringify(raw));
    expect(new ProposalStore(resolveAiAccessPaths(root)).get(p.id).deployPending).toBeUndefined();
  });

  it('beginApprove preserves the pending attempt token on retry', () => {
    const p = createPending();
    store.recordDeployPending(p.id, {
      mergedHash: 'abc12345',
      attemptId: 'original',
      reason: 'Unknown',
    });
    expect(store.beginApprove(p.id).deployPending?.attemptId).toBe('original');
    expect(store.get(p.id).deployPending?.attemptId).toBe('original');
    store.releaseLock(p.id);
  });

  it('persists proposals as JSON and lists them', () => {
    const created = createPending();
    expect(store.get(created.id).status).toBe('pending');
    expect(store.get(created.id).baseFlow).toMatchObject({ label: 'Old' });
    expect(store.list()).toHaveLength(1);
    expect(store.list({ linkId: 'other' })).toHaveLength(0);
    expect(store.list({ status: 'pending' })).toHaveLength(1);
    expect(store.list({ status: 'approved' })).toHaveLength(0);
    expect(store.list({ flowId: 'tab-1' })).toHaveLength(1);
    expect(store.list({ flowId: 'other-tab' })).toHaveLength(0);
  });

  it('keeps acknowledgement on body replacement until each overridden field matches base', () => {
    const created = createPending();
    const baseFlow = {
      id: 'tab-1',
      env: [{ name: 'MODE', value: 'live' }],
      nodes: [{ id: 'n1', type: 'inject', credentials: { token: 'live' }, name: 'live' }],
      configs: [{ id: 'cfg', type: 'config', name: 'live' }],
    };
    const flow = {
      ...baseFlow,
      env: [{ name: 'MODE', value: 'AI' }],
      nodes: [{ id: 'n1', type: 'inject', credentials: { token: 'AI' }, name: 'AI' }],
      configs: [{ id: 'cfg', type: 'config', name: 'AI' }],
    };
    const overrides = [
      { nodeId: 'tab-1', fields: ['env["MODE"].value'] },
      { nodeId: 'n1', fields: ['credentials.token', 'name'] },
      { nodeId: 'cfg', fields: [''] },
    ];
    store.updateBody(created.id, { baseFlow, flow, aiConflictOverrides: overrides });
    expect(store.updateBody(created.id, { baseFlow, flow }).aiConflictOverrides).toEqual(overrides);

    flow.nodes[0]!.credentials.token = 'live';
    expect(store.updateBody(created.id, { baseFlow, flow }).aiConflictOverrides).toEqual([
      overrides[0],
      { nodeId: 'n1', fields: ['name'] },
      overrides[2],
    ]);
    expect(
      store.updateBody(created.id, { baseFlow, flow: baseFlow }).aiConflictOverrides
    ).toBeUndefined();
  });

  it('allows explicit override restoration or clearing for conflict choices and undo', () => {
    const created = createPending();
    const update = { baseFlow: created.baseFlow!, flow: created.payload.flow };
    store.updateBody(created.id, {
      ...update,
      aiConflictOverrides: [{ nodeId: 'tab-1', fields: ['label'] }],
    });
    expect(
      store.updateBody(created.id, { ...update, aiConflictOverrides: [] }).aiConflictOverrides
    ).toBeUndefined();
  });

  it('approve calls the adapter and marks approved with audit', async () => {
    const created = createPending();
    const approved = await service.approve(created.id, { kind: 'admin', username: 'admin' });
    expect(approved.status).toBe('approved');
    expect(approved.closedFlow).toEqual({ id: 'tab-1', type: 'tab', nodes: [] });
    expect(approved.resultRev).toBe('rev-2');
    expect(updateFlow).toHaveBeenCalledWith(
      expect.objectContaining({
        flowId: 'tab-1',
        expectedRev: 'rev-1',
        deploymentType: 'nodes',
      })
    );
    expect(audit.list()[0]?.action).toBe('proposal.approved');
  });

  it('rev race retries and approves without closing the proposal', async () => {
    const created = createPending();
    updateFlow.mockRejectedValueOnce(new FlowRevisionConflictError('rev-1', 'rev-9', 'updateFlow'));
    const result = await service.approve(created.id, { kind: 'admin', username: 'admin' });
    expect(result.status).toBe('approved');
    expect(result.reason).toBeUndefined();
    expect(updateFlow).toHaveBeenCalledTimes(2);
  });

  it('other deploy errors mark proposal failed', async () => {
    const created = createPending();
    updateFlow.mockRejectedValueOnce(new Error('boom'));
    const result = await service.approve(created.id, { kind: 'admin' });
    expect(result.status).toBe('failed');
    expect(result.closedFlow).toEqual({ id: 'tab-1', type: 'tab', nodes: [] });
    expect(result.reason).toBe('boom');
  });

  it('reject stores the close-time tab without deploying', async () => {
    const created = createPending();
    adapter.getFlow = () =>
      Promise.resolve({
        rev: 'rev-1',
        flow: {
          id: 'tab-1',
          type: 'tab',
          nodes: [
            { id: 'n1', type: 'inject', x: 42, y: 84, w: 120, h: 40, password: 'secret-value' },
          ],
        },
      });
    const rejected = await service.rejectWithSnapshot(
      created.id,
      { kind: 'admin', username: 'admin' },
      'nope'
    );
    expect(rejected.status).toBe('rejected');
    expect(rejected.reason).toBe('nope');
    const saved = new ProposalStore(resolveAiAccessPaths(root)).get(created.id).closedFlow;
    expect(saved?.nodes?.[0]).toMatchObject({ id: 'n1', x: 42, y: 84, w: 120, h: 40 });
    expect(JSON.stringify(saved)).not.toContain('secret-value');
    expect(updateFlow).not.toHaveBeenCalled();
  });

  it('rejects path-traversal proposal ids', () => {
    expect(() => store.get('../etc/passwd')).toThrow();
    expect(() => store.get('prop-../../x')).toThrow();
  });

  it('guards concurrent approve of the same proposal', async () => {
    const created = createPending();
    let release!: () => void;
    const gate = new Promise<void>(resolve => {
      release = resolve;
    });
    updateFlow.mockImplementationOnce(async () => {
      await gate;
      return { flowId: 'tab-1', rev: 'rev-2' };
    });

    const first = service.approve(created.id, { kind: 'admin', username: 'a' });
    await vi.waitFor(() => expect(updateFlow).toHaveBeenCalledTimes(1));
    await expect(
      service.approve(created.id, { kind: 'admin', username: 'b' })
    ).rejects.toBeInstanceOf(ProposalConcurrentApproveError);
    release();
    await expect(first).resolves.toMatchObject({ status: 'approved' });
  });
});
