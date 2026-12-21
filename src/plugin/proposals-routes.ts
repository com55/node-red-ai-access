/**
 * Proposal HTTP handlers.
 */

import type { Response } from 'express';

import {
  AdapterUnavailableError,
  FlowNotFoundError,
  PluginMisconfiguredError,
} from '../runtime/errors.js';
import type { FlowAdapter } from '../runtime/types.js';
import type { AuditLog } from '../storage/audit-log.js';
import {
  ProposalConcurrentApproveError,
  ProposalConflictError,
  ProposalNotFoundError,
  ProposalNotPendingError,
  isOpenProposalStatus,
  type ProposalStore,
} from '../storage/proposals.js';
import { StoragePayloadTooLargeError } from '../storage/trusted-write.js';

import {
  ACCESS_LINK_MISSING_CODE,
  ACCESS_LINK_MISSING_MESSAGE,
  ACCESS_LINK_WWW_AUTHENTICATE,
} from './access-link-auth.js';
import {
  aiOpsErrorToHttp,
  conflictWarningFields,
  findConflictingProposals,
  getAccessibleProposal,
  listAccessibleProposals,
  listPageFields,
  matchesStatusFilter,
  parseListProposalsQuery,
  presentAccessibleProposalForApi,
  submitReplaceFlowProposal,
  withdrawMyProposal,
  withdrawProposalAsActor,
  resolveMyProposal,
  resolveConflictChoice,
  type SubmitReplaceFlowInput,
  type ResolveProposalInput,
} from './ai-ops.js';
import { CANONICAL_ERROR_TEXT, channelErrorHint } from './channel-errors.js';
import { applyDiffFormat, resolveDiffFormat } from './diff-format.js';
import type { NodeTypesAdapter } from './node-types.js';
import { autoClosedFields } from './proposal-conflicts.js';
import { computeProposalDiff } from './proposal-diff.js';
import {
  liveFlowLabelsFromFlows,
  resolveIncludeFromQuery,
  presentOptionsFor,
  presentProposal,
  presentProposalForApi,
  presentProposalsForApi,
} from './proposal-present.js';
import { restoreConflictTarget } from './proposal-rebase.js';
import {
  ProposalRebaseAckRequiredError,
  ProposalRebaseRaceError,
  ProposalDeployTimeoutError,
  ProposalDeployOutcomeUnknownError,
  ProposalApproveQueueTimeoutError,
  type ProposalService,
} from './proposal-service.js';
import {
  captureClosedFlow,
  expireByTtl,
  rebaseOpenProposalsWith,
  syncOneProposal,
  syncOpenProposals,
  tryRawLive,
} from './proposal-sync.js';
import { sendCaughtRouteError } from './route-errors.js';
import { adapterForRequest } from './secret-redaction.js';
import type { AuthenticatedRequest } from './types.js';

/** JSON + nosniff — never put raw exception text in the body (CodeQL XSS). */
function sendSafeJsonError(
  res: Response,
  statusCode: number,
  code: string,
  extras: Record<string, unknown> = {}
): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  const body: Record<string, unknown> = {
    error: CANONICAL_ERROR_TEXT[code] ?? 'Request failed',
    code,
    ...extras,
  };
  const hint = channelErrorHint(code, 'rest');
  if (hint && typeof body.hint !== 'string') {
    body.hint = hint;
  }
  res.status(statusCode).json(body);
}

function adminActor(req: AuthenticatedRequest) {
  const actor: { kind: 'admin'; username?: string } = { kind: 'admin' };
  if (typeof req.user?.username === 'string') {
    actor.username = req.user.username;
  }
  return actor;
}

export function createProposalHandler(
  store: ProposalStore,
  audit: AuditLog,
  adapter: FlowAdapter,
  httpAdminRoot?: string,
  nodeTypesAdapter?: NodeTypesAdapter
) {
  return async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    if (!req.accessLink) {
      res.setHeader('WWW-Authenticate', ACCESS_LINK_WWW_AUTHENTICATE);
      res.status(401).json({
        error: ACCESS_LINK_MISSING_MESSAGE,
        code: ACCESS_LINK_MISSING_CODE,
      });
      return;
    }

    try {
      const presentOpts = presentOptionsFor(req, httpAdminRoot);
      const include = resolveIncludeFromQuery(req.query);
      const proposal = await submitReplaceFlowProposal(
        store,
        audit,
        req.accessLink,
        (req.body ?? {}) as {
          type?: unknown;
          expectedRev?: unknown;
          expected_rev?: unknown;
          payload?: unknown;
          title?: unknown;
        },
        adapter,
        presentOpts,
        nodeTypesAdapter
      );
      const autoClosedCount = (await syncOpenProposals(store, adapter)).expired;
      const conflicts = findConflictingProposals(store, store.get(proposal.id), req.accessLink.id);
      const warnings = proposal.warnings;
      res.status(201).json({
        ...presentProposalForApi(proposal, { ...presentOpts, include }),
        mine: true,
        ...conflictWarningFields(conflicts),
        ...autoClosedFields(autoClosedCount),
        ...(warnings && warnings.length > 0 ? { warnings } : {}),
      });
    } catch (error) {
      const mapped = aiOpsErrorToHttp(error, 'rest');
      if (mapped) {
        res.status(mapped.statusCode).json(mapped.body);
        return;
      }
      sendCaughtRouteError(res, error);
      return;
    }
  };
}

export function listProposalsHandler(
  store: ProposalStore,
  adapter: FlowAdapter,
  httpAdminRoot?: string
) {
  return async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const live = await tryRawLive(adapter);
    const liveRev = live?.rev;
    const liveFlowLabels = live ? liveFlowLabelsFromFlows(live.flows) : undefined;

    const presentOpts = {
      ...presentOptionsFor(req, httpAdminRoot),
      ...(liveFlowLabels ? { liveFlowLabels } : {}),
      ...(live ? { liveFlows: live.flows } : {}),
    };
    const include = resolveIncludeFromQuery(req.query);
    let listFilter: ReturnType<typeof parseListProposalsQuery>;
    try {
      listFilter = parseListProposalsQuery(req.query);
    } catch (error) {
      sendCaughtRouteError(res, error);
      return;
    }

    // TTL-expire, then auto-rebase every open proposal onto the live flows.
    const autoClosedCount = live
      ? rebaseOpenProposalsWith(store, live).expired
      : expireByTtl(store);

    const accessLink = req.accessLink;
    if (accessLink) {
      const page = listAccessibleProposals(store, accessLink, presentOpts, listFilter);
      const proposals = page.proposals.map(p => {
        const lean = presentAccessibleProposalForApi(
          store,
          accessLink,
          p,
          { ...presentOpts, include },
          { includeConflicts: false }
        );
        if (!isOpenProposalStatus(lean.status) || liveRev === undefined) {
          return lean;
        }
        return { ...lean, baseRevChanged: lean.expectedRev !== liveRev };
      });
      res.json({
        proposals,
        ...listPageFields({ ...page, returned: page.proposals.length }),
        ...autoClosedFields(autoClosedCount),
      });
      return;
    }

    const storeFilter: { flowId?: string } = {};
    if (listFilter.flowId) {
      storeFilter.flowId = listFilter.flowId;
    }
    const all = presentProposalsForApi(
      store.list(storeFilter).filter(p => matchesStatusFilter(p, listFilter.status)),
      { ...presentOpts, include }
    );
    const offset = listFilter.offset ?? 0;
    const sliced =
      listFilter.limit !== undefined
        ? all.slice(offset, offset + listFilter.limit)
        : offset > 0
          ? all.slice(offset)
          : all;
    const proposals = sliced.map(p => {
      if (!isOpenProposalStatus(p.status) || liveRev === undefined) {
        return p;
      }
      return { ...p, baseRevChanged: p.expectedRev !== liveRev };
    });
    res.json({
      proposals,
      deployUnknownBlocks: store
        .list()
        .filter(p => p.deployPending?.queueReleased)
        .map(p => ({
          proposalId: p.id,
          attemptId: p.deployPending?.attemptId,
          flowIds: [p.payload.flowId],
        })),
      ...listPageFields({
        total: all.length,
        limit: listFilter.limit ?? null,
        offset,
        returned: proposals.length,
      }),
      ...autoClosedFields(autoClosedCount),
    });
  };
}

export function getProposalHandler(
  store: ProposalStore,
  httpAdminRoot?: string,
  adapter?: FlowAdapter
) {
  return async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const id = req.params.id;
    if (typeof id !== 'string' || id.length === 0) {
      res.status(400).json({ error: 'Missing proposal id' });
      return;
    }
    const presentOpts = presentOptionsFor(req, httpAdminRoot);
    const include = resolveIncludeFromQuery(req.query);
    const live = await tryRawLive(adapter);
    try {
      if (req.accessLink) {
        const presented = getAccessibleProposal(store, req.accessLink, id, presentOpts);
        res.json(
          presentAccessibleProposalForApi(
            store,
            req.accessLink,
            presented,
            { ...presentOpts, include },
            { ...(live ? { live } : {}) }
          )
        );
        return;
      }
      if (live) {
        rebaseOpenProposalsWith(store, live);
      } else {
        expireByTtl(store);
      }
      res.json(
        presentProposalForApi(store.get(id), {
          ...presentOpts,
          include,
          ...(live ? { liveFlows: live.flows } : {}),
        })
      );
    } catch (error) {
      if (error instanceof ProposalNotFoundError) {
        sendSafeJsonError(res, 404, error.code);
        return;
      }
      const mapped = aiOpsErrorToHttp(error, 'rest');
      if (mapped) {
        res.status(mapped.statusCode).json(mapped.body);
        return;
      }
      sendCaughtRouteError(res, error);
      return;
    }
  };
}

export function approveProposalHandler(service: ProposalService, httpAdminRoot?: string) {
  return async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const id = req.params.id;
    if (typeof id !== 'string' || id.length === 0) {
      res.status(400).json({ error: 'Missing proposal id' });
      return;
    }
    const body = (req.body ?? {}) as {
      deploymentType?: unknown;
      mergedHash?: unknown;
      overrideDeployOutcomeUnknown?: unknown;
    };
    const approveOptions: {
      deploymentType?: 'nodes' | 'flows' | 'full';
      mergedHash?: string;
      overrideDeployOutcomeUnknown?: boolean;
    } = {};
    if (body.overrideDeployOutcomeUnknown !== undefined) {
      if (typeof body.overrideDeployOutcomeUnknown !== 'boolean') {
        res
          .status(400)
          .json({ error: 'overrideDeployOutcomeUnknown must be boolean', code: 'invalid_body' });
        return;
      }
      approveOptions.overrideDeployOutcomeUnknown = body.overrideDeployOutcomeUnknown;
    }
    if (body.mergedHash !== undefined) {
      if (typeof body.mergedHash !== 'string' || !/^[0-9a-f]{8,64}$/.test(body.mergedHash)) {
        res.status(400).json({ error: 'mergedHash must be a hex string', code: 'invalid_body' });
        return;
      }
      approveOptions.mergedHash = body.mergedHash;
    }
    if (body.deploymentType !== undefined) {
      if (
        body.deploymentType !== 'nodes' &&
        body.deploymentType !== 'flows' &&
        body.deploymentType !== 'full'
      ) {
        res.status(400).json({ error: "deploymentType must be 'nodes', 'flows', or 'full'" });
        return;
      }
      approveOptions.deploymentType = body.deploymentType;
    }
    try {
      const proposal = await service.approve(id, adminActor(req), approveOptions);
      res.json(presentProposal(proposal, presentOptionsFor(req, httpAdminRoot)));
    } catch (error) {
      if (error instanceof ProposalConflictError) {
        sendSafeJsonError(res, 409, error.code, { conflicts: error.conflicts });
        return;
      }
      if (error instanceof ProposalRebaseAckRequiredError) {
        sendSafeJsonError(res, 409, error.code, {
          mergedHash: error.mergedHash,
          rebaseState: error.rebaseState,
        });
        return;
      }
      if (
        error instanceof ProposalDeployOutcomeUnknownError ||
        error instanceof ProposalRebaseRaceError ||
        error instanceof ProposalDeployTimeoutError ||
        error instanceof ProposalApproveQueueTimeoutError
      ) {
        sendSafeJsonError(res, error.statusCode, error.code);
        return;
      }
      if (
        error instanceof ProposalDeployOutcomeUnknownError ||
        error instanceof ProposalNotFoundError ||
        error instanceof ProposalNotPendingError ||
        error instanceof ProposalConcurrentApproveError ||
        error instanceof StoragePayloadTooLargeError
      ) {
        sendSafeJsonError(res, error.statusCode, error.code);
        return;
      }
      sendCaughtRouteError(res, error);
      return;
    }
  };
}

export function confirmProposalLiveCheckedHandler(
  service: ProposalService,
  httpAdminRoot?: string
) {
  return (req: AuthenticatedRequest, res: Response): void => {
    const body = (req.body ?? {}) as { attemptId?: unknown };
    try {
      const proposal = service.confirmLiveChecked(
        String(req.params.id),
        adminActor(req),
        body.attemptId
      );
      res.json(presentProposal(proposal, presentOptionsFor(req, httpAdminRoot)));
    } catch (error) {
      if (
        error instanceof ProposalDeployOutcomeUnknownError ||
        error instanceof ProposalNotFoundError
      ) {
        sendSafeJsonError(res, error.statusCode, error.code);
        return;
      }
      sendCaughtRouteError(res, error);
    }
  };
}

export function rejectProposalHandler(service: ProposalService, httpAdminRoot?: string) {
  return async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const id = req.params.id;
    if (typeof id !== 'string' || id.length === 0) {
      res.status(400).json({ error: 'Missing proposal id' });
      return;
    }
    const body = (req.body ?? {}) as { reason?: unknown };
    const reason = typeof body.reason === 'string' ? body.reason : 'Rejected by admin';
    try {
      const proposal = presentProposal(
        await service.rejectWithSnapshot(id, adminActor(req), reason),
        presentOptionsFor(req, httpAdminRoot)
      );
      res.json(proposal);
    } catch (error) {
      if (
        error instanceof ProposalDeployOutcomeUnknownError ||
        error instanceof ProposalNotFoundError ||
        error instanceof ProposalNotPendingError ||
        error instanceof StoragePayloadTooLargeError
      ) {
        sendSafeJsonError(res, error.statusCode, error.code);
        return;
      }
      sendCaughtRouteError(res, error);
      return;
    }
  };
}

/**
 * POST /proposals/:id/withdraw — owner token or full admin recovery session.
 */
export function withdrawProposalHandler(
  store: ProposalStore,
  audit: AuditLog,
  httpAdminRoot?: string,
  adapter?: FlowAdapter
) {
  return async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const id = req.params.id;
    if (typeof id !== 'string' || id.length === 0) {
      res.status(400).json({ error: 'Missing proposal id', code: 'missing_proposal_id' });
      return;
    }
    const body = (req.body ?? {}) as { reason?: unknown };
    const presentOpts = presentOptionsFor(req, httpAdminRoot);
    const include = resolveIncludeFromQuery(req.query);
    try {
      const closedFlow = adapter ? await captureClosedFlow(store, adapter, id) : undefined;
      if (!req.accessLink) {
        const withdrawn = withdrawProposalAsActor(
          store,
          audit,
          adminActor(req),
          id,
          body.reason,
          presentOpts,
          closedFlow
        );
        res.json(presentProposalForApi(withdrawn, { ...presentOpts, include }));
        return;
      }
      const withdrawn = withdrawMyProposal(
        store,
        audit,
        req.accessLink,
        id,
        body.reason,
        presentOpts,
        closedFlow
      );
      res.json(
        presentAccessibleProposalForApi(store, req.accessLink, withdrawn, {
          ...presentOpts,
          include,
        })
      );
    } catch (error) {
      const mapped = aiOpsErrorToHttp(error, 'rest');
      if (mapped) {
        // Rebuild from code only — never echo exception message as HTML-tainted text.
        sendSafeJsonError(res, mapped.statusCode, mapped.body.code);
        return;
      }
      sendSafeJsonError(res, 500, 'internal_error');
      return;
    }
  };
}

/**
 * GET /proposals/:id/diff — compare proposal payload to its stored baseFlow
 * snapshot (what the AI changed). Pending + stale also includes `vsCurrent`.
 * Requires admin `read` or any access link (all proposals are readable).
 */
export function getProposalDiffHandler(store: ProposalStore, adapter: FlowAdapter) {
  return async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const id = req.params.id;
    if (typeof id !== 'string' || id.length === 0) {
      res.status(400).json({ error: 'Missing proposal id' });
      return;
    }
    try {
      const proposal = req.accessLink
        ? getAccessibleProposal(store, req.accessLink, id)
        : store.get(id);
      const resolved = resolveDiffFormat(req.query.format);
      if (!resolved.ok) {
        res.status(400).json({
          error: 'Invalid diff format',
          code: 'invalid_diff_format',
          hint: 'Valid formats: summary, full (default summary).',
        });
        return;
      }
      const diff = applyDiffFormat(
        await computeProposalDiff(proposal, adapterForRequest(req, adapter), store.get(id)),
        resolved.format
      );
      res.json(diff);
    } catch (error) {
      if (error instanceof ProposalNotFoundError) {
        sendSafeJsonError(res, 404, error.code);
        return;
      }
      if (
        error instanceof FlowNotFoundError ||
        error instanceof AdapterUnavailableError ||
        error instanceof PluginMisconfiguredError
      ) {
        sendSafeJsonError(res, error.statusCode, error.code);
        return;
      }
      const mapped = aiOpsErrorToHttp(error, 'rest');
      if (mapped) {
        res.status(mapped.statusCode).json(mapped.body);
        return;
      }
      sendCaughtRouteError(res, error);
      return;
    }
  };
}

/** Replace the caller's own open proposal using the same validation as submit. */
export function resolveProposalHandler(
  store: ProposalStore,
  audit: AuditLog,
  adapter: FlowAdapter,
  httpAdminRoot?: string,
  nodeTypes?: NodeTypesAdapter
) {
  return async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    if (!req.accessLink) {
      sendSafeJsonError(res, 401, 'access_link_missing');
      return;
    }
    try {
      const opts = presentOptionsFor(req, httpAdminRoot);
      const proposal = await resolveMyProposal(
        store,
        audit,
        req.accessLink,
        String(req.params.id),
        (req.body ?? {}) as ResolveProposalInput,
        adapter,
        opts,
        nodeTypes
      );
      res.json(presentAccessibleProposalForApi(store, req.accessLink, proposal, opts));
    } catch (error) {
      sendCaughtRouteError(res, error);
    }
  };
}

export function resolveProposalConflictHandler(
  store: ProposalStore,
  audit: AuditLog,
  adapter: FlowAdapter,
  httpAdminRoot?: string
) {
  return async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const body = (req.body ?? {}) as { nodeId?: unknown; choice?: unknown };
      if (body.choice === 'undo') {
        const existing = store.get(String(req.params.id));
        const saved = existing.conflictChoice;
        if (!saved?.undo || saved.nodeId !== body.nodeId) {
          res.status(409).json({
            code: 'conflict_not_found',
            error: 'This choice can no longer be undone. Reload the proposal.',
          });
          return;
        }
        const choices = (existing.conflictChoices ?? []).filter(c => c.nodeId !== saved.nodeId);
        const last = choices[choices.length - 1];
        const restored = store.updateBody(existing.id, {
          baseFlow: restoreConflictTarget(
            existing.baseFlow ?? {},
            saved.undo.baseFlow,
            existing.payload.flowId,
            saved.nodeId
          ),
          flow: restoreConflictTarget(
            existing.payload.flow,
            saved.undo.flow,
            existing.payload.flowId,
            saved.nodeId
          ),
          warnings: [
            ...(existing.warnings ?? []).filter(w => w.nodeId !== saved.nodeId),
            ...saved.undo.warnings.filter(w => w.nodeId === saved.nodeId),
          ],
          aiConflictOverrides: [
            ...(existing.aiConflictOverrides ?? []).filter(c => c.nodeId !== saved.nodeId),
            ...(saved.undo.aiConflictOverrides ?? []).filter(c => c.nodeId === saved.nodeId),
          ],
          conflictChoices: choices,
          ...(last ? { conflictChoice: last } : {}),
        });
        const live = await adapter.getFlows();
        const proposal = syncOneProposal(store, restored, live).proposal;
        audit.append('proposal.conflict_resolved', adminActor(req), {
          proposalId: existing.id,
          nodeId: saved.nodeId,
          choice: 'undo',
        });
        res.json(presentProposalForApi(proposal, presentOptionsFor(req, httpAdminRoot)));
        return;
      }
      const proposal = await resolveConflictChoice(
        store,
        audit,
        adminActor(req),
        String(req.params.id),
        body.nodeId,
        body.choice,
        adapter
      );
      res.json(presentProposalForApi(proposal, presentOptionsFor(req, httpAdminRoot)));
    } catch (error) {
      sendCaughtRouteError(res, error);
    }
  };
}

export function recheckProposalHandler(
  store: ProposalStore,
  adapter: FlowAdapter,
  httpAdminRoot?: string
) {
  return async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      await syncOpenProposals(store, adapter);
      let proposal = store.get(String(req.params.id));
      const live = await tryRawLive(adapter);
      if (live && isOpenProposalStatus(proposal.status))
        proposal = syncOneProposal(store, proposal, live).proposal;
      res.json(presentProposalForApi(proposal, presentOptionsFor(req, httpAdminRoot)));
    } catch (error) {
      sendCaughtRouteError(res, error);
    }
  };
}
