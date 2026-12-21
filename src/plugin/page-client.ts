/** Inline client script for the /ai-access dashboard (editor localStorage Bearer). */

import { DIFF_SPLIT_MIN_PX, LINE_DIFF_CODE_KEYS, PRESENCE_SHORT_TEXT_MAX } from './diff-ui.js';
import { editorSignInHelpers } from './editor-signin-script.js';
import { pageClientIconsScript } from './page-client-icons.js';
import { pageClientReviewScript } from './page-client-review.js';
import { pageClientSettingsScript } from './page-client-settings.js';
import { pageClientVisualScript } from './page-client-visual.js';

function pageClientScriptPartA(): string {
  return `
(function () {
${pageClientIconsScript()}
  var root = document.getElementById('mcp-root');
  if (!root) return;
  var cfg = JSON.parse(root.getAttribute('data-config') || '{}');
  var apiBase = cfg.apiBase || '/mcp/api/v1';
  var mcpRpc = cfg.mcpRpc || '/mcp/rpc';
  var editorRoot = cfg.editorRoot || '/';
  var authTokenKey = cfg.authTokenKey || 'auth-tokens';
  var canManage = false;
  var canApprove = false;
  var aiOn = false;
  var defaultTtl = 14400; // 4h default access-link TTL
  var defaultDeploy = 'nodes';
  var accessToken = null;
  var proposalsFilter = 'pending';
  var proposalsSearchQuery = '';
  var proposalDeployTypes = {};
  var proposalDetails = {};
  var proposalListScroll = 0;
  try { proposalsFilter = sessionStorage.getItem('proposal-filter') || 'pending'; } catch (e) {}
  if (['pending', 'conflict', 'resolved', 'all'].indexOf(proposalsFilter) < 0) proposalsFilter = 'pending';
  var cachedProposals = [];
  var proposalsLoadPromise = null;
  var proposalsLoaded = false;
  var proposalListSignatures = Object.create(null);
  var proposalDiffLoads = Object.create(null);
  var proposalDiffGen = Object.create(null);
  var proposalListRenderSig = '';
  var proposalListPainted = false;
  var proposalListNeedsRender = false;
  var deployUnknownBlocks = [];
  // Decided proposals load in pages (Load more); pending always load in full.
  var DECIDED_PAGE_SIZE = 50;
  var DECIDED_STATUSES = 'approved,rejected,failed,withdrawn,expired,superseded';
  /*
   * Per-loader generation counters: a loader bumps its counter before fetching
   * and drops its response unless it is still the latest, so overlapping
   * refreshes (manual + auto) never render stale data.
   */
  var loaderGen = {};
  function beginLoad(kind) { loaderGen[kind] = (loaderGen[kind] || 0) + 1; return loaderGen[kind]; }
  function isLatestLoad(kind, gen) { return loaderGen[kind] === gen; }
  /** approve / reject requests in flight (auto-refresh waits for them). */
  var proposalActionsInFlight = 0;
  var proposalActionPending = Object.create(null);
  var lastRenderSig = {};
  /** True when \`sig\` equals the last rendered signature for \`kind\` (and records it). */
  function sameAsLastRender(kind, sig) {
    if (lastRenderSig[kind] === sig) return true;
    lastRenderSig[kind] = sig;
    return false;
  }
  /*
   * Re-render a container while keeping UI state: open <details> (diffs,
   * raw payload, stale group…) keyed by card id + class + index, the focused
   * element id, and page / container scroll.
   */
  function preserveUiState(container, render) {
    if (!container || !container.querySelectorAll) { render(); return; }
    var keyOf = function (d, i) {
      var card = d.closest ? d.closest('[data-id]') : null;
      return (card ? card.getAttribute('data-id') : '') + '|' + (d.className || '') + '|' + i;
    };
    var indexed = function () {
      var counts = {};
      return Array.prototype.map.call(container.querySelectorAll('details'), function (d) {
        var base = keyOf(d, 0);
        counts[base] = (counts[base] || 0) + 1;
        return { el: d, key: keyOf(d, counts[base]) };
      });
    };
    var openState = {};
    indexed().forEach(function (x) { openState[x.key] = !!x.el.open; });
    var focusedId = document.activeElement && document.activeElement.id;
    var sx = window.scrollX || 0, sy = window.scrollY || 0, cs = container.scrollTop || 0;
    render();
    indexed().forEach(function (x) {
      if (Object.prototype.hasOwnProperty.call(openState, x.key)) x.el.open = openState[x.key];
    });
    if (focusedId) { var f = document.getElementById(focusedId); if (f && f.focus) f.focus({ preventScroll: true }); }
    container.scrollTop = cs;
    if (window.scrollTo) window.scrollTo(sx, sy);
  }
  var decidedLoaded = 0;
  var decidedTotal = 0;
  var decidedHasMore = false;
  var decidedLoadingAll = false;
  var proposalDiffCache = {};
  var proposalConflictValues = {};
  var cachedLinksById = {};
  var cachedFlowLabels = {};
  var pendingRejectId = null;
  var pendingApproveCtx = null;
  var pendingConfirmAction = null;

  function $(id) { return document.getElementById(id); }
  function showFlash(el, message, ok) {
    if (!el) return;
    el.className = 'flash ' + (ok ? 'ok' : 'error');
    el.setAttribute('role', ok ? 'status' : 'alert');
    el.textContent = message;
    el.hidden = !message;
  }
  function fmt(iso) {
    try { return new Date(iso).toLocaleString(); } catch (e) { return iso; }
  }
  function esc(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function readEditorToken() {
    try {
      var raw = localStorage.getItem(authTokenKey);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      return parsed && parsed.access_token ? String(parsed.access_token) : null;
    } catch (e) {
      return null;
    }
  }

  function editorLoginUrl() {
    var target = editorRoot;
    if (!target || target === '') target = '/';
    return target;
  }

  /*
   * Signed-out card (same look/flow as the OAuth consent page). Credentials
   * login: inline form → <adminRoot>/auth/token, token stored under the
   * editor's key (editor stays signed in). Strategy login: open the editor in
   * the named window; continue automatically when its token appears (storage
   * event) or on focus / visibility with a new token; Retry as fallback.
   */
  var authGateShown = false;
  var authGateToken = null;
  var authGateLastAuto = 0;
  var authGateEditorOpened = false;
  function authGateAdminHref() {
    var root = editorLoginUrl();
    if (root.charAt(root.length - 1) !== '/') root += '/';
    return new URL(root, location.href).href;
  }
  function authGateStatus(text, isError) {
    var st = $('auth-gate-status');
    if (!st) return;
    st.textContent = text;
    st.className = 'sg-status' + (isError ? ' error' : '');
    st.setAttribute('role', isError ? 'alert' : 'status');
    st.hidden = !text;
  }
  function authGateContinue() {
    authGateStatus('Signed in. Loading AI Access…');
    location.reload();
  }
  function authGateTyping() {
    var form = $('auth-gate-login');
    return !!form && !form.hidden &&
      !!(($('auth-gate-username') || {}).value || ($('auth-gate-password') || {}).value);
  }
  function authGateAuto(fromStorage) {
    if (!authGateShown) return;
    var tok = readEditorToken();
    if (!tok || tok === authGateToken) return;
    // Leave a half-typed form alone unless the user chose the editor handoff;
    // a new token written by another tab is definitive.
    if (!fromStorage && !authGateEditorOpened && authGateTyping()) return;
    if (Date.now() - authGateLastAuto < 1000) return;
    authGateLastAuto = Date.now();
    authGateContinue();
  }
  function wireAuthGate() {
    var form = $('auth-gate-login');
    if (form) form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var btn = $('auth-gate-submit');
      btn.disabled = true;
      authGateStatus('Signing in…');
      nrPasswordSignIn(authGateAdminHref(), authTokenKey, $('auth-gate-username').value, $('auth-gate-password').value)
        .then(function (x) {
          btn.disabled = false;
          $('auth-gate-password').value = '';
          if (!x.ok) { authGateStatus('Sign in failed. Check your username and password.', true); return; }
          authGateContinue();
        })
        .catch(function (e) { btn.disabled = false; authGateStatus('Error: ' + (e.message || String(e)), true); });
    });
    wireAuthGateEditor();
  }
  // Both the strategy button and the optional credentials link use this handoff.
  function wireAuthGateEditor() {
    ['auth-gate-editor', 'auth-gate-editor-link'].forEach(function (id) {
      var ed = $(id);
      if (!ed) return;
      if (id === 'auth-gate-editor-link') ed.href = editorLoginUrl();
      ed.addEventListener('click', function (ev) {
        ev.preventDefault();
        authGateEditorOpened = true;
        window.open(editorLoginUrl(), 'node-red-editor');
        $('auth-gate-retry').hidden = false;
        authGateStatus('Sign in in the Node-RED editor window. This page continues automatically.');
      });
    });
    var retry = $('auth-gate-retry');
    if (retry) retry.addEventListener('click', function () {
      if (readEditorToken()) authGateContinue();
      else authGateStatus('Not signed in yet. Sign in in the Node-RED editor, then come back here.', true);
    });
    window.addEventListener('storage', function (ev) {
      if (ev.key === authTokenKey && ev.newValue) authGateAuto(true);
    });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') authGateAuto(false);
    });
    window.addEventListener('focus', function () { authGateAuto(false); });
  }
  function showAuthGate() {
    var gate = $('auth-gate');
    var nav = $('main-nav');
    if (nav) nav.hidden = true;
    ['section-status', 'section-settings', 'section-links', 'section-oauth', 'section-proposals', 'section-logs'].forEach(function (id) {
      var el = $(id);
      if (el) el.hidden = true;
    });
    if (!gate || authGateShown) return;
    authGateShown = true;
    authGateToken = readEditorToken();
    gate.hidden = false;
    if (document.body && document.body.classList) document.body.classList.add('signed-out');
    wireAuthGate();
    authGateStatus('Checking how Node-RED signs you in…');
    nrLoginType(authGateAdminHref()).then(function (type) {
      if (type === 'credentials') {
        authGateStatus('Sign in with your Node-RED account to continue.');
        $('auth-gate-login').hidden = false;
        $('auth-gate-editor-link').hidden = false;
        $('auth-gate-username').focus();
      } else {
        authGateStatus('Sign in with the Node-RED editor in this browser. This page continues automatically.');
        $('auth-gate-editor').hidden = false;
        $('auth-gate-retry').hidden = false;
      }
    });
  }
${editorSignInHelpers}
  function isStatusPath(path) {
    return path === '/status' || path.indexOf('/status?') === 0;
  }

  /**
   * Toast with optional proposal name + deep-link.
   * opts: { title?, href?, linkLabel?, durationMs?, icon? }
   */
  function showToast(message, ok, opts) {
    var host = $('toast-host');
    if (!host || (!message && !(opts && opts.title))) return;
    opts = opts || {};
    var el = document.createElement('div');
    el.className = 'toast ' + (ok ? 'ok' : 'error');
    el.setAttribute('role', ok ? 'status' : 'alert');
    if (opts.title) {
      var titleEl = document.createElement('span');
      titleEl.className = 'toast-title';
      titleEl.textContent = String(opts.title);
      el.appendChild(titleEl);
    }
    var body = document.createElement('span');
    body.className = 'toast-body';
    if (opts.icon) body.innerHTML = statusIcon(opts.icon) + ' ' + esc(message || '');
    else body.textContent = message || '';
    if (opts.href) {
      var link = document.createElement('a');
      link.className = 'toast-link';
      link.href = opts.href;
      link.textContent = opts.linkLabel || 'View';
      link.addEventListener('click', function (ev) {
        // Stay in-app: set hash so focusProposalFromHash can run.
        if (readProposalHashIdFrom(opts.href.replace(/^[^#]*/, ''))) {
          ev.preventDefault();
          location.hash = opts.href.replace(/^[^#]*/, '');
          focusProposalFromHash();
        }
      });
      body.appendChild(document.createTextNode(' '));
      body.appendChild(link);
    }
    el.appendChild(body);
    host.appendChild(el);
    var ms = opts.durationMs || 4800;
    setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, ms);
  }

  function proposalToastTitle(p) {
    if (!p) return '';
    return titleForProposalCard(p) || p.title || 'Proposal';
  }

  function proposalViewHref(id) {
    return '#/proposals/' + encodeURIComponent(String(id || ''));
  }

  /** Notify the editor AI Access sidebar (if open) to refresh pending counts. */
  function notifySidebarPendingRefresh() {
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        var ch = new BroadcastChannel('ai-access-pending');
        ch.postMessage({ type: 'refresh-pending' });
        ch.close();
      }
    } catch (e) { /* ignore */ }
  }

  function hoursLabel(seconds) {
    var s = Number(seconds);
    if (!Number.isFinite(s) || s <= 0) return '—';
    var h = Math.round(s / 3600);
    if (h < 1) {
      var m = Math.max(1, Math.round(s / 60));
      return m + ' min';
    }
    return h === 1 ? '1 hour' : h + ' hours';
  }

  function fieldLabel(key) {
    var labels = {
      wires: 'Connects to',
      func: 'Function code',
      template: 'HTML template',
      name: 'Name',
      topic: 'Topic',
      payload: 'Payload',
      complete: 'Complete',
      info: 'Description',
      label: 'Flow name',
      env: 'Environment variables',
      disabled: 'Flow disabled',
      credentials: 'Credentials',
      format: 'Format',
      syntax: 'Syntax',
      outputs: 'Outputs',
      x: 'X',
      y: 'Y'
    };
    return labels[key] || key;
  }

  function fieldLabelHtml(key) {
    var friendly = fieldLabel(key);
    return '<strong title="' + esc(key) + '">' + esc(friendly) + '</strong>';
  }

  async function api(path, options) {
    var headers = {
      'Accept': 'application/json',
      'Content-Type': 'application/json'
    };
    if (accessToken) {
      headers['Authorization'] = 'Bearer ' + accessToken;
    }
    var res = await fetch(apiBase + path, Object.assign({
      credentials: 'same-origin',
      headers: headers
    }, options || {}));
    var body = null;
    var text = await res.text();
    if (text) {
      try { body = JSON.parse(text); } catch (e) { body = { error: text }; }
    }
    // Auth bootstrap: show a sign-in gate instead of silently bouncing.
    if (res.status === 401 && isStatusPath(path)) {
      showAuthGate();
      throw new Error((body && body.error) || 'Authentication required');
    }
    if (!res.ok) {
      var err = new Error((body && body.error) || ('HTTP ' + res.status));
      err.status = res.status;
      err.body = body;
      throw err;
    }
    return body;
  }
`;
}

function pageClientScriptPartATimeCopy(): string {
  return `
  // Time helpers — keep in sync with page-time.ts (always browser-local Intl).
  function titleFromDisplayName(displayName) {
    var s = String(displayName || '');
    var idx = s.lastIndexOf(' · ');
    if (idx > 0) return s.slice(0, idx);
    return s;
  }
  function fmtCompact(iso) {
    try {
      var d = new Date(iso);
      if (Number.isNaN(d.getTime())) return String(iso);
      return new Intl.DateTimeFormat(undefined, {
        year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', second: '2-digit',
        hour12: false
      }).format(d);
    } catch (e) {
      return String(iso);
    }
  }
  /** Browser-local short stamp from ISO createdAt/at (never server displayName). */
  function fmtLocalShort(iso) {
    try {
      var d = new Date(iso);
      if (Number.isNaN(d.getTime())) return String(iso);
      return new Intl.DateTimeFormat(undefined, {
        day: 'numeric', month: 'short',
        hour: '2-digit', minute: '2-digit',
        hour12: false
      }).format(d);
    } catch (e) {
      return String(iso);
    }
  }
  function proposalHeading(p) {
    // Never render API displayName (server TZ). Rebuild from title + createdAt.
    var title = p.title || (p.displayName ? titleFromDisplayName(p.displayName) : '');
    if (title && p.createdAt) {
      return esc(title) + ' · ' + esc(fmtLocalShort(p.createdAt));
    }
    if (title) return esc(title);
    if (p.createdAt) return esc(fmtLocalShort(p.createdAt));
    return tipId(p.id, 12);
  }
  function fmtRelative(iso) {
    try {
      var d = new Date(iso);
      if (Number.isNaN(d.getTime())) return String(iso);
      var diffMs = d.getTime() - Date.now();
      var abs = Math.abs(diffMs);
      var mins = Math.round(abs / 60000);
      var hours = Math.round(abs / 3600000);
      var days = Math.round(abs / 86400000);
      var phrase;
      if (mins < 1) phrase = 'just now';
      else if (mins < 60) phrase = mins + 'm';
      else if (hours < 48) phrase = hours + 'h';
      else phrase = days + 'd';
      if (phrase === 'just now') return phrase;
      return diffMs >= 0 ? 'in ' + phrase : phrase + ' ago';
    } catch (e) {
      return String(iso);
    }
  }
  function timeCell(iso) {
    if (!iso) return '—';
    // Exact local time on hover; relative text for scanability.
    return '<time class="time-relative" datetime="' + esc(iso) + '" title="' +
      esc(fmt(iso)) + '">' + esc(fmtRelative(iso)) + '</time>';
  }
  function copyTextToClipboard(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      try {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        var ok = document.execCommand('copy');
        document.body.removeChild(ta);
        if (ok) resolve();
        else reject(new Error('copy failed'));
      } catch (e) {
        reject(e);
      }
    });
  }
  function markCopied(btn, flash, okMsg) {
    if (!btn) return;
    var prev = btn.getAttribute('data-label') || btn.textContent || 'Copy';
    btn.setAttribute('data-label', prev);
    btn.textContent = 'Copied';
    btn.classList.add('copied');
    btn.disabled = true;
    if (flash && okMsg) showFlash(flash, okMsg, true);
    setTimeout(function () {
      btn.textContent = btn.getAttribute('data-label') || 'Copy link';
      btn.classList.remove('copied');
      btn.disabled = false;
    }, 1600);
  }
`;
}

function pageClientScriptPartAFormat(): string {
  return `
  function shortId(value, keep) {
    var s = String(value == null ? '' : value);
    var n = keep || 8;
    if (s.length <= n + 1) return s;
    return s.slice(0, n) + '\u2026';
  }
  function tipId(value, keep) {
    var s = String(value == null ? '' : value);
    if (!s) return '';
    return '<code class="id-short" title="' + esc(s) + '">' + esc(shortId(s, keep)) + '</code>';
  }
  /**
   * Visible proposal short id: first 8 hex chars after the prop- prefix
   * (e.g. prop-efd159aa… → efd159aa) so it matches the real id by eye.
   */
  function proposalShortId(value, keep) {
    var s = String(value == null ? '' : value);
    var n = keep || 8;
    if (!s) return '';
    var body = s.indexOf('prop-') === 0 ? s.slice(5) : s;
    var m = /^([0-9a-fA-F]+)/.exec(body);
    var hex = m ? m[1] : body;
    if (hex.length <= n) return hex;
    return hex.slice(0, n);
  }
  /** Copy-on-click chip; shows proposalShortId, copies the full id. */
  function proposalIdChip(id) {
    var s = String(id == null ? '' : id);
    if (!s) return '';
    return '<button type="button" class="id-copy" data-copy-id="' + esc(s) +
      '" title="' + esc(s) + ' — click to copy" aria-label="Copy proposal id ' + esc(s) + '">' +
      '<code class="id-short">' + esc(proposalShortId(s, 8)) + '</code></button>';
  }
  function actorPlain(actor) {
    actor = actor || {};
    if (actor.kind === 'access-link') {
      // Full hover text; short cell text is actorLabel ("AI (label)").
      if (actor.label) {
        return 'AI (' + String(actor.label) + ')' +
          (actor.linkId ? ' · link ' + String(actor.linkId) : '');
      }
      return actor.linkId ? 'AI · link ' + String(actor.linkId) : 'AI';
    }
    if (actor.kind === 'admin') {
      return actor.username
        ? 'You (admin) — ' + String(actor.username)
        : 'You (admin)';
    }
    if (actor.kind === 'system') return 'system';
    return String(actor.kind || 'unknown');
  }
  function actorLabel(actor) {
    actor = actor || {};
    if (actor.kind === 'access-link') {
      // Short cell text; full wording stays on the title/hover via actorPlain.
      if (actor.label) {
        return 'AI (' + esc(actor.label) + ')';
      }
      return 'AI';
    }
    if (actor.kind === 'admin') {
      return 'You (admin)';
    }
    if (actor.kind === 'system') return 'system';
    return esc(actor.kind || 'unknown');
  }
  function actionBadge(action) {
    var labels = {
      'proposal.created': 'Created',
      'proposal.late_deploy_overwrite': 'Late deploy warning',
      'proposal.approved': 'Approved',
      'proposal.rejected': 'Rejected',
      'proposal.failed': 'Failed',
      'proposal.conflict': 'Conflict',
      'proposal.resolved': 'Resolved',
      'proposal.conflict_resolved': 'Conflict resolved',
      'proposal.withdrawn': 'Withdrawn',
      'link.created': 'Link created',
      'link.revoked': 'Link revoked'
    };
    var label = labels[action];
    if (label) {
      var kind = (action.split('.')[1] || 'other');
      return '<span class="action-badge action-' + esc(kind) + '" title="' + esc(action) + '">' +
        esc(label) + '</span>';
    }
    return '<span class="action-badge" title="' + esc(action) + '">' + esc(action) + '</span>';
  }
  function actionFilterLabel(action) {
    var labels = {
      'proposal.created': 'Created',
      'proposal.late_deploy_overwrite': 'Late deploy warning',
      'proposal.approved': 'Approved',
      'proposal.rejected': 'Rejected',
      'proposal.failed': 'Failed',
      'proposal.conflict': 'Conflict',
      'proposal.resolved': 'Resolved',
      'proposal.conflict_resolved': 'Conflict resolved',
      'proposal.withdrawn': 'Withdrawn',
      'link.created': 'Link created',
      'link.revoked': 'Link revoked'
    };
    return labels[action] || action;
  }
  function friendlyReason(reason) {
    var s = String(reason == null ? '' : reason);
    if (!s) return '';
    if (/forEach/i.test(s) || /Cannot read properties/i.test(s)) {
      return 'Deploy failed — Node-RED received an unexpected flow shape. Ask the AI to resubmit.';
    }
    if (/expectedRev is stale|Flow revision conflict|revision conflict.*stale|rev is stale/i.test(s)) {
      return 'Out of date — the flow changed since this was submitted. Ask the AI to resubmit.';
    }
    return s;
  }

  function formatTtlLabel(seconds) {
    var s = Number(seconds);
    if (!Number.isFinite(s) || s <= 0) return '';
    if (s < 3600) {
      var mins = Math.max(1, Math.round(s / 60));
      return mins === 1 ? '1 minute' : mins + ' minutes';
    }
    var hours = Math.round(s / 3600);
    if (hours < 48) return hours === 1 ? '1 hour' : hours + ' hours';
    var days = Math.round(hours / 24);
    return days === 1 ? '1 day' : days + ' days';
  }

  function linkTtlFromDetails(d) {
    if (d.ttlSeconds != null) return formatTtlLabel(d.ttlSeconds);
    if (d.expiresAt && d.createdAt) {
      var ms = new Date(d.expiresAt).getTime() - new Date(d.createdAt).getTime();
      if (Number.isFinite(ms) && ms > 0) return formatTtlLabel(ms / 1000);
    }
    return '';
  }
`;
}

function pageClientScriptPartAAudit(): string {
  return `
  function lookupCachedProposal(id) {
    if (!id) return null;
    return cachedProposals.filter(function (x) { return x.id === id; })[0] || null;
  }
  function auditProposalLabel(d, atIso) {
    // Same render-time title as the Proposals page when the proposal is cached.
    var p = lookupCachedProposal(d.proposalId);
    var title = '';
    if (p) {
      title = displayTitleForProposal(p, proposalDiffCache[p.id]);
    }
    if (!title) {
      title = d.title ||
        (d.displayName ? titleFromDisplayName(d.displayName) : '') ||
        (p && p.displayName ? titleFromDisplayName(p.displayName) : '') ||
        (p && p.title) ||
        '';
    }
    var linked = '';
    if (title && d.proposalId) {
      linked = '<a class="audit-proposal-link" href="#/proposals/' +
        encodeURIComponent(String(d.proposalId)) + '">' + esc(String(title)) + '</a>';
    } else if (title) {
      linked = '<strong class="audit-display-name">' + esc(String(title)) + '</strong>';
    } else if (d.proposalId) {
      linked = '<a class="audit-proposal-link" href="#/proposals/' +
        encodeURIComponent(String(d.proposalId)) + '">' + tipId(d.proposalId, 12) + '</a>';
    }
    if (linked && atIso) {
      return linked + ' · ' + esc(fmtLocalShort(atIso));
    }
    if (linked) return linked;
    if (atIso) {
      return '<strong class="audit-display-name">' + esc(fmtLocalShort(atIso)) + '</strong>';
    }
    return '';
  }
  function flowNameFromDetails(d) {
    if (d.flowLabel) return String(d.flowLabel);
    if (d.flowName) return String(d.flowName);
    var p = lookupCachedProposal(d.proposalId);
    if (p) {
      var label = flowLabelOf(p);
      if (label) return label;
    }
    if (d.flowId && cachedFlowLabels[d.flowId]) {
      return String(cachedFlowLabels[d.flowId]);
    }
    // Never show raw flow ids like tab1 in the audit summary.
    return '';
  }
  function resolveLinkDetails(d) {
    var out = {
      label: d.label,
      expiresAt: d.expiresAt,
      createdAt: d.createdAt,
      ttlSeconds: d.ttlSeconds,
      linkId: d.linkId
    };
    if ((!out.label || !out.expiresAt) && out.linkId && cachedLinksById[out.linkId]) {
      var link = cachedLinksById[out.linkId];
      if (!out.label && link.label) out.label = link.label;
      if (!out.expiresAt && link.expiresAt) out.expiresAt = link.expiresAt;
      if (!out.createdAt && link.createdAt) out.createdAt = link.createdAt;
    }
    return out;
  }
  function auditSummary(entry) {
    var d = entry.details || {};
    var action = entry.action || '';
    var prop = auditProposalLabel(d, entry.at);
    var flowName = flowNameFromDetails(d);
    var flow = flowName ? esc(flowName) : '';
    if (action === 'proposal.created') {
      return (prop || 'Proposal') + ' created' + (flow ? ' for flow "' + flow + '"' : '');
    }
    if (action === 'proposal.approved') {
      // Deploy rev stays in raw details only — keep the summary human.
      return 'Approved' + (prop ? ' ' + prop : '') +
        (flow ? ' for flow "' + flow + '"' : '');
    }
    if (action === 'proposal.rejected') {
      var rejectReason = friendlyReason(d.reason);
      return 'Rejected' + (prop ? ' ' + prop : '') +
        (rejectReason ? ': ' + esc(rejectReason) : '');
    }
    if (action === 'proposal.failed') {
      var failReason = friendlyReason(d.reason);
      return 'Failed' + (prop ? ' ' + prop : '') +
        (failReason ? ': ' + esc(failReason) : '');
    }
    if (action === 'proposal.withdrawn') {
      var withdrawReason = friendlyReason(d.reason);
      return 'Withdrawn' + (prop ? ' ' + prop : '') +
        (withdrawReason ? ': ' + esc(withdrawReason) : '');
    }
    if (action === 'link.created') {
      var created = resolveLinkDetails(d);
      var createdTtl = linkTtlFromDetails(created);
      return 'Access link created' +
        (created.label ? ' "' + esc(String(created.label)) + '"' : '') +
        (createdTtl ? ' · TTL ' + esc(createdTtl) : '') +
        (created.expiresAt ? ' · expires ' + timeCell(created.expiresAt) : '');
    }
    if (action === 'link.revoked') {
      var revoked = resolveLinkDetails(d);
      var revokedTtl = linkTtlFromDetails(revoked);
      return 'Access link revoked' +
        (revoked.label ? ' "' + esc(String(revoked.label)) + '"' : '') +
        (revokedTtl ? ' · TTL ' + esc(revokedTtl) : '') +
        (revoked.expiresAt ? ' · was set to expire ' + timeCell(revoked.expiresAt) : '');
    }
    var keys = Object.keys(d);
    if (!keys.length) return '<span class="muted">—</span>';
    return esc(keys.slice(0, 3).map(function (k) {
      var v = d[k];
      if (typeof v === 'string' && v.length > 24) return k + '=' + shortId(v, 8);
      return k + '=' + String(v);
    }).join(', '));
  }
`;
}

function pageClientScriptPartATabs(): string {
  return `
  // Hash helpers — keep in sync with page-hash.ts
  // Sections own their scroll position, including browser history traversal.
  if (typeof history !== 'undefined' && 'scrollRestoration' in history) {
    history.scrollRestoration = 'manual';
  }
  var TAB_IDS = ['status', 'settings', 'links', 'oauth', 'proposals'];
  function hashForTab(tab) {
    if (tab === 'logs') return 'audit';
    if (TAB_IDS.indexOf(tab) >= 0) return tab;
    return 'status';
  }

  function tabFromHash(hash) {
    var raw = String(hash || '').replace(/^#\\/?/, '').replace(/^section-/, '');
    if (!raw || raw.indexOf('proposal=') === 0) return '';
    if (raw === 'audit' || raw === 'logs') return 'logs';
    if (raw === 'overview') return 'status';
    if (raw === 'tokens') return 'links';
    if (TAB_IDS.indexOf(raw) >= 0) return raw;
    return '';
  }

  function initialTabFromHash(hash) {
    if (readProposalHashIdFrom(hash)) return 'proposals';
    return tabFromHash(hash) || 'status';
  }

  function readProposalHashIdFrom(hash) {
    try {
      var m = String(hash || '').match(/^(?:#\\/proposals\\/([^/?#]+)\\/?$|#proposal=([^&]+))/);
      if (!m) return '';
      return decodeURIComponent(m[1] || m[2] || '');
    } catch (e) {
      return '';
    }
  }

  function replaceLocationHash(hash) {
    var next = '';
    if (hash) {
      next = hash.charAt(0) === '#' ? hash : '#' + hash;
    }
    if (String(location.hash || '') === next) return;
    try {
      history.replaceState(null, '', location.pathname + location.search + next);
    } catch (e) {
      location.hash = next;
    }
  }

  function clearProposalHighlight() {
    document.querySelectorAll('.proposal-detail.proposal-highlight').forEach(function (node) {
      node.classList.remove('proposal-highlight');
    });
  }

  var selectedLocationHash;
  function selectTab(target, options) {
    options = options || {};
    if (!target) return;
    if (target !== 'settings') cancelPublicUrlPoll();

    if (!options.skipHash) {
      if (options.proposalId && target === 'proposals') {
        replaceLocationHash('#/proposals/' + encodeURIComponent(String(options.proposalId)));
      } else {
        replaceLocationHash('#' + hashForTab(target));
      }
    }
    syncProposalRoute(target === 'proposals' ? readProposalHashIdFrom(location.hash) : '');
    document.querySelectorAll('nav.tabs button').forEach(function (b) {
      b.setAttribute('aria-current', b.getAttribute('data-tab') === target ? 'page' : 'false');
    });
    document.querySelectorAll('section.panel').forEach(function (sec) {
      sec.classList.toggle('active', sec.id === 'section-' + target);
      if (options.focusHeading && sec.id === 'section-' + target) {
        var heading = sec.querySelector('h1, h2');
        if (heading) heading.focus({ preventScroll: true });
      }
    });
    if (target !== 'proposals') {
      clearProposalHighlight();
    }
    selectedLocationHash = String(location.hash || '');
    // The detail view owns scrolling while a persistent proposal route is active.
    if (options.preserveScroll || (target === 'proposals' && readProposalHashIdFrom(location.hash))) return;
    window.scrollTo(0, 0);
    // Run after history traversal's scroll restoration and fragment scrolling.
    if (window.requestAnimationFrame) {
      window.requestAnimationFrame(function () { window.scrollTo(0, 0); });
    }
  }

  function loadTabData(target) {
    if (target === 'settings') loadSettings();
    if (target === 'oauth') loadOAuthTab();
    if (target === 'links') { loadLinks(); loadSettings(); }
    if (target === 'proposals') {
      var detailId = readProposalHashId();
      if (detailId) {
        showProposalDetail(detailId);
        if (!proposalsLoaded) loadProposals({ keepFlash: true });
      } else {
        showCachedProposalsList();
        loadProposals({ keepFlash: true });
      }
    }
    if (target === 'logs') {
      // Load proposals so older audit rows can resolve titles / flow labels.
      loadProposals();
      loadLogs();
    }
  }

  document.querySelectorAll('nav.tabs button').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var target = btn.getAttribute('data-tab');
      if (location.hash !== '#' + hashForTab(target)) {
        history.pushState(null, '', location.pathname + location.search + '#' + hashForTab(target));
      }
      selectTab(target, { skipHash: true, focusHeading: true });
      closeDashboardMenu(false);
      loadTabData(target);
    });
  });

  var TTL_PRESET_15M = 15 * 60;
  var TTL_PRESET_1H = 60 * 60;
  var TTL_PRESET_4H = 4 * 60 * 60;
  var TTL_PRESET_24H = 24 * 60 * 60;
  var TTL_PRESET_7D = 7 * 24 * 60 * 60;
  var TTL_MAX_GET_LINK = TTL_PRESET_24H;
  var TTL_MAX_REST_MCP = 30 * 24 * 60 * 60;
  var TTL_WARN_SECONDS = TTL_PRESET_24H;

  function linkKindSelected() {
    var kindSelect = $('link-kind');
    return normalizeLinkKind(kindSelect && kindSelect.value);
  }

  function maxTtlForKind(kind) {
    return kind === 'get_link' ? TTL_MAX_GET_LINK : TTL_MAX_REST_MCP;
  }

  function customTtlSecondsFromInputs() {
    var amountEl = $('link-ttl-custom-amount');
    var unitEl = $('link-ttl-custom-unit');
    var amount = amountEl ? Number(amountEl.value) : NaN;
    var unit = unitEl ? String(unitEl.value || 'hours') : 'hours';
    if (!Number.isFinite(amount) || amount <= 0) return null;
    var mult = unit === 'days' ? 86400 : (unit === 'minutes' ? 60 : 3600);
    return Math.floor(amount * mult);
  }

  function selectedTtlSeconds() {
    var sel = $('link-ttl-preset');
    var value = sel ? String(sel.value || '') : '3600';
    if (value === 'custom') {
      var custom = customTtlSecondsFromInputs();
      if (custom === null) return TTL_PRESET_1H;
      return custom;
    }
    var n = Number(value);
    if (!Number.isFinite(n) || n <= 0) return TTL_PRESET_1H;
    return Math.floor(n);
  }

  function applyTtlPresetValue(seconds) {
    var sel = $('link-ttl-preset');
    if (!sel) return;
    var asStr = String(seconds);
    var opt = sel.querySelector('option[value="' + asStr + '"]');
    if (opt && !opt.disabled && !opt.hidden) {
      sel.value = asStr;
      return;
    }
    sel.value = 'custom';
    var amountEl = $('link-ttl-custom-amount');
    var unitEl = $('link-ttl-custom-unit');
    if (seconds % 86400 === 0) {
      if (amountEl) amountEl.value = String(seconds / 86400);
      if (unitEl) unitEl.value = 'days';
    } else if (seconds % 3600 === 0) {
      if (amountEl) amountEl.value = String(seconds / 3600);
      if (unitEl) unitEl.value = 'hours';
    } else {
      if (amountEl) amountEl.value = String(Math.max(1, Math.round(seconds / 60)));
      if (unitEl) unitEl.value = 'minutes';
    }
  }

  function updateTtlUiState(opts) {
    opts = opts || {};
    var kind = linkKindSelected();
    var maxTtl = maxTtlForKind(kind);
    var sel = $('link-ttl-preset');
    var customRow = $('link-ttl-custom-row');
    var warn = $('link-ttl-warn');
    var resetNote = $('link-ttl-reset-note');
    var sevenDay = sel && sel.querySelector('option[value="' + TTL_PRESET_7D + '"]');
    if (sevenDay) {
      sevenDay.hidden = kind === 'get_link';
      sevenDay.disabled = kind === 'get_link';
    }
    // If 7d was selected then kind switched to get_link, move off the hidden option.
    if (kind === 'get_link' && sel && sel.value === String(TTL_PRESET_7D)) {
      applyTtlPresetValue(TTL_PRESET_1H);
      if (resetNote) {
        resetNote.hidden = false;
        resetNote.textContent = 'Expiry reset to 1 hour (GET links are capped at 24 hours).';
      }
      opts.keepResetNote = true;
    }
    if (customRow) {
      customRow.hidden = !(sel && sel.value === 'custom');
    }
    var seconds = selectedTtlSeconds();
    if (kind === 'get_link' && seconds > TTL_MAX_GET_LINK) {
      applyTtlPresetValue(TTL_PRESET_1H);
      seconds = TTL_PRESET_1H;
      if (customRow) customRow.hidden = true;
      if (resetNote) {
        resetNote.hidden = false;
        resetNote.textContent = 'Expiry reset to 1 hour (GET links are capped at 24 hours).';
      }
      opts.keepResetNote = true;
    } else if (resetNote && !opts.keepResetNote) {
      resetNote.hidden = true;
      resetNote.textContent = '';
    }
    if (seconds > maxTtl) {
      applyTtlPresetValue(maxTtl);
      seconds = maxTtl;
      if (customRow) customRow.hidden = !(sel && sel.value === 'custom');
    }
    if (warn) {
      var showWarn = kind !== 'get_link' && seconds > TTL_WARN_SECONDS;
      warn.hidden = !showWarn;
    }
  }

  function wireTtlControls() {
    var sel = $('link-ttl-preset');
    var kindSelect = $('link-kind');
    var amountEl = $('link-ttl-custom-amount');
    var unitEl = $('link-ttl-custom-unit');
    if (sel) sel.addEventListener('change', function () { updateTtlUiState(); });
    if (amountEl) amountEl.addEventListener('input', function () { updateTtlUiState({ keepResetNote: true }); });
    if (unitEl) unitEl.addEventListener('change', function () { updateTtlUiState({ keepResetNote: true }); });
    if (kindSelect) {
      kindSelect.addEventListener('change', function () {
        updateTtlUiState();
      });
    }
    updateTtlUiState();
  }

  function renderLinksManage() {
    var host = $('links-manage');
    if (!host) return;
    if (!aiOn) {
      host.innerHTML = '<p class="readonly-note">AI features are disabled — enable adminAuth or allowWithoutAdminAuth.</p>';
      return;
    }
    if (!canManage) {
      host.innerHTML = '<p class="readonly-note">Link management requires full admin permission (*).</p>';
      return;
    }
    host.innerHTML =
      '<form id="create-link-form">' +
      '<div class="row token-create-row">' +
      '<label>Channel<select id="link-kind" aria-label="Token channel">' +
      '<option value="get_link" selected>GET link (chat paste)</option>' +
      '<option value="rest">REST Bearer</option>' +
      '<option value="mcp">MCP token</option>' +
      '</select></label>' +
      '<label>Expires after<select id="link-ttl-preset" aria-label="Expires after">' +
      '<option value="' + TTL_PRESET_15M + '">15 minutes</option>' +
      '<option value="' + TTL_PRESET_1H + '" selected>1 hour</option>' +
      '<option value="' + TTL_PRESET_4H + '">4 hours</option>' +
      '<option value="' + TTL_PRESET_24H + '">24 hours</option>' +
      '<option value="' + TTL_PRESET_7D + '">7 days</option>' +
      '<option value="custom">Custom…</option>' +
      '</select></label>' +
      '<div id="link-ttl-custom-row" class="ttl-custom-row" hidden>' +
      '<label>Amount<input id="link-ttl-custom-amount" type="number" min="1" step="1" value="1" aria-label="Custom duration amount" /></label>' +
      '<label><span class="visually-hidden">Unit</span><select id="link-ttl-custom-unit" aria-label="Custom duration unit">' +
      '<option value="minutes">minutes</option>' +
      '<option value="hours" selected>hours</option>' +
      '<option value="days">days</option>' +
      '</select></label></div>' +
      '<label>Label (optional)<input id="link-label" type="text" maxlength="120" placeholder="e.g. Claude session" /></label>' +
      '<button type="submit" class="action">Create access token</button></div>' +
      '<p id="link-ttl-reset-note" class="ttl-reset-note" hidden></p>' +
      '<p id="link-ttl-warn" class="ttl-long-warn" hidden role="alert">' +
      'Long-lived tokens stay usable longer if they leak. Prefer the shortest expiry that works.' +
      '</p></form>' +
      '<div id="token-usage" class="token-usage" aria-live="polite">' +
      '<p id="token-usage-title" class="token-kind-label"></p>' +
      '<p id="token-usage-hint" class="muted"></p>' +
      '<div id="token-usage-mcp" class="mcp-setup-panel" hidden>' +
      '<div class="mcp-setup-tabs" role="tablist" aria-label="MCP client setup (example)" id="token-usage-tabs"></div>' +
      '<div id="token-usage-body" class="mcp-setup-body"></div>' +
      '</div>' +
      '<pre id="token-usage-block" class="token-copy-block"></pre>' +
      '<p class="muted token-usage-note">Replace &lt;YOUR_TOKEN&gt; with the token shown once after you create it. ' +
      'Tokens cannot be viewed again later — revoke and create a new one instead.</p>' +
      '</div>';
    wireTtlControls();
    var kindSel = $('link-kind');
    if (kindSel) kindSel.addEventListener('change', renderTokenUsage);
    renderTokenUsage();
    var createForm = $('create-link-form');
    if (createForm) {
      createForm.addEventListener('submit', onCreateLink);
    }
  }

`;
}

function pageClientScriptPartA2(): string {
  return `
  async function loadLinks(opts) {
    opts = opts || {};
    if (!aiOn || !canManage) {
      var dashLinksOff = $('dash-links');
      if (dashLinksOff && !aiOn) dashLinksOff.textContent = '—';
      return;
    }
    var list = $('links-list');
    var flash = $('links-flash');
    if (!opts.auto) showFlash(flash, '', true);
    var gen = beginLoad('links');
    try {
      var data = await api('/links');
      if (!isLatestLoad('links', gen)) return;
      var links = (data && data.links) || [];
      links.forEach(function (l) {
        if (l && l.id) cachedLinksById[l.id] = l;
      });
      var dashLinks = $('dash-links');
      if (dashLinks) dashLinks.textContent = String(links.length);
      var linksUnchanged = sameAsLastRender('links', JSON.stringify(links));
      if (opts.auto && linksUnchanged) return;
      if (!links.length) {
        list.innerHTML = '<div class="empty-state"><p class="empty-title">No active access links</p>' +
          '<p class="muted">Create a link above to give an AI temporary access to read flows and submit proposals.</p></div>';
        return;
      }
      list.innerHTML = '<table class="links-table"><thead><tr>' +
        '<th>Created</th><th>Kind</th><th>Last used</th><th>Label</th><th>Expires</th><th></th>' +
        '</tr></thead><tbody>' +
        links.map(function (l) {
          var kind = normalizeLinkKind(l.kind);
          return '<tr data-id="' + esc(l.id) + '" data-kind="' + esc(kind) + '">' +
            '<td>' + timeCell(l.createdAt) + '</td>' +
            '<td>' + kindBadgeHtml(kind) + '</td>' +
            '<td>' + timeCell(l.lastUsedAt) + '</td>' +
            '<td>' + esc(l.label || '—') + '</td>' +
            '<td>' + timeCell(l.expiresAt) + '</td>' +
            '<td class="row-actions">' +
            '<button type="button" class="action danger revoke-link" data-id="' + esc(l.id) + '">Revoke</button>' +
            '</td></tr>';
        }).join('') + '</tbody></table>';
      list.querySelectorAll('.revoke-link').forEach(function (btn) {
        btn.addEventListener('click', function () { revokeLink(btn.getAttribute('data-id')); });
      });
    } catch (e) {
      showFlash(flash, e.message || String(e), false);
    }
  }

  function revokeLink(id) {
    openConfirmDialog({
      title: 'Revoke access link',
      message: 'The AI will lose access immediately.',
      confirmLabel: 'Revoke',
      danger: true,
      onConfirm: function () { doRevokeLink(id); }
    });
  }

  async function doRevokeLink(id) {
    var flash = $('links-flash');
    try {
      await api('/links/' + encodeURIComponent(id), { method: 'DELETE' });
      showFlash(flash, 'Link revoked.', true);
      showToast('Link revoked.', true);
      loadLinks();
      loadLogs();
    } catch (e) {
      showFlash(flash, e.message || String(e), false);
      showToast(e.message || String(e), false);
    }
  }
`;
}

function pageClientScriptPartB(): string {
  return `

  function normalizeLinkKind(kind) {
    if (kind === 'rest' || kind === 'mcp' || kind === 'get_link') return kind;
    return 'get_link';
  }

  function kindBadgeHtml(kind) {
    var k = normalizeLinkKind(kind);
    var labels = {
      get_link: 'GET link',
      rest: 'REST Bearer',
      mcp: 'MCP token'
    };
    return '<span class="kind-badge kind-' + esc(k) + '" title="Token kind: ' + esc(k) + '">' +
      esc(labels[k] || k) + '</span>';
  }

  /**
   * Clipboard + flash text per token kind. get_link never suggests using the
   * path token as REST/MCP Bearer (those need separate rest/mcp tokens).
   */
  function restPromptForAi(token, base) {
    var tok = String(token || '');
    var auth = tok ? ('Authorization: Bearer ' + tok) : 'Authorization: Bearer <token>';
    return [
      'You have temporary Node-RED AI Access via REST.',
      '',
      'Base URL: ' + base,
      auth,
      '',
      'OpenAPI: ' + base + '/openapi.yaml',
      'Discovery guide: ' + base,
      '',
      'You may read flows and submit proposals. A human owner must approve every change before it is deployed.',
      '',
      'If you cannot send HTTP requests with custom headers (e.g. a web chat app), stop and ask the user to create a GET link instead; do not retry.'
    ].join('\\n');
  }

  function mcpSetupSnippets(token, rpcUrl) {
    var tok = String(token || 'aia_…');
    var authLine = 'Authorization: Bearer ' + tok;
    var claudeDesktop = JSON.stringify({
      mcpServers: {
        'node-red-ai-access': {
          url: rpcUrl,
          headers: { Authorization: 'Bearer ' + tok }
        }
      }
    }, null, 2);
    var cursorJson = JSON.stringify({
      mcpServers: {
        'node-red-ai-access': {
          url: rpcUrl,
          headers: { Authorization: 'Bearer ' + tok }
        }
      }
    }, null, 2);
    var vscodeJson = JSON.stringify({
      servers: {
        'node-red-ai-access': {
          type: 'http',
          url: rpcUrl,
          headers: { Authorization: 'Bearer ' + tok }
        }
      }
    }, null, 2);
    var claudeCli =
      'claude mcp add --transport http node-red-ai-access ' + rpcUrl +
      ' --header "Authorization: Bearer ' + tok + '"';
    var generic = [
      'MCP Streamable HTTP',
      'URL: ' + rpcUrl,
      authLine,
      '',
      'Send JSON-RPC over POST with Accept: application/json, text/event-stream.'
    ].join('\\n');
    return {
      'claude-desktop': { title: 'Claude Desktop', label: 'Copy Claude Desktop JSON', text: claudeDesktop },
      cursor: { title: 'Cursor', label: 'Copy Cursor mcp.json', text: cursorJson },
      vscode: { title: 'VS Code', label: 'Copy VS Code MCP JSON', text: vscodeJson },
      'claude-cli': { title: 'Claude Code CLI', label: 'Copy Claude Code CLI command', text: claudeCli },
      generic: { title: 'Streamable HTTP', label: 'Copy Streamable HTTP details', text: generic }
    };
  }

  var TOKEN_URL_BASE_KEY = 'ai-access.token-url-base';
  function tokenUrlBaseChoice() {
    try { return localStorage.getItem(TOKEN_URL_BASE_KEY) === 'public' ? 'public' : 'page'; }
    catch (e) { return 'page'; }
  }
  function tokenPublicBase() {
    return settingsData && settingsData.settings && settingsData.settings.publicBaseUrl || '';
  }
  function updateTokenUrlBase() {
    if (!$('token-url-base')) return;
    var available = !!tokenPublicBase();
    var page = $('token-url-base-page');
    var publicButton = $('token-url-base-public');
    publicButton.disabled = !available;
    publicButton.setAttribute('aria-disabled', String(!available));
    publicButton.title = available ? '' : 'Set a Public URL in Settings to use it here.';
    var choice = available ? tokenUrlBaseChoice() : 'page';
    if (!available) {
      try { localStorage.setItem(TOKEN_URL_BASE_KEY, 'page'); } catch (e) { /* storage unavailable */ }
    }
    [page, publicButton].forEach(function (button, index) {
      var value = index === 0 ? 'page' : 'public';
      button.setAttribute('aria-checked', String(choice === value));
      button.tabIndex = choice === value ? 0 : -1;
      button.onclick = function () {
        if (button.disabled) return;
        try { localStorage.setItem(TOKEN_URL_BASE_KEY, value); }
        catch (e) { /* storage unavailable */ }
        updateTokenUrlBase();
      };
      button.onkeydown = function (event) {
        if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].indexOf(event.key) === -1) return;
        event.preventDefault();
        var enabled = [page, publicButton].filter(function (option) { return !option.disabled; });
        if (!enabled.length) return;
        var next = event.key === 'Home' ? enabled[0]
          : event.key === 'End' ? enabled[enabled.length - 1]
          : enabled[(enabled.indexOf(button) + (event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 1) + enabled.length) % enabled.length];
        next.click();
        next.focus();
      };
    });
    renderTokenUsage();
  }

  function linkCopyMaterial(kind, token, url) {
    var origin = (typeof location !== 'undefined' && location.origin) ? location.origin : '';
    if (tokenUrlBaseChoice() === 'public' && tokenPublicBase()) origin = tokenPublicBase().replace(/\\/$/, '');
    var base = origin + apiBase;
    var rpc = origin + mcpRpc;
    var k = normalizeLinkKind(kind);
    var tok = String(token || '');
    if (k === 'rest') {
      var restPrompt = tok ? restPromptForAi(tok, base) : '';
      return {
        kind: 'rest',
        label: 'REST prompt for AI',
        buttonLabel: 'Copy REST prompt for AI',
        primary: restPrompt,
        hint: 'Paste this prompt into your AI. It includes the REST base URL, Bearer token, OpenAPI, and discovery guide. This is a rest token — not a chat GET link and not for /mcp/rpc.',
        flashOk: 'REST token created — copy the prompt for your AI.',
        copiedOk: 'Copied REST prompt for AI.',
        block: restPrompt || ('REST Bearer (kind=rest)\\nAuthorization: Bearer <token>\\nBase: ' + base),
        tokenDisplay: tok,
        showDev: true
      };
    }
    if (k === 'mcp') {
      var mcpPrimary = tok ? ('Authorization: Bearer ' + tok) : '';
      var snippets = mcpSetupSnippets(tok, rpc);
      var mcpSnippet = [
        'MCP token for /mcp/rpc (kind=mcp)',
        mcpPrimary,
        'POST ' + rpc,
        '',
        'Use the setup tabs above for client-specific config.',
        '',
        'If your AI app cannot add MCP servers, create a REST or GET link instead.'
      ].join('\\n');
      return {
        kind: 'mcp',
        label: 'MCP setup for /mcp/rpc',
        buttonLabel: 'Copy MCP Bearer header',
        primary: mcpPrimary,
        hint: 'Configure your MCP client with the tabs below (real host + token). This mcp token works only on POST /mcp/rpc — not as a chat GET link and not for REST.',
        flashOk: 'MCP token created — use a setup tab to copy client config.',
        copiedOk: 'Copied MCP Bearer header.',
        block: mcpSnippet,
        tokenDisplay: tok,
        showDev: true,
        mcpSnippets: snippets
      };
    }
    var getLink = tok
      ? (origin + (apiBase.replace(/\\/mcp\\/api\\/v1\\/?$/, '/mcp/a/') + tok))
      : (url ? origin + new URL(url, location.origin).pathname : '');
    return {
      kind: 'get_link',
      label: 'GET link (chat paste)',
      buttonLabel: 'Copy GET link for AI chat',
      primary: getLink,
      hint: 'Paste this GET link in your AI chat. It is get_link only — REST and MCP need separate tokens from this page. It is shown only once.',
      flashOk: 'GET link created.',
      copiedOk: 'Copied GET link for AI chat.',
      block: [
        'Self-contained GET link (kind=get_link, preferred for chat AIs that can only HTTP GET):',
        getLink,
        '',
        'Open that URL for markdown docs + token-scoped GET routes (status, flows, propose, drafts).',
        '',
        'This path token does not work as REST or MCP Bearer — create a REST Bearer or MCP token on this page for those clients.',
        '',
        'If you get 401 access_link_missing, access_link_invalid, token_expired, or wrong_token_kind, ask the user for a new token of the right kind.'
      ].join('\\n'),
      tokenDisplay: tok || getLink,
      showDev: true
    };
  }

  // Kept for page.test source assertions (get_link developer block).
  function accessLinkCopyText(token, url) {
    return linkCopyMaterial('get_link', token, url).block;
  }

  async function onCreateLink(ev) {
    ev.preventDefault();
    var flash = $('links-flash');
    var labelInput = $('link-label');
    var kindSelect = $('link-kind');
    var ttlSeconds = selectedTtlSeconds();
    var kind = normalizeLinkKind(kindSelect && kindSelect.value);
    var maxTtl = maxTtlForKind(kind);
    if (ttlSeconds > maxTtl) {
      showFlash(
        flash,
        kind === 'get_link'
          ? 'GET link expiry cannot exceed 24 hours.'
          : 'Token expiry cannot exceed 30 days for REST/MCP.',
        false
      );
      return;
    }
    var payload = { ttlSeconds: ttlSeconds, kind: kind };
    if (labelInput && labelInput.value.trim()) payload.label = labelInput.value.trim();
    try {
      var created = await api('/links', { method: 'POST', body: JSON.stringify(payload) });
      var createdKind = normalizeLinkKind(created.kind || kind);
      var material = linkCopyMaterial(createdKind, created.token || '', created.url || '');
      var modal = openTokenModal(material.label);
      // Each new token starts with "For developers" collapsed.
      var devDetails = $('token-dev-details');
      if (devDetails) devDetails.open = false;
      var kindLabel = $('token-kind-label');
      if (kindLabel) {
        kindLabel.hidden = false;
        kindLabel.textContent = material.label;
      }
      var tokenEl = $('token-value');
      if (tokenEl) tokenEl.textContent = material.tokenDisplay || '';
      var copyBlock = $('token-copy-block');
      if (copyBlock) {
        copyBlock.textContent = material.block;
      }
      var hint = $('token-docs-hint');
      if (hint) {
        hint.textContent = material.hint;
      }
      var devBlurb = $('token-dev-blurb');
      if (devBlurb) {
        if (createdKind === 'rest') {
          devBlurb.textContent = 'REST prompt + Bearer token.';
        } else if (createdKind === 'mcp') {
          devBlurb.textContent = 'MCP Bearer for /mcp/rpc.';
        } else {
          devBlurb.textContent = 'GET link details.';
        }
      }
      var copyBtn = $('token-copy-btn');
      var mcpPanel = $('mcp-setup-panel');
      if (createdKind === 'mcp') {
        if (copyBtn) copyBtn.hidden = true;
        if (mcpPanel) {
          mcpPanel.hidden = false;
          renderMcpSetupPanel(material.mcpSnippets || {}, flash);
        }
      } else {
        if (mcpPanel) {
          mcpPanel.hidden = true;
          var clearTabs = $('mcp-setup-tabs');
          var clearBody = $('mcp-setup-body');
          if (clearTabs) clearTabs.innerHTML = '';
          if (clearBody) clearBody.innerHTML = '';
        }
        if (copyBtn) {
          copyBtn.hidden = false;
          copyBtn.textContent = material.buttonLabel;
          copyBtn.classList.remove('copied');
          copyBtn.disabled = !material.primary;
          copyBtn.onclick = function () {
            var toCopy = material.primary;
            if (!toCopy) {
              showFlash(flash, 'Nothing to copy — create a new token.', false);
              return;
            }
            copyTextToClipboard(toCopy).then(function () {
              markCopied(copyBtn, flash, material.copiedOk);
              showToast(material.copiedOk, true);
            }).catch(function () {
              showFlash(flash, 'Clipboard unavailable — expand For developers and copy manually.', false);
            });
          };
        }
      }
      if (labelInput) labelInput.value = '';
      showInPageDialog(modal);
      showFlash(flash, material.flashOk, true);
      showToast(material.flashOk, true);
      loadLinks();
      loadLogs();
    } catch (e) {
      showFlash(flash, e.message || String(e), false);
      showToast(e.message || String(e), false);
    }
  }

  var TOKEN_PLACEHOLDER = '<YOUR_TOKEN>';

  /** Generic (placeholder-token) usage for the channel currently selected in the form. */
  function renderTokenUsage() {
    var kindSelect = $('link-kind');
    var kind = normalizeLinkKind(kindSelect && kindSelect.value);
    var material = linkCopyMaterial(kind, TOKEN_PLACEHOLDER, '');
    var titles = {
      get_link: 'How to use a GET link (chat paste)',
      rest: 'How to use a REST Bearer token',
      mcp: 'How to use an MCP token (/mcp/rpc)'
    };
    var hints = {
      get_link: 'Paste the GET link into your AI chat. It works only as a GET link — REST and MCP need their own tokens.',
      rest: 'Give your AI this prompt with the token filled in. The token works only for the REST API — not as a GET link or for /mcp/rpc.',
      mcp: 'Add Node-RED to your MCP client with one of these configs. The token works only on POST /mcp/rpc. If your AI app cannot add MCP servers, use a REST or GET link instead.'
    };
    var title = $('token-usage-title');
    if (title) title.textContent = titles[kind];
    var hint = $('token-usage-hint');
    if (hint) hint.textContent = hints[kind];
    var block = $('token-usage-block');
    var mcpPanel = $('token-usage-mcp');
    if (kind === 'mcp') {
      if (block) { block.textContent = ''; block.hidden = true; }
      if (mcpPanel) mcpPanel.hidden = false;
      renderMcpSetupPanel(material.mcpSnippets || {}, $('links-flash'), 'token-usage');
    } else {
      if (mcpPanel) mcpPanel.hidden = true;
      var tabs = $('token-usage-tabs');
      var tbody = $('token-usage-body');
      if (tabs) tabs.innerHTML = '';
      if (tbody) tbody.innerHTML = '';
      if (block) { block.hidden = false; block.textContent = kind === 'rest' ? material.primary : material.block; }
    }
  }

  /**
   * One-time modal holding the real token. Closing it (button, Done, or Esc)
   * empties the dialog so the token no longer exists in the DOM.
   */
  function openTokenModal(label) {
    var old = $('token-modal');
    if (old && old.parentNode) old.parentNode.removeChild(old);
    var dialog = document.createElement('dialog');
    dialog.id = 'token-modal';
    dialog.className = 'token-modal';
    dialog.setAttribute('aria-labelledby', 'token-modal-title');
    dialog.setAttribute('aria-describedby', 'token-modal-warning');
    dialog.innerHTML =
      '<form method="dialog" class="token-modal-form">' +
      '<div class="token-modal-head">' +
      '<h3 id="token-modal-title">' + esc(label || 'Access token created') + '</h3>' +
      '<button type="submit" value="close" class="action secondary token-modal-close" aria-label="Close">×</button>' +
      '</div>' +
      '<p id="token-modal-warning" class="token-modal-warning" role="alert"><strong>This is the only time the token is shown.</strong> ' +
      'Copy it now — it cannot be viewed again. If you lose it, revoke it and create a new one.</p>' +
      '<div id="token-once" class="token-once">' +
      '<p id="token-kind-label" class="token-kind-label" hidden></p>' +
      '<p id="token-docs-hint" class="muted"></p>' +
      '<button type="button" class="action copy-ai-primary" id="token-copy-btn">Copy GET link for AI chat</button>' +
      '<div id="mcp-setup-panel" class="mcp-setup-panel" hidden>' +
      '<p class="muted mcp-setup-fallback">If your AI app cannot add MCP servers, create a REST or GET link instead.</p>' +
      '<div class="mcp-setup-tabs" role="tablist" aria-label="MCP client setup" id="mcp-setup-tabs"></div>' +
      '<div id="mcp-setup-body" class="mcp-setup-body"></div>' +
      '</div>' +
      '<details class="advanced-block" id="token-dev-details">' +
      '<summary>For developers</summary>' +
      '<p id="token-dev-blurb" class="muted"></p>' +
      '<code id="token-value"></code>' +
      '<pre id="token-copy-block" class="token-copy-block"></pre>' +
      '</details></div>' +
      '<div class="row dialog-actions"><button type="submit" value="done" class="action">Done</button></div>' +
      '</form>';
    var opener = document.activeElement;
    var cleaned = false;
    function cleanup() {
      if (cleaned) return;
      cleaned = true;
      dialog.innerHTML = '';
      document.removeEventListener('keydown', onKey, true);
      if (dialog.parentNode) dialog.parentNode.removeChild(dialog);
      if (opener && typeof opener.focus === 'function') opener.focus();
    }
    function closeTokenModal() {
      // Native <dialog>: close() fires 'close' -> cleanup. Fallback (open attribute): clean up directly.
      if (typeof dialog.close === 'function' && dialog.open) dialog.close();
      cleanup();
    }
    function onKey(e) {
      if (e.key === 'Escape' || e.key === 'Esc') {
        e.preventDefault();
        closeTokenModal();
      }
    }
    dialog.addEventListener('close', cleanup);
    dialog.addEventListener('cancel', function (e) { e.preventDefault(); closeTokenModal(); });
    document.addEventListener('keydown', onKey, true);
    var form = dialog.querySelector('form');
    if (form) {
      form.addEventListener('submit', function (e) { e.preventDefault(); closeTokenModal(); });
    }
    document.body.appendChild(dialog);
    return dialog;
  }

  function renderMcpSetupPanel(snippets, flash, prefix) {
    var idp = prefix || 'mcp-setup';
    var tabsHost = $(idp + '-tabs');
    var body = $(idp + '-body');
    if (!tabsHost || !body) return;
    var keys = Object.keys(snippets);
    if (!keys.length) {
      tabsHost.innerHTML = '';
      body.innerHTML = '';
      return;
    }
    var active = keys[0];
    function paint() {
      tabsHost.innerHTML = keys.map(function (key) {
        var sn = snippets[key];
        var selected = key === active;
        return '<button type="button" class="mcp-setup-tab' + (selected ? ' is-active' : '') +
          '" role="tab" aria-selected="' + (selected ? 'true' : 'false') +
          '" data-mcp-tab="' + esc(key) + '">' + esc(sn.title) + '</button>';
      }).join('');
      var sn = snippets[active];
      body.innerHTML =
        '<pre class="mcp-setup-snippet" id="' + idp + '-snippet">' + esc(sn.text) + '</pre>' +
        '<button type="button" class="action" id="' + idp + '-copy">' + esc(sn.label) + '</button>';
      tabsHost.querySelectorAll('[data-mcp-tab]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          active = btn.getAttribute('data-mcp-tab') || keys[0];
          paint();
        });
      });
      var copyBtn = $(idp + '-copy');
      if (copyBtn) {
        copyBtn.onclick = function () {
          copyTextToClipboard(sn.text).then(function () {
            markCopied(copyBtn, flash, 'Copied ' + sn.title + ' setup.');
            showToast('Copied ' + sn.title + ' setup.', true);
          }).catch(function () {
            showFlash(flash, 'Clipboard unavailable — copy the snippet manually.', false);
          });
        };
      }
    }
    paint();
  }

  function proposalFlowId(p) {
    return (p && (p.flowId || (p.payload && p.payload.flowId))) || '';
  }

  function flowLabelOf(p) {
    if (p && p.flowLabel) return String(p.flowLabel);
    var flow = (p && p.payload && p.payload.flow) || {};
    var base = (p && p.baseFlow) || {};
    if (flow.label) return String(flow.label);
    if (base.label) return String(base.label);
    var flowId = proposalFlowId(p);
    if (flowId && cachedFlowLabels[flowId]) return String(cachedFlowLabels[flowId]);
    return '';
  }

  function proposalTechSummary(p) {
    var flow = (p.payload && p.payload.flow) || {};
    var nodes = Array.isArray(flow.nodes) ? flow.nodes.length : 0;
    var configs = Array.isArray(flow.configs) ? flow.configs.length : 0;
    var label = flowLabelOf(p) || flow.label || '—';
    return 'flow id ' + (p.payload && p.payload.flowId ? p.payload.flowId : '?') +
      ' · label ' + label +
      ' · nodes ' + nodes +
      ' · configs ' + configs;
  }

  function plainDiffSentence(diff, flowLabel) {
    if (!diff || !diff.summary) return '';
    if (proposalHasNoNetChange(diff)) return 'Nothing changes in the live flow';
    var sum = diff.summary;
    var parts = [];
    if (sum.added) parts.push('Adds ' + sum.added + (sum.added === 1 ? ' node' : ' nodes'));
    if (sum.removed) parts.push((parts.length ? 'removes ' : 'Removes ') + sum.removed +
      (sum.removed === 1 ? ' node' : ' nodes'));
    if (sum.modified) parts.push((parts.length ? 'changes ' : 'Changes ') + sum.modified +
      (sum.modified === 1 ? ' node' : ' nodes'));
    if (sum.moved) parts.push((parts.length ? 'moves ' : 'Moves ') + sum.moved +
      (sum.moved === 1 ? ' node' : ' nodes'));
    if ((sum.tabChanges || []).length) parts.push('Changes flow settings');
    if (!parts.length) parts.push('No changes');
    var sentence = parts.join(', ');
    if (flowLabel) sentence += ' in ' + flowLabel;
    return sentence;
  }

  // Keep in sync with isLargeDelete() in proposal-diff.ts (>50% nodes removed).
  function isLargeDelete(diff) {
    if (!diff || !diff.summary) return false;
    var before = Number(diff.summary.beforeNodeCount) || 0;
    var removed = Number(diff.summary.removed) || 0;
    if (before <= 0 || removed <= 0) return false;
    return removed / before > 0.5;
  }

  /**
   * Destructive enough to need an in-page confirm: any node deletes, a
   * cleared/replaced flow, or soft validation warnings (scaffold gaps).
   * Small add/modify-only edits without warnings stay one-click.
   */
  function needsApproveConfirm(diff, proposal) {
    if (proposal && Array.isArray(proposal.restoredSecrets) && proposal.restoredSecrets.length) return true;
    if (proposalWarnings(proposal, diff).length > 0) return true;
    if (!diff || !diff.summary) return false;
    var removed = Number(diff.summary.removed) || 0;
    var before = Number(diff.summary.beforeNodeCount) || 0;
    var after = Number(diff.summary.afterNodeCount) || 0;
    if (removed > 0) return true;
    if (before > 0 && after === 0) return true;
    return false;
  }

  /** Soft validation notes from the proposal and/or its diff. */
  function proposalWarnings(proposal, diff) {
    var all = (proposal && Array.isArray(proposal.warnings) ? proposal.warnings : [])
      .concat(diff && Array.isArray(diff.warnings) ? diff.warnings : []);
    var seen = {};
    return all.filter(function (w) {
      var key = JSON.stringify([w.code, w.nodeId, w.property, w.error]);
      if (seen[key]) return false;
      seen[key] = true; return true;
    });
  }

  /**
   * Fields where a [REDACTED] placeholder was restored to the live secret,
   * plus a strong banner when that node's destination or code changed.
   */
  var SECRET_WARN_CODES = ['secret_destination_changed', 'secret_node_code_changed',
    'secret_wires_changed', 'secret_scope_changed', 'outbound_node_changed', 'secret_tab_changed',
    'secret_reference_added', 'secret_may_revert'];
  function renderReviewWarnings(p, diff) {
    if (proposalHasNoNetChange(diff)) return '';
    var warnings = proposalWarnings(p, diff);
    var security = warnings.filter(function (w) { return SECRET_WARN_CODES.indexOf(w.code) >= 0; });
    var config = warnings.filter(function (w) { return SECRET_WARN_CODES.indexOf(w.code) < 0; });
    var fields = p && Array.isArray(p.restoredSecrets) ? p.restoredSecrets : [];
    var count = warnings.length + fields.length;
    if (!count) return '';
    return '<aside class="proposal-warnings review-warnings" role="' + (security.length ? 'alert' : 'status') + '">' +
      '<h3>Review notes (' + count + ')</h3>' +
      renderValidationWarnings(security, { title: 'Security review (' + security.length + ')' }) +
      (fields.length ? '<details class="restored-secrets"><summary>Secrets retained from the live flow (' + fields.length + ')</summary><ul>' + fields.map(function (f) {
        return '<li><code>' + esc(f.nodeId) + '</code> · ' + esc(f.property) + '</li>';
      }).join('') + '</ul></details>' : '') +
      renderValidationWarnings(config, { title: 'Needs configuration (' + config.length + ')' }) + '</aside>';
  }

  function renderValidationWarnings(warnings, opts) {
    if (!warnings || !warnings.length) return '';
    opts = opts || {};
    var title = opts.title || ('Needs configuration (' + warnings.length + ')');
    var extraClass = opts.className ? ' ' + opts.className : '';
    var items = warnings.map(function (w) {
      var code = w && w.code ? String(w.code) : '';
      var msg = w && w.error ? String(w.error) : 'Configuration needed before deploy';
      return '<li>' +
        (code ? '<span class="warn-code">' + esc(code) + '</span> — ' : '') +
        esc(msg) +
        '</li>';
    }).join('');
    return '<div class="proposal-warnings' + extraClass + '" role="status">' +
      '<p class="proposal-warnings-title">' + esc(title) + '</p>' +
      '<ul>' + items + '</ul>' +
      '</div>';
  }

  function formatDiffActionSummary(diff) {
    var s = (diff && diff.summary) || {};
    var parts = [];
    var added = Number(s.added) || 0;
    var modified = Number(s.modified) || 0;
    var moved = Number(s.moved) || 0;
    var removed = Number(s.removed) || 0;
    if (added) parts.push(added === 1 ? '1 add' : added + ' adds');
    if (modified) parts.push(modified === 1 ? '1 change' : modified + ' changes');
    if (moved) parts.push(moved === 1 ? '1 move' : moved + ' moves');
    if (removed) parts.push(removed === 1 ? '1 delete' : removed + ' deletes');
    if (!parts.length) {
      var before = Number(s.beforeNodeCount) || 0;
      var after = Number(s.afterNodeCount) || 0;
      if (before > 0 && after === 0) return 'Replaces or clears the flow (' + before + ' nodes removed).';
      return 'Review this change before deploying.';
    }
    return 'Summary: ' + parts.join(' · ') + '.';
  }

  function proposalIsStale(p) {
    if (!p || (p.status !== 'pending' && p.status !== 'conflict')) return false;
    var cached = proposalDiffCache[p.id];
    var rebase = (cached && cached.rebase) || p.rebase;
    return p.status === 'conflict' || !!(rebase && rebase.state === 'conflict');
  }

  function formatPendingBadgeText(live, stale) {
    var parts = [];
    if (live > 0) parts.push(live + ' to review');
    if (stale > 0) parts.push(stale + ' conflict' + (stale === 1 ? '' : 's'));
    return parts.length ? parts.join(' · ') : '0';
  }

  // Keep in sync with shouldRefreshDisplayTitle / titleFromDiffSummary in proposal-present.ts.
  function shouldRefreshDisplayTitle(storedTitle, removedCount) {
    var t = String(storedTitle || '').trim();
    if (!t) return true;
    if (t.indexOf('[object Object]') !== -1) return true;
    if (/^Update(\\s|$)/i.test(t)) return true;
    if (removedCount > 0 && !/^Replace\\b/i.test(t)) return true;
    return false;
  }

  function pluralNodes(n) {
    return n === 1 ? 'node' : 'nodes';
  }

  var disambiguatedTitleCache = {};

  function fmtClockHm(iso) {
    try {
      var d = new Date(iso);
      if (Number.isNaN(d.getTime())) return '';
      var hh = String(d.getHours()).padStart(2, '0');
      var mm = String(d.getMinutes()).padStart(2, '0');
      return hh + ':' + mm;
    } catch (e) {
      return '';
    }
  }

  /**
   * When two cards share a base title (live or stale), append · HH:mm from
   * createdAt — never the relative "12h ago" label. If clock times collide, #1/#2.
   * Keep in sync with buildDisambiguatedTitleMap in title-disambiguate.ts.
   */
  function buildDisambiguatedTitles(proposals) {
    var map = {};
    var groups = {};
    (proposals || []).forEach(function (p) {
      if (!p || !p.id) return;
      // Prefer diff-derived titles so stale + live with the same summary collide.
      var base = displayTitleForProposal(p, proposalDiffCache[p.id]);
      map[p.id] = base;
      if (!groups[base]) groups[base] = [];
      groups[base].push(p);
    });
    Object.keys(groups).forEach(function (base) {
      var list = groups[base];
      if (list.length < 2) return;
      var timed = {};
      list.forEach(function (p) {
        var hm = fmtClockHm(p.createdAt);
        var withTime = hm ? base + ' · ' + hm : base;
        if (!timed[withTime]) timed[withTime] = [];
        timed[withTime].push(p);
      });
      Object.keys(timed).forEach(function (t) {
        var group = timed[t];
        if (group.length === 1) {
          map[group[0].id] = t;
          return;
        }
        group.sort(function (a, b) {
          var ca = String(a.createdAt || '');
          var cb = String(b.createdAt || '');
          if (ca !== cb) return ca < cb ? -1 : 1;
          return String(a.id).localeCompare(String(b.id));
        });
        group.forEach(function (p, i) {
          map[p.id] = t + ' #' + (i + 1);
        });
      });
    });
    return map;
  }

  function titleForProposalCard(p) {
    if (p && p.id && disambiguatedTitleCache[p.id]) {
      return disambiguatedTitleCache[p.id];
    }
    return displayTitleForProposal(p, proposalDiffCache[p && p.id]);
  }

  /** True when this card's heading was clock-disambiguated (not relative time). */
  function titleWasDisambiguated(p) {
    if (!p || !p.id || !disambiguatedTitleCache[p.id]) return false;
    var base = displayTitleForProposal(p, proposalDiffCache[p.id]);
    return disambiguatedTitleCache[p.id] !== base;
  }

  function displayTitleForProposal(p, diff) {
    var stored = p.title || (p.displayName ? titleFromDisplayName(p.displayName) : '');
    var flowLabel = flowLabelOf(p);
    if (!diff || !diff.summary) {
      return stored || (flowLabel ? 'Update ' + flowLabel : 'Proposal');
    }
    var sum = diff.summary;
    var removed = Number(sum.removed) || 0;
    var added = Number(sum.added) || 0;
    var modified = Number(sum.modified) || 0;
    var moved = Number(sum.moved) || 0;
    if (!shouldRefreshDisplayTitle(stored, removed)) {
      return stored;
    }
    var firstType = '';
    if (diff.added && diff.added[0] && typeof diff.added[0].type === 'string') {
      firstType = diff.added[0].type.trim();
    }
    if (removed > 0) {
      var parts = ['deletes ' + removed + ' ' + pluralNodes(removed)];
      if (added === 1 && firstType) parts.push('adds 1 ' + firstType);
      else if (added > 0) parts.push('adds ' + added + ' ' + pluralNodes(added));
      if (modified > 0) parts.push('edits ' + modified + ' ' + pluralNodes(modified));
      if (moved > 0) parts.push('moves ' + moved + ' ' + pluralNodes(moved));
      return (flowLabel ? 'Replace ' + flowLabel : 'Replace flow') + ': ' + parts.join(', ');
    }
    var total = added + modified + moved;
    if (total === 0) return flowLabel ? 'Update ' + flowLabel : 'Update flow';
    if (total === 1 && added === 1 && firstType) {
      return 'Add ' + firstType + ' node';
    }
    if (total === 1 && moved === 1) {
      return flowLabel ? 'Move node in ' + flowLabel : 'Move node';
    }
    if (total === 1 && modified === 1) {
      return flowLabel ? 'Edit node in ' + flowLabel : 'Edit node';
    }
    return flowLabel ? total + ' changes in ' + flowLabel : total + ' changes';
  }

  function countPendingBuckets() {
    var pending = cachedProposals.filter(function (p) { return (p.status === 'pending' || p.status === 'conflict'); });
    var stale = 0;
    pending.forEach(function (p) {
      if (proposalIsStale(p)) stale += 1;
    });
    return {
      pending: pending.length,
      live: pending.length - stale,
      stale: stale,
      decided: Math.max(decidedTotal, cachedProposals.filter(function (p) { return (p.status !== 'pending' && p.status !== 'conflict'); }).length)
    };
  }
`;
}

function pageClientScriptPartBDiff(): string {
  return `
  var DIFF_MODE_KEY = 'ai-access-diff-mode';
  var DIFF_SPLIT_MIN_PX = ${DIFF_SPLIT_MIN_PX};
  var PRESENCE_SHORT_TEXT_MAX = ${PRESENCE_SHORT_TEXT_MAX};
  var LINE_DIFF_CODE_KEYS = ${JSON.stringify(LINE_DIFF_CODE_KEYS)};
  function defaultDiffModeFromViewport() {
    // Side-by-side on wide screens; unified only below the narrow breakpoint.
    if (typeof window === 'undefined' || !window.matchMedia) return 'unified';
    return window.matchMedia('(min-width: ' + DIFF_SPLIT_MIN_PX + 'px)').matches
      ? 'split' : 'unified';
  }
  function getDiffMode() {
    if (typeof window !== 'undefined' && window.innerWidth && window.innerWidth < 700) return 'unified';
    try {
      var v = localStorage.getItem(DIFF_MODE_KEY);
      if (v === 'unified' || v === 'split') return v;
    } catch (e) { /* ignore */ }
    return defaultDiffModeFromViewport();
  }
  function setDiffMode(mode) {
    try { localStorage.setItem(DIFF_MODE_KEY, mode); } catch (e) { /* ignore */ }
  }

  function diffHeaders(conflict) {
    return conflict ? ['LIVE (IN EDITOR)', 'AI PROPOSED'] : ['BEFORE', 'AFTER (PROPOSED)'];
  }

  function renderUnifiedTextDiff(ch, conflict, choice) {
    var beforeLn = 0, afterLn = 0;
    var lines = (ch.lines || []).map(function (line) {
      var oldNo = '', newNo = '', kind = 'equal', sign = ' ';
      if (line.op !== 'add') { beforeLn += 1; oldNo = beforeLn; }
      if (line.op !== 'remove') { afterLn += 1; newNo = afterLn; }
      if (line.op === 'add') { kind = 'ins'; sign = '+'; }
      if (line.op === 'remove') { kind = 'del'; sign = '-'; }
      var selectedClass = choice && kind !== 'equal' ? (kind === (choice === 'proposed' ? 'ins' : 'del') ? ' chosen-line' : ' rejected') : '';
      return '<div class="unifiedline ' + kind + selectedClass + '"><i>' + oldNo + '</i><i>' + newNo +
        '</i><b>' + sign + '</b><span>' + esc(line.text) + '</span></div>';
    }).join('');
    return '<div class="unified" role="region" aria-label="Unified line diff for ' + esc(ch.key) + '">' +
      '<div class="diffhead">' + diffHeaders(conflict).join(' → ') + '</div><div class="diffscroll">' + lines + '</div></div>';
  }

  /**
   * Pair remove/add runs so large replaces (many removes then many adds) show
   * BEFORE and AFTER content side-by-side — keep in sync with alignSplitDiffLines.
   */
  function alignSplitDiffLines(lines) {
    var rows = [];
    var i = 0;
    while (i < lines.length) {
      var line = lines[i];
      if (!line) { i += 1; continue; }
      if (line.op === 'equal') {
        rows.push({ left: line, right: line });
        i += 1;
        continue;
      }
      var removes = [];
      while (i < lines.length && lines[i] && lines[i].op === 'remove') {
        removes.push(lines[i]);
        i += 1;
      }
      var adds = [];
      while (i < lines.length && lines[i] && lines[i].op === 'add') {
        adds.push(lines[i]);
        i += 1;
      }
      var n = Math.max(removes.length, adds.length);
      for (var k = 0; k < n; k += 1) {
        rows.push({ left: removes[k] || null, right: adds[k] || null });
      }
    }
    return rows;
  }

  function renderSplitTextDiff(ch, conflict, choice) {
    var beforeLn = 0, afterLn = 0;
    function cell(line, number) {
      var kind = !line ? 'filler' : line.op === 'add' ? 'ins' : line.op === 'remove' ? 'del' : 'equal';
      var sign = kind === 'ins' ? '+' : kind === 'del' ? '-' : ' ';
      return '<div class="diffcol line ' + kind + (choice && kind === (choice === 'proposed' ? 'ins' : 'del') ? ' chosen-line' : '') + '"><i>' + (line ? number : '') + '</i><b>' + sign + '</b><span>' + (line ? esc(line.text) : '') + '</span></div>';
    }
    var rows = alignSplitDiffLines(ch.lines || []).map(function (row) {
      if (row.left) beforeLn += 1;
      if (row.right) afterLn += 1;
      // Both cells share the grid row height, including when only one wraps.
      return '<div class="diffrow">' + cell(row.left, beforeLn) + cell(row.right, afterLn) + '</div>';
    }).join('');
    return '<div class="shareddiff"' + (choice ? ' data-chosen="' + esc(choice) + '"' : '') + ' role="region" aria-label="Side-by-side line diff for ' + esc(ch.key) + '">' +
      '<div class="diffscroll"><div class="diffrow diffheaders">' + diffHeaders(conflict).map(function (heading) {
        return '<div class="diffhead">' + heading + '</div>';
      }).join('') + '</div>' + rows + '</div></div>';
  }

`;
}

function pageClientScriptPartBDiffPresence(): string {
  return `
  function isCollapsiblePresenceText(value) {
    var s = String(value == null ? '' : value);
    if (s.indexOf('\\n') >= 0) return true;
    return s.length > PRESENCE_SHORT_TEXT_MAX;
  }

  function renderHtmlPreviewBlock(text) {
    // Sandboxed preview: no allow-scripts (and no other allow-* tokens).
    var srcdoc = String(text == null ? '' : text)
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;');
    return '<div class="presence-preview-host" hidden>' +
      '<iframe class="presence-preview-frame" sandbox="" referrerpolicy="no-referrer" ' +
      'title="HTML preview" srcdoc="' + srcdoc + '"></iframe></div>';
  }

  function renderPresenceProperty(p) {
    var labelHtml = fieldLabelHtml(p.key);
    if (p.kind === 'text') {
      var text = String(p.value == null ? '' : p.value);
      var previewToggle = '';
      var previewBlock = '';
      if (p.preview === 'html') {
        previewToggle =
          '<button type="button" class="presence-preview-toggle" aria-pressed="false">' +
          'Preview</button>';
        previewBlock = renderHtmlPreviewBlock(text);
      }
      if (isCollapsiblePresenceText(text)) {
        return '<details class="presence-text"><summary>' + labelHtml +
          ' <span class="muted">(' + text.split('\\n').length + ' lines)</span></summary>' +
          '<div class="presence-text-toolbar">' + previewToggle + '</div>' +
          previewBlock +
          '<pre class="presence-pre">' + esc(text) + '</pre></details>';
      }
      // Short single-line fields (format, syntax, …) stay inline expanded.
      return '<div class="prop-change">' + labelHtml + ': ' +
        '<code class="presence-inline">' + esc(text) + '</code></div>';
    }
    // Wires (and other readable strings) stay as plain text, not JSON-quoted.
    if (typeof p.value === 'string') {
      return '<div class="prop-change">' + labelHtml + ': ' +
        '<code class="presence-inline">' + esc(p.value) + '</code></div>';
    }
    return '<div class="prop-change">' + labelHtml + ': ' +
      '<code class="presence-inline">' + esc(JSON.stringify(p.value)) + '</code></div>';
  }

  function renderPresenceNode(n, kind, p, snapshotNodes) {
    var open = kind === 'added' ? ' open' : '';
    var summaryText = n.summary
      ? esc(n.summary)
      : ((kind === 'added' ? 'Node added' : 'Node removed') +
        (n.name ? ' · ' + esc(n.name) : '') +
        ' · ' + esc(n.type || '?'));
    var keyFields = (n.keyFields || []).map(renderPresenceProperty).join('');
    var allProps = (n.properties || []).map(renderPresenceProperty).join('');
    var body =
      (keyFields ? '<div class="presence-key-fields">' + keyFields + '</div>' : '') +
      '<details class="presence-all-props">' +
      '<summary>All properties</summary>' +
      '<div class="presence-all-body">' +
      (allProps || '<p class="muted">No properties.</p>') +
      '</div></details>';
    // Hide raw node ids when the sentence summary already names the change.
    var idHint = n.summary
      ? ''
      : (' <span class="muted tip-id" title="' + esc(n.id) + '">' + tipId(n.id, 8) + '</span>');
    return '<details class="node-presence node-' + kind + '"' + open + '>' +
      '<summary><span class="presence-summary-text">' + summaryText + '</span>' +
      idHint +
      (kind === 'removed' ? ' ' + proposalNodeJump(p, n.id, snapshotNodes) : '') +
      '</summary>' +
      '<div class="presence-body">' + body + '</div></details>';
  }

  function bindPresencePreviewToggles(host) {
    if (!host) return;
    host.querySelectorAll('.presence-preview-toggle').forEach(function (btn) {
      if (btn.getAttribute('data-bound') === '1') return;
      btn.setAttribute('data-bound', '1');
      btn.addEventListener('click', function () {
        var wrap = btn.closest('.presence-text') || btn.parentElement;
        if (!wrap) return;
        var preview = wrap.querySelector('.presence-preview-host');
        var code = wrap.querySelector('.presence-pre');
        if (!preview) return;
        var show = preview.hasAttribute('hidden');
        if (show) {
          preview.removeAttribute('hidden');
          if (code) code.setAttribute('hidden', '');
          btn.setAttribute('aria-pressed', 'true');
          btn.textContent = 'Code';
        } else {
          preview.setAttribute('hidden', '');
          if (code) code.removeAttribute('hidden');
          btn.setAttribute('aria-pressed', 'false');
          btn.textContent = 'Preview';
        }
      });
    });
  }
`;
}

function pageClientScriptPartBDiffView(): string {
  return `
  function isLongTextProperty(key, before, after) {
    return LINE_DIFF_CODE_KEYS.indexOf(key) >= 0 ||
      [before, after].some(function (value) {
        return typeof value === 'string' && isCollapsiblePresenceText(value);
      });
  }

  function textChangeValue(ch, side) {
    if (ch[side] !== undefined) return ch[side];
    // Summary responses omit full values; recover short text from the line data.
    return (ch.lines || []).filter(function (line) {
      return line.op !== (side === 'before' ? 'add' : 'remove');
    }).map(function (line) { return line.text; }).join('\\n');
  }

  function textChangeLineCount(ch) {
    return (ch.lines || []).length;
  }

  function isLargeTextChange(ch) {
    if (ch.kind !== 'text') return false;
    // Prefer byte sizes from the API (summary omits full before/after strings).
    var beforeB = typeof ch.beforeBytes === 'number'
      ? ch.beforeBytes
      : (typeof ch.before === 'string' ? ch.before.length : 0);
    var afterB = typeof ch.afterBytes === 'number'
      ? ch.afterBytes
      : (typeof ch.after === 'string' ? ch.after.length : 0);
    var lines = textChangeLineCount(ch);
    return beforeB >= 20000 || afterB >= 20000 || lines >= 80;
  }

  function renderDiffModeToggle(mode, conflict) {
    var attr = conflict ? 'data-conflict-diff-mode' : 'data-diff-mode';
    return '<div class="diff-mode-toggle diffmodes" role="group" aria-label="Diff layout">' +
      '<button type="button" ' + attr + '="split" aria-pressed="' + (mode === 'split' ? 'true' : 'false') + '">Split</button>' +
      '<button type="button" ' + attr + '="unified" aria-pressed="' + (mode === 'unified' ? 'true' : 'false') + '">Unified</button></div>';
  }

  function renderPropertyChange(ch, mode, conflict, choice) {
    var labelHtml = fieldLabelHtml(ch.key);
    var before = ch.kind === 'text' ? textChangeValue(ch, 'before') : ch.before;
    var after = ch.kind === 'text' ? textChangeValue(ch, 'after') : ch.after;
    // Keep line-diff panes separate from the short/scalar property markup below.
    if (ch.kind === 'text' && isLongTextProperty(ch.key, before, after)) {
      var body = mode === 'split' ? renderSplitTextDiff(ch, conflict, choice) : renderUnifiedTextDiff(ch, conflict, choice);
      var added = (ch.lines || []).filter(function (line) { return line.op === 'add'; }).length;
      var summary = '<div class="fieldsummary"><span>Field <code>' + esc(ch.key) + '</code> · ' +
        (conflict ? 'changed on both sides' : added + ' added lines') + '</span>' + renderDiffModeToggle(mode, conflict) + '</div>';
      var lineCount = textChangeLineCount(ch);
      if (isLargeTextChange(ch)) {
        var lineLabel = lineCount > 0 ? (lineCount + '-line change') : 'large text change';
        body = '<details class="large-diff-details"><summary class="large-diff-btn">Show ' + esc(lineLabel) + '</summary>' + body + '</details>';
      }
      return '<div class="prop-change">' + summary + body + '</div>';
    }
    if (mode === 'split') {
      return '<div class="prop-change">' + labelHtml +
        '<div class="prop-change-scalar split">' +
        '<div class="scalar-side"><span class="side-label">Before</span>' +
        '<code class="diff-before" title="before">' + esc(JSON.stringify(before)) + '</code></div>' +
        '<span class="scalar-arrow" aria-hidden="true">→</span>' +
        '<div class="scalar-side"><span class="side-label">After</span>' +
        '<code class="diff-after" title="after">' + esc(JSON.stringify(after)) + '</code></div>' +
        '</div></div>';
    }
      return '<div class="prop-change">' + labelHtml + ': ' +
      '<code class="diff-before" title="before">' + esc(JSON.stringify(before)) + '</code>' +
      ' → <code class="diff-after" title="after">' + esc(JSON.stringify(after)) + '</code></div>';
  }
`;
}

function pageClientScriptPartBDiffView2(): string {
  return `
  function renderDiffSections(sections, mode, emptyMsg, selected, p, snapshotNodes) {
    var parts = sections.summary && (sections.summary.tabChanges || []).length
      ? '<p>Flow settings changed: ' + esc(sections.summary.tabChanges.join(', ')) + '</p>' : '';
    if (sections.tabProperties && sections.tabProperties.length) {
      parts += sections.tabProperties.map(function (ch) { return renderPropertyChange(ch, mode); }).join('');
    }
    if (sections.added && sections.added.length) {
      parts += '<div class="diff-section">' + (selected ? '' : '<h4>Added nodes</h4>') +
        sections.added.map(function (n) { return renderPresenceNode(n, 'added', p, snapshotNodes); }).join('') +
        '</div>';
    }
    if (sections.removed && sections.removed.length) {
      parts += '<div class="diff-section">' + (selected ? '' : '<h4>Removed nodes</h4>') +
        sections.removed.map(function (n) { return renderPresenceNode(n, 'removed', p, snapshotNodes); }).join('') +
        '</div>';
    }
    if (sections.moved && sections.moved.length) {
      parts += '<div class="diff-section">' + (selected ? '' : '<h4>Moved nodes</h4>') +
        sections.moved.map(function (n) {
          function position(point) { return '(' + esc(point.x) + ', ' + esc(point.y) + ')'; }
          return '<div class="moved-node"><strong>' + esc(n.name || n.type) + '</strong> ' +
            '<span class="moved-position">' + position(n.before) + ' → ' + position(n.after) + '</span> ' +
            proposalNodeJump(p, n.id, snapshotNodes) + '</div>';
        }).join('') + '</div>';
    }
    if (sections.modified && sections.modified.length) {
      parts += '<div class="diff-section">' + (selected ? '' : '<h4>Modified nodes</h4>') +
        sections.modified.map(function (m) {
          var heading = m.summary
            ? esc(m.summary)
            : ((m.name ? esc(m.name) + ' · ' : '') + esc(m.type || '?'));
          // Hide raw ids when the sentence heading already describes the node.
          var idHint = m.summary
            ? ''
            : (' <span class="muted tip-id" title="' + esc(m.id) + '">' + tipId(m.id, 8) + '</span>');
          return '<div class="modified-node">' +
            (selected ? '' : '<div class="modified-heading">' + heading + idHint + ' ' +
            proposalNodeJump(p, m.id, snapshotNodes) + '</div>') +
            (m.changes || []).map(function (ch) { return renderPropertyChange(ch, mode); }).join('') +
            '</div>';
        }).join('') + '</div>';
    }
    if (!parts) {
      parts = '<p class="muted">' + esc(emptyMsg) + '</p>';
    }
    return parts;
  }

  function diffHasChanges(diff) {
    if (!diff || !diff.summary) return false;
    var sum = diff.summary;
    return !!(sum.added || sum.removed || sum.modified || sum.moved || (sum.tabChanges || []).length);
  }
  function proposalHasNoNetChange(diff) {
    return !!(diff && diff.rebase && diff.rebase.state !== 'conflict' &&
      diff.vsCurrent && diff.vsCurrent.summary && !diffHasChanges(diff.vsCurrent));
  }
  function diffComparisonKey(diff) {
    if (!diff) return '';
    return JSON.stringify([diff.summary && diff.summary.tabChanges, diff.tabProperties || [],
      (diff.added || []).map(function (n) { return [n.id, n.properties]; }),
      (diff.removed || []).map(function (n) { return [n.id, n.properties]; }),
      (diff.modified || []).map(function (n) { return [n.id, n.changes]; }),
      (diff.moved || []).map(function (n) { return [n.id, n.before, n.after]; })]);
  }

  function renderHumanDiff(diff, mode, p, snapshotNodes) {
    if (!diff) return '<p class="muted">Diff unavailable.</p>';
    if (diff.historicalStateUnavailable) return '<p role="status">Historical state is unavailable for this proposal.</p>';
    mode = mode || getDiffMode();
    var missing = diff.baseSnapshotMissing
      ? '<p class="muted">No starting snapshot was saved with this proposal, so changes are compared with the live flow.</p>'
      : '';
    var sections = renderDiffSections(diff, mode, 'Nothing changes.', false, p, snapshotNodes);
    var liveChanged = diffHasChanges(diff.liveChanges);
    var identical = diff.vsCurrent && diffComparisonKey(diff) === diffComparisonKey(diff.vsCurrent);
    var liveHtml = liveChanged
      ? '<details class="editor-changes"><summary>Changed in editor since submit</summary>' +
        renderDiffSections(diff.liveChanges, mode, 'No editor changes.', false, p, snapshotNodes) + '</details>' : '';
    var deployHtml = diff.vsCurrent
      ? renderDiffSections(diff.vsCurrent, mode, 'Nothing changes in the live flow.', false, p, snapshotNodes)
      : '<p class="muted">Resolve conflicts to preview what will deploy.</p>';
    if (proposalHasNoNetChange(diff)) {
      return '<p class="no-net-change" role="status"><strong>Nothing changes in the live flow.</strong> ' +
        'The proposal is already reflected in the editor. You can reject it to close it.</p>' + liveHtml;
    }
    if (identical || (!liveChanged && !(diff.rebase && diff.rebase.state === 'conflict'))) {
      return missing + sections + liveHtml;
    }
    return missing + '<h3>Proposal vs base</h3>' + sections +
      liveHtml + '<h3>Will deploy (vs live)</h3>' + deployHtml;
  }

  function conflictReason(c) {
    var reasons = {
      node_changed_both: 'The editor and proposal changed the same fields on this node.',
      tab_changed_both: 'The editor and proposal changed the same flow settings.',
      node_deleted_live: 'This node was deleted in the editor and edited in the proposal.',
      node_deleted_in_proposal_modified_live: 'The proposal deletes a node that was edited in the editor.',
      id_collision: 'The editor and proposal added different nodes with the same ID.',
      tab_deleted: 'This flow was deleted in the editor.',
      base_unavailable: 'The original flow snapshot is unavailable. Ask the AI to submit a new proposal.',
      dangling_reference: 'A connection or configuration refers to a missing node.',
      redacted_placeholder: 'A hidden secret could not be matched safely. Review it in the editor.'
    };
    return reasons[c.kind] || c.message || 'Review the competing changes.';
  }
  function conflictValueText(value) {
    return value === undefined ? '(not present)' : typeof value === 'string' ? value : JSON.stringify(value, null, 2);
  }
  function renderConflictValues(c, diff, choice) {
    var entry = ((diff && diff.conflictValues) || []).filter(function (v) { return v.nodeId === (c.nodeId || ''); })[0];
    if (!entry) return '<p class="muted">Loading before and after values…</p>';
    var mode = getDiffMode();
    return entry.fields.map(function (v) {
      var body = v.lines && isLongTextProperty(v.field, v.live, v.proposed) ?
        renderPropertyChange({ key: v.field || 'Node', kind: 'text', before: v.live, after: v.proposed, lines: v.lines }, mode, true, choice) :
        '<div class="fieldsummary"><span>Field <code>' + esc(v.field || 'Node') + '</code> · changed on both sides</span></div>' +
        '<dl><div><dt>Editor (live)</dt><dd><pre>' + esc(conflictValueText(v.live)) + '</pre></dd></div>' +
        '<div><dt>AI proposed</dt><dd><pre>' + esc(conflictValueText(v.proposed)) + '</pre></dd></div></dl>';
      return '<div class="conflict-values"' + (choice ? ' data-chosen="' + esc(choice) + '"' : '') + '>' + body +
        '</div>';
    }).join('');
  }

  function renderConflictPanel(p, diff, nodeId) {
    var inDrawer = nodeId != null;
    var rebase = (diff && diff.rebase) || p.rebase;
    var selected = (p.conflictChoices || (p.conflictChoice ? [p.conflictChoice] : [])).filter(function (entry) { return !inDrawer || entry.nodeId === nodeId; })[0];
    if (inDrawer && !selected && !(rebase && (rebase.conflicts || []).some(function (c) { return c.nodeId === nodeId; })) &&
      !(p.aiConflictOverrides || []).some(function (entry) { return entry.nodeId === nodeId; })) return '';
    var chosen = '';
    if ((p.aiConflictOverrides || []).some(function (entry) { return !inDrawer || entry.nodeId === nodeId; })) {
      chosen += '<div class="warning ai-conflict-override" role="alert"><strong>AI chose its own value over your editor change</strong>' +
        '<p>Review the fields below before approving this proposal.</p>' +
        ((diff && diff.aiOverrideValues) || []).filter(function (entry) { return !inDrawer || entry.nodeId === nodeId; }).map(function (entry) {
          return '<h4>' + esc(entry.nodeId) + '</h4>' + entry.fields.map(function (v) {
            return '<div class="conflict-values"><h4>' + esc(v.field || 'Node') + '</h4><dl>' +
              '<div><dt>Before (live editor)</dt><dd><pre>' + esc(conflictValueText(v.live)) + '</pre></dd></div>' +
              '<div><dt>After (AI proposed)</dt><dd><pre>' + esc(conflictValueText(v.proposed)) + '</pre></dd></div></dl></div>';
          }).join('');
        }).join('') + (!diff ? '<p>Loading before and after values…</p>' : '') + '</div>';
    }
    var conflicts = ((rebase && rebase.state === 'conflict' && rebase.conflicts) || []).slice();
    (p.conflictChoices || (p.conflictChoice ? [p.conflictChoice] : [])).forEach(function (entry) {
      if (!conflicts.some(function (c) { return c.nodeId === entry.nodeId; })) {
        conflicts.push({ nodeId: entry.nodeId, fields: entry.fields, kind: 'node_changed_both', choices: ['live', 'proposed'], resolved: true });
      }
    });
    if (!conflicts.length) return chosen;
    return chosen + (inDrawer ? '' : '<div class="proposal-conflicts" role="region" aria-label="Proposal conflicts"><h3>Conflicts</h3>') +
      conflicts.filter(function (c) { return !inDrawer || c.nodeId === nodeId; }).map(function (c) {
        var selection = (p.conflictChoices || (p.conflictChoice ? [p.conflictChoice] : [])).filter(function (entry) { return entry.nodeId === c.nodeId; })[0];
        var choice = c.resolved && selection ? selection.choice : null;
        var fields = c.fields && c.fields.length ? c.fields : ((diff && diff.conflictValues) || proposalConflictValues[p.id] || []).filter(function (entry) { return entry.nodeId === c.nodeId; }).reduce(function (all, entry) { return all.concat(entry.fields.map(function (v) { return v.field; }).filter(Boolean)); }, []);
        var notice = c.kind === 'node_changed_both' || c.kind === 'tab_changed_both'
          ? 'This node was also edited in the editor. ' + (fields.length ? (fields.length === 1 ? 'Field ' : 'Fields ') + fields.map(function (f) { return '<code>' + esc(f) + '</code>'; }).join(', ') + ' changed on both sides.' : 'Changed on both sides.')
          : esc(conflictReason(c));
        var values = diff && diff.conflictValues && diff.conflictValues.some(function (entry) { return entry.nodeId === c.nodeId; }) ? diff : { conflictValues: proposalConflictValues[p.id] || [] };
        return (inDrawer ? '' : '<div class="proposal-conflict"><strong>' + esc(c.nodeName || c.nodeId || 'Flow settings') + '</strong>') +
          '<div class="drawer-notice">' + notice + (choice ? '<br><strong>Resolution selected.</strong>' : '') + '</div>' + renderConflictValues(c, values, choice) +
          '<div class="chooserow">' + (canApprove ? (c.choices || []).filter(function (side) { return side === 'live' || side === 'proposed'; }).map(function (side) {
            var active = side === choice;
            var label = side === 'live' ? (active ? '✓ Keeping live' : 'Keep live') : (active ? '✓ Using AI proposed' : 'Use AI proposed');
            return '<div class="conflict-option"><button type="button" class="action secondary resolve-conflict-btn' + (active ? ' chosen' : '') + '" data-id="' + esc(p.id) +
              '" data-node-id="' + esc(c.nodeId || '') + '" data-choice="' + esc(side) + '" aria-pressed="' + active + '">' +
              label + '</button></div>';
          }).join('') : '') + '</div>' + (inDrawer ? '' : '</div>');
      }).join('') + (inDrawer ? '' : '</div>');
  }

  async function updateProposalConflict(id, nodeId, choice, button) {
    proposalActionsInFlight += 1;
    var label = button && button.textContent;
    if (button) {
      button.disabled = true;
      button.setAttribute('aria-busy', 'true');
      button.innerHTML = '<span class="spinner" aria-hidden="true"></span> Saving…';
    }
    try {
      var result = await api('/proposals/' + encodeURIComponent(id) + '/resolve-conflict', {
        method: 'POST', body: JSON.stringify({ nodeId: nodeId, choice: choice })
      });
      invalidateProposalDiff(id);
      await loadProposals();
      await loadProposalDiff(id);
      var current = cachedProposals.filter(function (p) { return p.id === id; })[0];
      var conflict = current ? proposalIsStale(current) : proposalIsStale(result && (result.proposal || result));
      showToast(conflict ? 'Still conflicting. Review the remaining conflicts.' : 'Resolved. Review the updated proposal.', true);
      notifySidebarPendingRefresh();
    } catch (e) {
      showFlash($('proposals-flash'), e.message || String(e), false);
    } finally {
      proposalActionsInFlight -= 1;
      if (button) { button.disabled = false; button.removeAttribute('aria-busy'); button.textContent = label; }
    }
  }

  function renderDiffRevMeta(diff) {
    if (!diff) return '';
    return 'expected rev ' + tipId(diff.expectedRev, 8) +
      ' · current rev ' + tipId(diff.currentRev, 8);
  }

  function renderDiffView(diff, mode) {
    // The all-changes comparison also supports field-level layout controls.
    return renderHumanDiff(diff, mode);
  }
`;
}

function pageClientScriptPartB2(): string {
  return `
  function updatePendingBadges() {
    var counts = countPendingBuckets();
    var fullText = formatPendingBadgeText(counts.live, counts.stale);
    var badge = $('proposals-pending-badge');
    if (badge) {
      // Include conflicts in the open proposal count.
      badge.textContent = String(counts.pending);
      badge.hidden = counts.pending <= 0;
      badge.title = fullText;
    }
    var filterCounts = { pending: counts.pending, conflict: counts.stale, resolved: counts.decided, all: counts.pending + counts.decided };
    Object.keys(filterCounts).forEach(function (key) {
      var el = $('filter-' + key + '-count');
      if (el) el.textContent = String(filterCounts[key]);
    });
    var dashPending = $('dash-pending');
    if (dashPending) {
      dashPending.textContent = String(counts.pending);
      dashPending.title = fullText;
    }
  }

  function setProposalsFilter(next) {
    proposalsFilter = ['pending', 'conflict', 'resolved', 'all'].indexOf(next) >= 0 ? next : next === 'decided' ? 'resolved' : 'pending';
    try { sessionStorage.setItem('proposal-filter', proposalsFilter); } catch (e) {}
    var filters = $('proposals-filters');
    if (filters) {
      filters.querySelectorAll('.filter-chip').forEach(function (chip) {
        var f = chip.getAttribute('data-filter');
        chip.setAttribute('aria-pressed', f === proposalsFilter ? 'true' : 'false');
      });
    }
    renderProposalsList();
  }

  function bindOnce(el, event, handler) {
    if (!el || el.getAttribute('data-bound') === '1') return;
    el.setAttribute('data-bound', '1');
    el.addEventListener(event, handler);
  }

  function bindProposalActions(list) {
    list.querySelectorAll('.id-copy').forEach(function (btn) {
      bindOnce(btn, 'click', function (ev) {
        if (ev && ev.stopPropagation) ev.stopPropagation();
        if (ev && ev.preventDefault) ev.preventDefault();
        var fullId = btn.getAttribute('data-copy-id') || '';
        if (!fullId) return;
        var flash = $('proposals-flash');
        copyTextToClipboard(fullId).then(function () {
          showFlash(flash, 'Copied proposal id ' + proposalShortId(fullId, 8), true);
        }).catch(function () {
          showFlash(flash, 'Clipboard unavailable — id is ' + fullId, false);
        });
      });
    });
    list.querySelectorAll('[data-conflict-diff-mode]').forEach(function (btn) {
      if (btn.closest('.detailregion')) return;
      bindOnce(btn, 'click', function () {
        setDiffMode(btn.getAttribute('data-conflict-diff-mode'));
        var article = btn.closest('.proposal-detail'), id = article && article.getAttribute('data-id');
        if (!id) return;
        mountProposalVisual(proposalDetails[id], proposalDiffCache[id]);
      });
    });
    list.querySelectorAll('.resolve-conflict-btn').forEach(function (btn) {
      bindOnce(btn, 'click', function () {
        if (btn.disabled || btn.getAttribute('aria-pressed') === 'true') return;
        return updateProposalConflict(btn.getAttribute('data-id'), btn.getAttribute('data-node-id'), btn.getAttribute('data-choice'), btn);
      });
    });
    list.querySelectorAll('.approve-btn').forEach(function (btn) {
      bindOnce(btn, 'click', function () {
        if (btn.disabled) return;
        approveProposal(btn.getAttribute('data-id'));
      });
    });
    list.querySelectorAll('.confirm-live-checked-btn').forEach(function (btn) {
      bindOnce(btn, 'click', async function () {
        openConfirmDialog({
          title: 'Confirm live flows checked',
          message: 'Have you checked the live flows? This clears the global approval block, but the earlier deploy may still land.',
          confirmLabel: 'Confirm live checked',
          danger: true,
          onConfirm: async function () {
            try {
              await api('/proposals/' + encodeURIComponent(btn.getAttribute('data-id')) + '/confirm-live-checked', { method: 'POST', body: JSON.stringify({ attemptId: btn.getAttribute('data-attempt-id') }) });
              await loadProposals();
              loadLogs();
            } catch (e) { showToast(e.message || String(e), false); }
          }
        });
      });
    });
    list.querySelectorAll('.reject-btn').forEach(function (btn) {
      bindOnce(btn, 'click', function () {
        if (btn.disabled) return;
        openRejectDialog(btn.getAttribute('data-id'));
      });
    });
    bindReviewControls(list);
    list.querySelectorAll('.proposal-card-compact').forEach(function (card) {
      function open() { openProposalDetail(card.getAttribute('data-id')); }
      bindOnce(card, 'click', open);
      card.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); open(); }
      });
    });
  }
`;
}

function pageClientScriptPartB2Actions(): string {
  return `
  function renderDeleteBanner(diff) {
    if (!isLargeDelete(diff)) return '';
    var beforeN = diff.summary.beforeNodeCount || 0;
    var removedN = diff.summary.removed || 0;
    return '<div class="delete-banner" role="status">Deletes ' + removedN +
      ' of ' + beforeN + ' nodes</div>';
  }

  function renderPendingActions(p, stale) {
    return renderReviewActionRow(p, stale);
  }

`;
}

function pageClientScriptPartB2Cards(): string {
  return `
  function renderRequestedVia(p) {
    var creator = p.createdBy;
    if (!creator) return '';
    var label = creator.label || creator.user || creator.clientId;
    return '<span class="muted">Created by ' + (label ? '<code>' + esc(label) + '</code>' : 'AI agent') + '</span>';
  }

  function renderProposalTech(p, cached) {
    return '<details class="tech-details">' +
      '<summary>Technical details</summary>' +
      '<p class="muted">' + esc(proposalTechSummary(p)) + '</p>' +
      '<p class="muted proposal-rev-meta" data-rev-for="' + esc(p.id) + '">' +
      (cached
        ? renderDiffRevMeta(cached) + ' · id ' + proposalIdChip(p.id)
        : 'expectedRev ' + tipId(p.expectedRev, 8) + ' · id ' + proposalIdChip(p.id)) +
      '</p>' +
      '<details><summary>Raw payload</summary><pre>' +
      esc(JSON.stringify(p.payload, null, 2)) + '</pre></details>' +
      '</details>';
  }

  function renderProposalMetaLine(p) {
    var flowLabel = flowLabelOf(p);
    // Colliding titles already carry · HH:mm in the heading; meta still shows
    // an exact local clock (not only "12h ago") so stale peers stay distinct.
    var timeHtml;
    if (titleWasDisambiguated(p) && p.createdAt) {
      var hm = fmtClockHm(p.createdAt);
      timeHtml = hm
        ? '<time class="time-exact" datetime="' + esc(p.createdAt) + '" title="' +
          esc(fmt(p.createdAt)) + '">' + esc(hm) + '</time>'
        : timeCell(p.createdAt);
    } else {
      timeHtml = timeCell(p.createdAt);
    }
    return '<span class="proposal-meta-line">' +
      (flowLabel
        ? '<span class="proposal-flow">' +
          (proposalFlowId(p) && (p.status === 'pending' || p.status === 'conflict') ? editorJumpLink('flow', proposalFlowId(p), flowLabel) : esc(flowLabel)) +
          '</span> · '
        : '') +
      timeHtml +
      ' · <span class="proposal-id-meta">id ' + proposalIdChip(p.id) + '</span>' +
      '</span>';
  }

  function renderRebaseChip(p, diff) {
    var rebase = (diff && diff.rebase) || p.rebase;
    if ((p.status === 'pending' || p.status === 'conflict') && (p.status === 'conflict' || rebase && rebase.state === 'conflict')) return '<span class="rebase-chip conflict">Conflict</span>';
    return (p.status === 'pending' || p.status === 'conflict') && rebase ? '<span class="rebase-chip">Rebase: ' + esc(rebase.state) +
      (rebase.state === 'merged' ? ' · ' + esc(rebase.liveChangedCount == null ? (p.rebase && p.rebase.liveChangedCount || 0) : rebase.liveChangedCount) + ' live changes' : '') + '</span>' : '';
  }

  function renderProposalCard(p) {
    var cached = proposalDiffCache[p.id];
    var title = titleForProposalCard(p);
    var flowLabel = flowLabelOf(p);
    var createdBy = renderRequestedVia(p);
    var reason = p.reason
      ? '<p class="muted">Reason: ' + esc(friendlyReason(p.reason)) + '</p>'
      : '';
    var plain = cached ? plainDiffSentence(cached, flowLabel) : '';
    // Show for any large delete — including stale — so owners see the risk.
    var deleteBanner = cached && !proposalHasNoNetChange(cached) ? renderDeleteBanner(cached) : '';
    // Card-level banner even before diff loads (warnings come from list API).
    var alerts = p.deploymentAlert ? '<div role="alert" class="proposal-warnings">' + esc(p.deploymentAlert) + '</div>' : '';
    alerts += p.rejectedWhileDeployUnknown ? '<div role="alert" class="proposal-warnings">Rejected while deploy outcome unknown. An earlier deploy may still land.</div>' : '';
    var deployBanner = p.deployPending
      ? '<div class="proposal-warnings" role="status"><p class="proposal-warnings-title">Deploy outcome unknown</p><p>' +
        esc(p.deployPending.queueReleased
          ? 'The approval queue was released. Check the live flow before approving again.'
          : p.deployPending.reason) + '</p><p>Proposal ' + esc(p.id) + ' / attempt ' + esc(p.deployPending.attemptId || '') + ' / tabs: ' + esc(p.flowId || p.payload.flowId) + '</p><button type="button" class="confirm-live-checked-btn" data-attempt-id="' + esc(p.deployPending.attemptId || '') + '" data-id="' + esc(p.id) + '"' + (!canApprove ? ' disabled' : '') + '>Confirm live checked</button></div>'
      : '';
    var warnBanner = renderReviewWarnings(p, cached);
    var stale = proposalIsStale(p);
    var actions = renderPendingActions(p, stale);
    var changes = '<div class="proposal-visual-host" data-visual-for="' + esc(p.id) + '">' +
      '<div class="detailregion proposal-diff" data-diff-for="' + esc(p.id) + '">' +
      (cached && proposalHasNoNetChange(cached) ? renderHumanDiff(cached, null, p) : '<p class="muted">Loading changes…</p>') + '</div></div>';
    return '<article class="proposal-detail" id="proposal-' + esc(p.id) +
      '" data-id="' + esc(p.id) + '" data-status="' + esc(p.status) + '">' +
      '<div class="visual-eyebrow">Proposal review / Visual View</div><header class="proposal-card-head">' +
      '<h3 class="proposal-heading" data-title-for="' + esc(p.id) + '">' + esc(title) + '</h3>' +
      '<span class="status-pill ' + esc(p.status === 'conflict' ? 'pending' : p.status) + '">' + esc(p.status === 'conflict' ? 'pending' : p.status) + '</span> ' +
      renderLandedAfterWithdraw(p) + renderRebaseChip(p, cached) + renderProposalMetaLine(p) +
      (createdBy ? '<span class="proposal-created-by">' + createdBy + '</span>' : '') + '</header>' +
      '<div class="proposal-actions">' + actions + '</div>' +
      deleteBanner + deployBanner + alerts +
      '<details class="proposal-notes"><summary>Notes</summary>' +
      '<p class="proposal-plain-summary" data-plain-for="' + esc(p.id) + '">' +
      (plain ? esc(plain) : '<span class="muted">Loading summary…</span>') + '</p>' +
      '<div class="proposal-review-notes">' + warnBanner + '</div>' +
      reason + '</details>' +
      changes +
      renderProposalTech(p, cached) +
      '</article>';
  }
`;
}

function pageClientScriptPartB2CardsList(): string {
  return `
  function renderLandedAfterWithdraw(p) {
    return p.status === 'withdrawn' && p.landedAfterWithdraw
      ? '<span class="status-pill landed-after-withdraw">Landed after withdraw</span> ' : '';
  }
  function renderChangeCounts(counts) {
    return '<span class="change-counts">' + ['added', 'removed', 'modified', 'moved', 'conflict'].map(function (kind) {
      var count = Number(counts && counts[kind]) || 0;
      return count ? '<span class="' + kind + '" title="' + count + ' ' + kind + '">' + statusIcon(kind) + '<span aria-hidden="true">' + count + '</span><span class="visually-hidden">' + count + ' ' + kind + '</span></span>' : '';
    }).join('') + '</span>';
  }
  function renderCompactProposal(p) {
    var warning = p.deployPending || p.deploymentAlert || p.rejectedWhileDeployUnknown;
    return '<div class="proposal-card-compact" data-id="' + esc(p.id) + '" role="button" tabindex="0">' +
      '<div class="proposal-top"><span class="proposal-row-heading"><strong data-title-for="' + esc(p.id) + '">' + esc(titleForProposalCard(p)) + '</strong>' +
      (warning ? '<span class="proposal-inline-warning" title="Deploy pending" aria-label="Deploy pending">' + statusIcon('deploy-pending') + '</span>' : '') + '</span>' +
      '<span class="status-pill ' + esc(p.status === 'conflict' ? 'pending' : p.status) + '">' + esc(p.status === 'conflict' ? 'pending' : p.status) + '</span>' + renderLandedAfterWithdraw(p) + renderRebaseChip(p) + '<span class="row-chevron" aria-hidden="true">→</span></div>' +
      '<div class="proposal-row-meta"><span class="flow-name">' + esc(flowLabelOf(p) || 'Flow') + '</span>' + renderChangeCounts(p.changeCounts) +
      '<span class="proposal-by" title="' + esc(fmt(p.createdAt)) + '">' + esc('Created by ' + ((p.createdBy && (p.createdBy.label || p.createdBy.user || p.createdBy.clientId)) || 'AI agent') + ' · ' + (p.createdAt ? fmtRelative(p.createdAt) : '—')) + '</span></div></div>';
  }

  function proposalMatchesSearch(p) {
    var q = String(proposalsSearchQuery || '').trim().toLowerCase();
    if (!q) return true;
    // Match full id, the visible short id (first 8 hex after prop-), or any substring.
    var id = String(p.id || '').toLowerCase();
    var short = String(proposalShortId(p.id, 8) || '').toLowerCase();
    var idCompact = id.replace(/[^a-z0-9]/g, '');
    var qCompact = q.replace(/[^a-z0-9]/g, '');
    var title = String(titleForProposalCard(p) || '').toLowerCase();
    var stored = String(p.title || '').toLowerCase();
    var display = String(p.displayName || '').toLowerCase();
    return id.indexOf(q) >= 0 ||
      (short && short.indexOf(q) >= 0) ||
      (qCompact.length > 0 && idCompact.indexOf(qCompact) >= 0) ||
      title.indexOf(q) >= 0 ||
      stored.indexOf(q) >= 0 ||
      display.indexOf(q) >= 0;
  }

  function proposalMatchesFilter(p, filter) {
    if (filter === 'all') return true;
    if (filter === 'resolved' || filter === 'decided') return p.status !== 'pending' && p.status !== 'conflict';
    if (filter === 'conflict') return proposalIsStale(p);
    return p.status === 'pending' || p.status === 'conflict';
  }
  function countSearchMatchesInFilter(filter) {
    return cachedProposals.filter(function (p) { return proposalMatchesFilter(p, filter) && proposalMatchesSearch(p); }).length;
  }

  function renderCrossTabSearchHint(otherFilter, otherCount) {
    if (!proposalsSearchQuery.trim() || otherCount <= 0) return '';
    var label = { pending: 'Pending', conflict: 'Conflict', resolved: 'Resolved' }[otherFilter];
    var partial = otherFilter === 'resolved' && decidedHasMore;
    var matchWord = partial ? otherCount + '+ matches' : otherCount === 1 ? '1 match' : otherCount + ' matches';
    return '<p class="cross-tab-hint" role="status">' + esc(matchWord) + ' in ' + esc(label) +
      ' <button type="button" class="cross-tab-switch" data-filter="' + esc(otherFilter) + '">Switch to ' + esc(label) + '</button></p>';
  }
  function bindCrossTabHint(list) {
    list.querySelectorAll('.cross-tab-switch').forEach(function (btn) {
      bindOnce(btn, 'click', function () { setProposalsFilter(btn.getAttribute('data-filter')); });
    });
  }

  function renderEmptyProposalsState(searchActive) {
    return '<div class="empty-state"><h2 class="empty-title">All clear here</h2>' +
      '<p class="muted">No proposals match this ' + (searchActive ? 'search' : 'filter') + '.</p></div>';
  }

  function renderDeployUnknownBlocks(blocks) {
    return blocks.map(function (b) {
      return '<div role="alert" class="proposal-warnings">All approvals blocked. Deployment target tabs: ' +
        esc(b.flowIds.join(', ')) + ' — proposal ' + esc(b.proposalId) + ', attempt ' + esc(b.attemptId || '') +
        '. An earlier deploy may still land. <button type="button" class="confirm-live-checked-btn" data-attempt-id="' + esc(b.attemptId || '') + '" data-id="' + esc(b.proposalId) + '"' + (!canApprove ? ' disabled' : '') + '>Confirm live checked</button></div>';
    }).join('');
  }

  function showCachedProposalsList() {
    syncProposalRoute('');
    if (!proposalListPainted) renderProposalsList();
  }

  function renderProposalsList(skipSearchLoad) {
    var list = $('proposals-list');
    if (!list) return;
    var blockBanner = document.getElementById('deploy-unknown-blocks');
    if (!blockBanner && list.parentNode) {
      blockBanner = document.createElement('div');
      blockBanner.id = 'deploy-unknown-blocks';
      list.parentNode.insertBefore(blockBanner, list);
    }
    if (blockBanner) {
      blockBanner.innerHTML = renderDeployUnknownBlocks(deployUnknownBlocks);
      bindProposalActions(blockBanner);
    }
    updatePendingBadges();
    var detailId = readProposalHashId();
    syncProposalRoute(detailId);
    if (detailId) { showProposalDetail(detailId); return; }
    if (!proposalsLoaded && !cachedProposals.length) {
      list.innerHTML = '<p class="muted" role="status">Loading proposals…</p>';
      return;
    }
    if (!skipSearchLoad && proposalsSearchQuery.trim() && (proposalsFilter === 'resolved' || proposalsFilter === 'all') && decidedHasMore) loadAllDecidedForSearch();
    // Reuse the existing DOM across tab/back navigation, including its scroll
    // and bindings. Titles are computed linearly; payloads/graphs stay out of
    // this small list-only signature.
    var sig = JSON.stringify([proposalsFilter, proposalsSearchQuery, decidedHasMore, decidedTotal, decidedLoaded, decidedLoadingAll,
      deployUnknownBlocks, canApprove, Math.floor(Date.now() / 60000), cachedProposals.map(function (p) {
        return [p.id, p.status, p.title, p.displayName, p.createdAt, p.createdBy, p.changeCounts, p.deployPending,
          p.deploymentAlert, p.rejectedWhileDeployUnknown, p.landedAfterWithdraw, p.rebase,
          proposalIsStale(p), flowLabelOf(p), displayTitleForProposal(p, proposalDiffCache[p.id])];
      })]);
    if (sig === proposalListRenderSig) { proposalListNeedsRender = false; return; }

    var matched = cachedProposals.filter(function (p) {
      return proposalMatchesFilter(p, proposalsFilter) && proposalMatchesSearch(p);
    }).sort(function (a, b) { return String(b.createdAt).localeCompare(String(a.createdAt)); });
    disambiguatedTitleCache = buildDisambiguatedTitles(matched);
    var html = matched.length ? matched.map(renderCompactProposal).join('') : renderEmptyProposalsState(
      !!proposalsSearchQuery.trim()
    );
    if (!matched.length && proposalsFilter !== 'all') {
      ['pending', 'conflict', 'resolved'].forEach(function (filter) {
        if (filter !== proposalsFilter) html += renderCrossTabSearchHint(filter, countSearchMatchesInFilter(filter));
      });
    }
    if (proposalsFilter === 'resolved' || proposalsFilter === 'all') html += renderDecidedLoadMore();
    proposalListRenderSig = sig;
    proposalListPainted = true;
    proposalListNeedsRender = false;
    if (list.innerHTML === html) return;
    list.innerHTML = html;
    bindCrossTabHint(list);
    bindDecidedLoadMore(list);
    bindProposalActions(list);

  }
`;
}

function pageClientScriptPartB2Focus(): string {
  return `
  function loadProposals(opts) {
    if (!aiOn) return Promise.resolve();
    opts = opts || {};
    // Actions must supersede any read started before their write completed.
    if (proposalsLoadPromise && !opts.force && !(proposalActionsInFlight && !opts.auto)) return proposalsLoadPromise;
    var work = loadProposalsInner(opts);
    proposalsLoadPromise = work;
    function finished() { if (proposalsLoadPromise === work) proposalsLoadPromise = null; }
    work.then(finished, finished);
    return work;
  }

  async function loadProposalsInner(opts) {
    var gen = beginLoad('proposals');
    var flash = $('proposals-flash');
    if (!opts.skipRender && !opts.keepFlash) {
      showFlash(flash, '', true);
    }
    try {
      // Refresh keeps however many decided cards were already loaded.
      var decidedLimit = Math.min(200, Math.max(DECIDED_PAGE_SIZE, decidedLoaded));
      var results = await Promise.all([
        api('/proposals?status=pending,conflict'),
        api('/proposals?status=' + DECIDED_STATUSES + '&limit=' + decidedLimit + '&offset=0')
      ]);
      var pendingData = results[0], decidedData = results[1];
      if (!isLatestLoad('proposals', gen)) return; // a newer refresh superseded this one
      proposalsLoaded = true;
      var detailId = readProposalHashId();
      var previousDetailSig = proposalListSignatures[detailId];
      var decidedList = (decidedData && decidedData.proposals) || [];
      decidedLoaded = decidedList.length;
      decidedTotal = Number(decidedData && decidedData.total) || decidedList.length;
      decidedHasMore = !!(decidedData && decidedData.hasMore);
      deployUnknownBlocks = (pendingData && pendingData.deployUnknownBlocks) || [];
      cachedProposals = ((pendingData && pendingData.proposals) || []).concat(decidedList);
      proposalListSignatures = Object.create(null);
      cachedProposals.forEach(function (p) {
        proposalListSignatures[p.id] = JSON.stringify(p);
        var id = proposalFlowId(p);
        var label = p && p.flowLabel;
        if (id && label) cachedFlowLabels[id] = String(label);
      });
      var sig = JSON.stringify([decidedHasMore, decidedTotal, deployUnknownBlocks, cachedProposals]);
      var unchanged = sameAsLastRender('proposals', sig);
      updatePendingBadges();
      if (!unchanged) proposalListNeedsRender = true;
      if (opts.skipRender) return;
      if (detailId) {
        // A list load must never reopen an already loaded detail. Auto refresh
        // also checks the live flow/diff, even when the summary is unchanged.
        if (opts.auto || opts.refreshDetail || (previousDetailSig && previousDetailSig !== proposalListSignatures[detailId])) {
          await showProposalDetail(detailId, { refresh: true, auto: opts.auto, force: !!proposalActionsInFlight });
        }
      } else if (!unchanged || proposalListNeedsRender) {
        preserveUiState($('proposals-list'), renderProposalsList);
      }
    } catch (e) {
      if (!opts.auto && isLatestLoad('proposals', gen)) showFlash(flash, e.message || String(e), false);
    }
  }

  /** Append the next page of decided proposals (offset/hasMore). */
  async function loadMoreDecided() {
    if (!decidedHasMore) return;
    var data = await api('/proposals?status=' + DECIDED_STATUSES +
      '&limit=' + DECIDED_PAGE_SIZE + '&offset=' + decidedLoaded);
    var more = (data && data.proposals) || [];
    var seen = {};
    cachedProposals.forEach(function (p) { seen[p.id] = true; });
    more.forEach(function (p) { if (!seen[p.id]) cachedProposals.push(p); });
    decidedLoaded += more.length;
    decidedTotal = Number(data && data.total) || decidedTotal;
    decidedHasMore = !!(data && data.hasMore) && more.length > 0;
  }

  /** Search covers every decided page, with one loader at a time. */
  async function loadAllDecidedForSearch() {
    if (decidedLoadingAll || !decidedHasMore) return;
    decidedLoadingAll = true;
    try {
      while (decidedHasMore) await loadMoreDecided();
    } catch (e) {
      showFlash($('proposals-flash'), e.message || String(e), false);
    } finally {
      decidedLoadingAll = false;
    }
    // An error must not immediately start the same failed search again.
    renderProposalsList(true);
  }

  function renderDecidedLoadMore() {
    if (decidedLoadingAll) return '<p class="muted decided-more" role="status">Searching all decided proposals…</p>';
    if (!decidedHasMore) return '';
    return '<div class="decided-more"><button type="button" class="action" id="decided-load-more">' +
      'Load more</button> <span class="muted">' + esc(String(decidedLoaded)) + ' of ' +
      esc(String(decidedTotal)) + ' shown</span></div>';
  }

  function bindDecidedLoadMore(list) {
    var btn = list && list.querySelector('#decided-load-more');
    if (!btn) return;
    bindOnce(btn, 'click', async function () {
      btn.disabled = true;
      try {
        await loadMoreDecided();
      } catch (e) {
        showFlash($('proposals-flash'), e.message || String(e), false);
      }
      renderProposalsList();
    });
  }

  function readProposalHashId() {
    return readProposalHashIdFrom(location.hash || '');
  }

  /** Persistent detail routing, including old #proposal=<id> links. */
  function focusProposalFromHash() {
    var id = readProposalHashId();
    if (!id) return false;
    selectTab('proposals', { skipHash: true });
    renderProposalsList();
    return true;
  }

`;
}

function pageClientScriptPartB2Apply(): string {
  return `
  function bindDiffModeToggle(host, diff, p) {
    host.querySelectorAll('[data-diff-mode]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var mode = btn.getAttribute('data-diff-mode');
        if (mode !== 'split' && mode !== 'unified') return;
        setDiffMode(mode);
        host.innerHTML = renderHumanDiff(diff, mode, p);
        bindDiffModeToggle(host, diff, p);
        bindPresencePreviewToggles(host);
      });
    });
  }

  function applyDiffToProposalCard(id, diff) {
    var p = cachedProposals.filter(function (x) { return x.id === id; })[0];
    proposalDiffCache[id] = diff;
    if (diff.conflictValues && diff.conflictValues.length) proposalConflictValues[id] = diff.conflictValues;
    if (p && diff.rebase && (p.status === 'pending' || p.status === 'conflict')) {
      p.rebase = Object.assign({}, p.rebase || {}, diff.rebase);
      p.status = 'pending';
    }
    if (p && typeof diff.baseRevChanged === 'boolean') {
      p.baseRevChanged = diff.baseRevChanged;
    }
    var flowLabel = p ? flowLabelOf(p) : '';
    var plainEl = document.querySelector('.proposal-plain-summary[data-plain-for="' + id + '"]');
    if (plainEl) {
      var sentence = plainDiffSentence(diff, flowLabel);
      plainEl.textContent = sentence || 'No node changes';
    }
    var revEl = document.querySelector('.proposal-rev-meta[data-rev-for="' + id + '"]');
    if (revEl) {
      revEl.innerHTML = renderDiffRevMeta(diff) +
        (p ? ' · id ' + proposalIdChip(p.id) : '');
      var listHost = $('proposals-list');
      if (listHost) bindProposalActions(listHost);
    }
    var article = document.querySelector('.proposal-detail[data-id="' + id + '"]');
    if (!article) {
      updatePendingBadges();
      return;
    }
    if (p) {
      article.setAttribute('data-status', p.status);
      var pill = article.querySelector('.status-pill');
      if (pill) { pill.className = 'status-pill ' + (p.status === 'conflict' ? 'pending' : p.status); pill.textContent = p.status === 'conflict' ? 'pending' : p.status; }
      var actionHost = article.querySelector('.proposal-actions');
      if (actionHost) actionHost.innerHTML = renderPendingActions(p, proposalIsStale(p));
      var notes = article.querySelector('.proposal-review-notes');
      if (notes) notes.innerHTML = renderReviewWarnings(p, diff);
      var chip = article.querySelector('.rebase-chip');
      if (chip) chip.outerHTML = renderRebaseChip(p, diff);
      bindProposalActions(article);
    }
    if (p && proposalIsStale(p)) article.setAttribute('data-stale', '1');
    else article.removeAttribute('data-stale');

    // Banner for any large delete (stale or live) — owners must see the risk.
    var existingBanner = article.querySelector('.delete-banner');
    if (!proposalHasNoNetChange(diff) && isLargeDelete(diff)) {
      var beforeN = diff.summary.beforeNodeCount || 0;
      var removedN = diff.summary.removed || 0;
      var html = 'Deletes ' + removedN + ' of ' + beforeN + ' nodes';
      if (existingBanner) {
        existingBanner.textContent = html;
      } else {
        var anchor = article.querySelector('.proposal-notes');
        var banner = document.createElement('div');
        banner.className = 'delete-banner';
        banner.setAttribute('role', 'status');
        banner.textContent = html;
        if (anchor && anchor.parentNode) {
          anchor.parentNode.insertBefore(banner, anchor);
        } else {
          article.insertBefore(banner, article.firstChild);
        }
      }
    } else if (existingBanner) {
      existingBanner.parentNode.removeChild(existingBanner);
    }

    // Refresh headings from the live diff; rebuild disambiguation across peers
    // (includes stale cards — relative "12h ago" alone must not be the only cue).
    var pendingPeers = cachedProposals.filter(function (x) { return (x.status === 'pending' || x.status === 'conflict'); });
    disambiguatedTitleCache = buildDisambiguatedTitles(pendingPeers);
    pendingPeers.forEach(function (peer) {
      var el = document.querySelector('[data-title-for="' + peer.id + '"]');
      if (el) el.textContent = titleForProposalCard(peer);
      var article = document.querySelector('.proposal-detail[data-id="' + peer.id + '"]');
      if (article) {
        var meta = article.querySelector('.proposal-meta-line');
        if (meta) {
          meta.outerHTML = renderProposalMetaLine(peer);
          bindProposalActions(article);
        }
      }
    });
    updatePendingBadges();
  }

  function invalidateProposalDiff(id) {
    delete proposalDiffCache[id];
    delete proposalDiffLoads[id];
    proposalDiffGen[id] = (proposalDiffGen[id] || 0) + 1;
    // A full detail load shares the diff request. Let the post-action load
    // start fresh, and prevent the old detail from mounting its stale diff.
    if (detailLoadId === id) {
      ++detailLoadGen;
      detailLoadId = '';
      detailLoadPromise = null;
    }
  }

  function fetchProposalDiff(id) {
    if (proposalDiffLoads[id]) return proposalDiffLoads[id];
    var work = api('/proposals/' + encodeURIComponent(id) + '/diff');
    proposalDiffLoads[id] = work;
    function finished() { if (proposalDiffLoads[id] === work) delete proposalDiffLoads[id]; }
    work.then(finished, finished);
    return work;
  }

  async function loadProposalDiff(id) {
    if (detailLoadId === id) return detailLoadPromise;
    // A full detail load may already have fetched and mounted this diff while
    // an action was awaiting its list refresh.
    var detail = $('proposal-detail-page');
    if (proposalDiffCache[id] && detailRenderSig && detail && detail.getAttribute('data-detail-id') === id) return;
    var host = document.querySelector('.proposal-diff[data-diff-for="' + id + '"]');
    try {
      var gen = detailLoadGen;
      var diffGen = proposalDiffGen[id] || 0;
      var diff = await fetchProposalDiff(id);
      if (readProposalHashId() !== id || gen !== detailLoadGen || diffGen !== (proposalDiffGen[id] || 0)) return;
      applyDiffToProposalCard(id, diff);
      host = document.querySelector('.proposal-diff[data-diff-for="' + id + '"]');
      if (host) {
        var diffProposal = proposalDetails[id] || cachedProposals.filter(function (item) { return item.id === id; })[0];
        host.innerHTML = renderHumanDiff(diff, null, diffProposal);
        bindDiffModeToggle(host, diff, diffProposal);
        bindPresencePreviewToggles(host);
      }
      var visualProposal = proposalDetails[id];
      if (visualProposal && readProposalHashId() === id) mountProposalVisual(visualProposal, diff);
      // Audit rows reuse displayTitleForProposal — refresh if the log table is open.
      var logsSection = $('section-logs');
      if (logsSection && !logsSection.hidden && cachedLogs.length) {
        applyLogFilter();
      }
    } catch (e) {
      if (readProposalHashId() !== id || gen !== detailLoadGen || diffGen !== (proposalDiffGen[id] || 0)) return;
      if (host) {
        host.innerHTML = '<p class="muted" role="alert">Could not load changes: ' +
          esc(e.message || String(e)) + '</p>';
      }
    }
  }`;
}

function pageClientScriptPartC(): string {
  return `

  function dialogFocusables(dialog) {
    if (!dialog) return [];
    var nodes = dialog.querySelectorAll(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), ' +
      'textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    );
    var out = [];
    for (var i = 0; i < nodes.length; i += 1) {
      if (!nodes[i].closest('[hidden]')) out.push(nodes[i]);
    }
    return out;
  }

  function trapDialogFocus(dialog, ev) {
    if (!dialog || ev.key !== 'Tab') return;
    var list = dialogFocusables(dialog);
    if (!list.length) {
      ev.preventDefault();
      return;
    }
    var first = list[0];
    var last = list[list.length - 1];
    if (ev.shiftKey && document.activeElement === first) {
      ev.preventDefault();
      last.focus();
    } else if (!ev.shiftKey && document.activeElement === last) {
      ev.preventDefault();
      first.focus();
    }
  }

  function showInPageDialog(dialog) {
    if (!dialog) return;
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
    var focusables = dialogFocusables(dialog);
    var prefer = dialog.querySelector('textarea, input:not([type="hidden"]), button.action:not(.secondary)');
    if (prefer && !prefer.disabled) prefer.focus();
    else if (focusables.length) focusables[0].focus();
  }

  function openConfirmDialog(opts) {
    opts = opts || {};
    pendingConfirmAction = typeof opts.onConfirm === 'function' ? opts.onConfirm : null;
    var dialog = $('confirm-dialog');
    var title = $('confirm-title');
    var msg = $('confirm-message');
    var btn = $('confirm-action-btn');
    if (title) title.textContent = opts.title || 'Confirm';
    if (msg) {
      msg.textContent = opts.message || '';
      msg.className = opts.danger ? 'danger-text' : 'muted';
    }
    if (btn) {
      btn.textContent = opts.confirmLabel || 'Confirm';
      btn.className = 'action' + (opts.danger ? ' danger' : '');
    }
    showInPageDialog(dialog);
  }

  function openRejectDialog(id) {
    pendingRejectId = id;
    var dialog = $('reject-dialog');
    var input = $('reject-reason-input');
    var titleEl = $('reject-dialog-title');
    var p = cachedProposals.filter(function (x) { return x.id === id; })[0];
    if (titleEl) {
      var t = proposalToastTitle(p);
      titleEl.textContent = t ? '"' + t + '"' : '';
      titleEl.hidden = !t;
    }
    if (input) input.value = '';
    showInPageDialog(dialog);
  }

  function openDeleteConfirmDialog(id, deploymentType, diff) {
    pendingApproveCtx = { id: id, deploymentType: deploymentType, requireDelete: isLargeDelete(diff) };
    var dialog = $('delete-confirm-dialog');
    var heading = $('delete-confirm-heading');
    var titleEl = $('delete-confirm-proposal-title');
    var msg = $('delete-confirm-msg');
    var summaryEl = $('delete-confirm-summary');
    var warnEl = $('delete-confirm-warnings');
    var typeLabel = $('delete-confirm-type-label');
    var input = $('delete-confirm-input');
    var btn = $('delete-confirm-btn');
    var p = cachedProposals.filter(function (x) { return x.id === id; })[0];
    var beforeN = (diff && diff.summary && diff.summary.beforeNodeCount) || 0;
    var removedN = (diff && diff.summary && diff.summary.removed) || 0;
    var large = isLargeDelete(diff);
    var warns = proposalWarnings(p, diff);
    var destructive = removedN > 0 || (beforeN > 0 && ((diff && diff.summary && diff.summary.afterNodeCount) || 0) === 0);
    if (heading) {
      if (large) {
        heading.textContent = 'Confirm large deletion';
      } else if (destructive) {
        heading.textContent = 'Confirm approve & deploy';
      } else if (warns.length) {
        heading.textContent = 'Approve with review notes';
      } else {
        heading.textContent = 'Confirm approve & deploy';
      }
    }
    if (titleEl) {
      var t = proposalToastTitle(p);
      titleEl.textContent = t ? '"' + t + '"' : '';
      titleEl.hidden = !t;
    }
    if (msg) {
      if (large) {
        msg.textContent = 'This proposal deletes ' + removedN + ' of ' + beforeN +
          ' nodes. Type DELETE to confirm approve & deploy.';
        msg.className = 'danger-text';
        msg.hidden = false;
      } else if (removedN > 0) {
        msg.textContent = 'This proposal deletes ' + removedN +
          ' node' + (removedN === 1 ? '' : 's') + '. Confirm before deploying.';
        msg.className = 'danger-text';
        msg.hidden = false;
      } else if (destructive) {
        msg.textContent = 'This proposal replaces or clears the flow. Confirm before deploying.';
        msg.className = 'danger-text';
        msg.hidden = false;
      } else if (warns.length) {
        msg.textContent = 'Review the notes below before deploying. Configuration gaps can be completed in the editor.';
        msg.className = 'muted';
        msg.hidden = false;
      } else {
        msg.textContent = '';
        msg.hidden = true;
      }
    }
    if (summaryEl) {
      summaryEl.textContent = formatDiffActionSummary(diff);
    }
    if (warnEl) {
      if (warns.length) {
        warnEl.hidden = false;
        warnEl.innerHTML = renderReviewWarnings(p, diff);
      } else {
        warnEl.hidden = true;
        warnEl.innerHTML = '';
      }
    }
    if (typeLabel) typeLabel.hidden = !large;
    if (input) {
      input.value = '';
      input.hidden = !large;
    }
    if (btn) btn.disabled = !!large;
    showInPageDialog(dialog);
  }

  /**
   * After approve/reject: keep search useful — switch to Resolved if the card
   * moved there, or clear an empty search with a short note.
   */
  function settleSearchAfterAction(actedId, actedStatus) {
    // Detail actions keep the user's list filter and search for the Back control.
    if (readProposalHashId()) { showProposalDetail(readProposalHashId(), { refresh: true, force: true }); return; }
    var flash = $('proposals-flash');
    var q = String(proposalsSearchQuery || '').trim();
    if (!q) {
      renderProposalsList();
      return;
    }
    var acted = cachedProposals.filter(function (x) { return x.id === actedId; })[0];
    var status = acted ? acted.status : actedStatus;
    var currentMatches = countSearchMatchesInFilter(proposalsFilter);
    if (currentMatches > 0) {
      renderProposalsList();
      return;
    }
    if (status && status !== 'pending' && status !== 'conflict' && proposalsFilter === 'pending') {
      var decidedMatches = countSearchMatchesInFilter('resolved');
      if (decidedMatches > 0) {
        setProposalsFilter('resolved');
        var prior = flash && !flash.hidden ? String(flash.textContent || '').trim() : '';
        showFlash(
          flash,
          (prior ? prior + ' ' : '') + 'Showing the decided proposal for your search.',
          true
        );
        return;
      }
    }
    proposalsSearchQuery = '';
    var searchEl = $('proposals-search');
    if (searchEl) searchEl.value = '';
    var priorClear = flash && !flash.hidden ? String(flash.textContent || '').trim() : '';
    showFlash(
      flash,
      (priorClear ? priorClear + ' ' : '') + 'Cleared search — no matches left in this filter.',
      true
    );
    renderProposalsList();
  }

  function setProposalActionPending(id, pending) {
    if (pending) proposalActionPending[id] = true; else delete proposalActionPending[id];
    document.querySelectorAll('.proposal-detail').forEach(function (article) {
      if (article.getAttribute('data-id') !== id) return;
      var actions = article.querySelector('.proposal-actions'), p = proposalForReview(id);
      if (!actions || !p) return;
      actions.innerHTML = renderReviewActionRow(p, proposalIsStale(p));
      bindProposalActions(actions);
    });
  }

  async function doApproveProposal(id, deploymentType, overrideDeployOutcomeUnknown) {
    if (proposalActionPending[id]) return;
    setProposalActionPending(id, true);
    proposalActionsInFlight += 1;
    try {
      return await doApproveProposalInner(id, deploymentType, overrideDeployOutcomeUnknown);
    } finally {
      proposalActionsInFlight -= 1;
      setProposalActionPending(id, false);
    }
  }

  async function doApproveProposalInner(id, deploymentType, overrideDeployOutcomeUnknown) {
    var flash = $('proposals-flash');
    var pBefore = cachedProposals.filter(function (x) { return x.id === id; })[0];
    var toastTitle = proposalToastTitle(pBefore);
    var expectedRev = pBefore && pBefore.expectedRev;
    var peersBefore = expectedRev
      ? cachedProposals.filter(function (x) {
          return x.id !== id && (x.status === 'pending' || x.status === 'conflict') && x.expectedRev === expectedRev;
        }).length
      : 0;
    try {
      var approveBody = { deploymentType: deploymentType, mergedHash: proposalDiffCache[id] && proposalDiffCache[id].rebase && proposalDiffCache[id].rebase.mergedHash };
      if (overrideDeployOutcomeUnknown === true) approveBody.overrideDeployOutcomeUnknown = true;
      var result = await api('/proposals/' + encodeURIComponent(id) + '/approve', {
        method: 'POST',
        body: JSON.stringify(approveBody)
      });
      var viewOpts = { title: toastTitle, href: proposalViewHref(id), linkLabel: 'View' };
      if (result.status === 'rejected') {
        var rejectMsg = result.reason || 'Proposal rejected.';
        showFlash(flash, rejectMsg, false);
        showToast(rejectMsg, false, viewOpts);
      } else if (result.status === 'failed') {
        var failMsg = friendlyReason(result.reason) || 'Proposal failed.';
        showFlash(flash, failMsg, false);
        showToast(failMsg, false, viewOpts);
      } else {
        showFlash(flash, 'Approved & deployed' +
          (result.resultRev ? ' (' + result.resultRev + ')' : '') +
          (toastTitle ? ': ' + toastTitle : '') + '.', true);
        showToast('Approved & deployed.', true, viewOpts);
      }
      delete proposalDiffCache[id];
      // Re-check peer diffs against the newly deployed flow.
      cachedProposals.forEach(function (peer) {
        if (peer.id !== id && (peer.status === 'pending' || peer.status === 'conflict') && peer.expectedRev === expectedRev) {
          delete proposalDiffCache[peer.id];
          peer.baseRevChanged = true;
        }
      });
      await loadProposals({ skipRender: true });
      updatePendingBadges();
      notifySidebarPendingRefresh();
      if (result.status !== 'rejected' && result.status !== 'failed' && peersBefore > 0) {
        var note = peersBefore === 1
          ? '1 other proposal was rechecked'
          : peersBefore + ' other proposals were rechecked';
        var priorOk = flash && !flash.hidden ? String(flash.textContent || '').trim() : '';
        showFlash(flash, (priorOk ? priorOk + ' ' : '') + note + '.', true);
        showToast(note + '.', true);
      }
      settleSearchAfterAction(id, 'approved');
      loadLogs();
    } catch (e) {
      var code = e.body && e.body.code;
      if (code === 'deploy_outcome_unknown' && !overrideDeployOutcomeUnknown) {
        openConfirmDialog({
          title: 'Deployment outcome unknown',
          message: 'An earlier deployment can still overwrite this approval. Override the safety block and deploy anyway?',
          confirmLabel: 'Override & deploy', danger: true,
          onConfirm: function () { return doApproveProposal(id, deploymentType, true); }
        });
        return;
      }
      var errMsg = e.message || String(e);
      if (e.status === 409 && (code === 'rebase_ack_required' || code === 'proposal_conflict')) {
        errMsg = code === 'rebase_ack_required'
          ? 'This proposal was rebased onto newer editor changes since you viewed it — review the updated diff'
          : 'Resolve the conflicts before approving this proposal.';
        delete proposalDiffCache[id];
        await loadProposals();
        await loadProposalDiff(id);
      } else if (e.status === 409 && code === 'rebase_race') {
        errMsg = 'Flows kept changing, try again';
      }
      showFlash(flash, errMsg, false);
      showToast(errMsg, false, toastTitle ? { title: toastTitle } : undefined);
    }
  }

  async function approveProposal(id) {
    if (proposalActionPending[id]) return;
    var deploymentType = proposalDeployType(id);
    var diff = proposalDiffCache[id];
    var p = cachedProposals.filter(function (x) { return x.id === id; })[0];
    if ((p && p.status === 'conflict') || (diff && diff.rebase && diff.rebase.state === 'conflict')) {
      showToast('Resolve the conflicts before approving this proposal.', false);
      return;
    }
    if (!diff) {
      await loadProposalDiff(id);
      showToast('Review the loaded diff, then click Approve again.', false);
      return;
    }
    if (proposalHasNoNetChange(diff)) { showToast('Nothing changes in the live flow. Reject this proposal to close it.', true); return; }
    if (needsApproveConfirm(diff, p)) {
      openDeleteConfirmDialog(id, deploymentType, diff);
      return;
    }
    doApproveProposal(id, deploymentType);
  }

  async function rejectProposal(id, reasonOverride, options) {
    if (proposalActionPending[id]) return;
    setProposalActionPending(id, true);
    proposalActionsInFlight += 1;
    try {
      return await rejectProposalInner(id, reasonOverride, options);
    } finally {
      proposalActionsInFlight -= 1;
      setProposalActionPending(id, false);
    }
  }

  async function rejectProposalInner(id, reasonOverride, options) {
    var flash = $('proposals-flash');
    var reason = reasonOverride && String(reasonOverride).trim()
      ? String(reasonOverride).trim()
      : 'Rejected by admin';
    var silent = options && options.silent;
    var dismissed = /^Dismissed/i.test(reason);
    var pBefore = cachedProposals.filter(function (x) { return x.id === id; })[0];
    var toastTitle = proposalToastTitle(pBefore);
    try {
      var rejected = await api('/proposals/' + encodeURIComponent(id) + '/reject', {
        method: 'POST',
        body: JSON.stringify({ reason: reason })
      });
      delete proposalDiffCache[id];
      if (!silent) {
        var okMsg = dismissed ? 'Proposal dismissed.' : 'Proposal rejected.';
        if (rejected.rejectedWhileDeployUnknown) okMsg += ' Warning: an earlier deploy may still land.';
        showFlash(flash, okMsg + (toastTitle ? ' — ' + toastTitle : ''), true);
        showToast(okMsg, true, {
          title: toastTitle,
          href: proposalViewHref(id),
          linkLabel: 'View'
        });
        await loadProposals({ skipRender: true });
        updatePendingBadges();
        notifySidebarPendingRefresh();
        settleSearchAfterAction(id, 'rejected');
        loadLogs();
      }
    } catch (e) {
      if (!silent) {
        showFlash(flash, e.message || String(e), false);
        showToast(e.message || String(e), false);
      }
      throw e;
    }
  }
`;
}

function pageClientScriptPartCLogs(): string {
  return `
  var cachedLogs = [];

  function renderLogsTable(logs) {
    var list = $('logs-list');
    var showRaw = !!( $('logs-debug') && $('logs-debug').checked );
    if (!logs.length) {
      list.innerHTML = '<div class="empty-state"><p class="empty-title">No matching audit entries</p>' +
        '<p class="muted">Try another filter, or wait for proposal activity.</p></div>';
      return;
    }
    list.innerHTML = '<table class="audit-table"><thead><tr>' +
      '<th class="col-when">When</th><th class="col-action">Action</th>' +
      '<th class="col-actor">Actor</th><th class="col-details">Details</th></tr></thead><tbody>' +
      logs.map(function (e) {
        var raw = esc(JSON.stringify(e.details || {}, null, 2));
        return '<tr>' +
          '<td class="col-when">' + timeCell(e.at) + '</td>' +
          '<td class="col-action">' + actionBadge(e.action) + '</td>' +
          '<td class="col-actor" title="' + esc(actorPlain(e.actor)) + '">' + actorLabel(e.actor) + '</td>' +
          '<td class="col-details"><div class="audit-summary">' + auditSummary(e) + '</div>' +
          (showRaw
            ? '<details class="audit-raw"><summary>raw</summary><pre>' + raw + '</pre></details>'
            : '') +
          '</td></tr>';
      }).join('') + '</tbody></table>';
  }

  function applyLogFilter() {
    var filter = $('logs-filter');
    var action = filter && filter.value ? filter.value : '';
    var filtered = !action
      ? cachedLogs
      : cachedLogs.filter(function (e) { return e.action === action; });
    renderLogsTable(filtered);
  }

  async function loadLogs(opts) {
    if (!aiOn) return;
    opts = opts || {};
    var flash = $('logs-flash');
    if (!opts.auto) showFlash(flash, '', true);
    var gen = beginLoad('logs');
    try {
      // Need proposals (+ diffs) so audit rows use the same render-time titles.
      if (!cachedProposals.length) {
        try { await loadProposals(); } catch (e) { /* best-effort */ }
      }
      if (canManage) {
        try { await loadLinks(); } catch (e) { /* best-effort for link label lookup */ }
      }
      var data = await api('/logs?limit=100');
      if (!isLatestLoad('logs', gen)) return;
      var newLogs = (data && data.logs) || [];
      if (sameAsLastRender('logs', JSON.stringify(newLogs)) && opts.auto) return;
      cachedLogs = newLogs;
      var filter = $('logs-filter');
      if (filter) {
        var actions = [];
        cachedLogs.forEach(function (e) {
          if (e.action && actions.indexOf(e.action) === -1) actions.push(e.action);
        });
        actions.sort();
        var current = filter.value || '';
        filter.innerHTML = '<option value="">All activity</option>' +
          actions.map(function (a) {
            return '<option value="' + esc(a) + '"' +
              (a === current ? ' selected' : '') + '>' + esc(actionFilterLabel(a)) + '</option>';
          }).join('');
      }
      applyLogFilter();
    } catch (e) {
      showFlash(flash, e.message || String(e), false);
    }
  }
`;
}

function pageClientScriptPartD(): string {
  return `
  function applyStatus(s) {
    aiOn = !!s.aiFeaturesEnabled;
    canManage = !!(s.capabilities && s.capabilities.manageLinks);
    canApprove = !!(s.capabilities && s.capabilities.approveProposals);
    defaultTtl = s.defaultLinkTtlSeconds || 14400;
    defaultDeploy = s.defaultDeploymentType || 'nodes';

    var dashAi = $('dash-ai');
    if (dashAi) dashAi.textContent = s.aiFeaturesEnabled ? 'On' : 'Off';
    var dashTtl = $('dash-ttl');
    if (dashTtl) dashTtl.textContent = hoursLabel(s.defaultLinkTtlSeconds || defaultTtl);

    $('status-version').textContent = s.version;
    $('status-adminauth').textContent = s.adminAuthEnabled ? 'enabled' : 'disabled';
    $('status-aifeatures').textContent = s.aiFeaturesEnabled ? 'enabled' : 'disabled';
    $('status-permission').textContent = s.permission || 'none (access-link or anonymous)';
    $('status-caller').textContent = s.caller
      ? (s.caller.kind + (s.caller.linkId ? ':' + s.caller.linkId : '') + (s.caller.permission ? ':' + s.caller.permission : ''))
      : '—';
    $('status-storage').textContent = s.storageDir;
    $('status-ttl').textContent = hoursLabel(s.defaultLinkTtlSeconds || defaultTtl);
    $('status-maxlinks').textContent = String(s.maxActiveLinks);
    $('status-deploy').textContent = s.defaultDeploymentType;
    // Diagnostics "Your role" row: human Node-RED permission, not AI scope.
    var roleEl = $('status-role');
    if (roleEl) {
      var roleLabel = s.permission === '*'
        ? 'Admin (can approve & manage links)'
        : s.permission === 'read'
          ? 'Read-only'
          : (s.permission ? String(s.permission) : 'limited');
      roleEl.textContent = roleLabel;
      roleEl.title =
        'This is your Node-RED permission. AI access links can only read flows and propose changes — they cannot deploy.';
    }

    var blurb = $('permissions-blurb');
    if (blurb) {
      if (!s.aiFeaturesEnabled) {
        blurb.textContent = 'AI Access is turned off. Enable it on the Settings tab (or in the editor sidebar) to create access tokens and review proposals.';
      } else if (canManage && canApprove) {
        blurb.textContent = "You're an admin: you can create access links and approve or reject proposals.";
      } else if (canManage) {
        blurb.textContent = "You're an admin for links: you can manage access links. Approving proposals needs full admin permission (*).";
      } else {
        blurb.textContent = "You're viewing read-only. Full admin permission (*) is required to manage links or approve proposals.";
      }
    }

    var warning = $('status-warning');
    if (!s.adminAuthEnabled && !s.aiFeaturesEnabled) {
      warning.hidden = false;
      warning.innerHTML = '<h2>Warning</h2><p><code>adminAuth</code> is not enabled, so AI Access features are <strong>disabled</strong> by default.</p>';
    } else if (!s.adminAuthEnabled && s.aiFeaturesEnabled) {
      warning.hidden = false;
      warning.innerHTML = '<h2>Local-only mode</h2><p><code>adminAuth</code> is off and <code>allowWithoutAdminAuth</code> is enabled.</p>';
    } else {
      warning.hidden = true;
      warning.innerHTML = '';
    }

    renderLinksManage();
  }

  function clearDialogPending(dialog) {
    if (!dialog) return;
    if (dialog.id === 'reject-dialog') pendingRejectId = null;
    if (dialog.id === 'delete-confirm-dialog') pendingApproveCtx = null;
    if (dialog.id === 'confirm-dialog') pendingConfirmAction = null;
  }

  function enhanceInPageDialog(dialog) {
    if (!dialog || dialog.getAttribute('data-dialog-enhanced')) return;
    dialog.setAttribute('data-dialog-enhanced', '1');
    // Backdrop click cancels (native <dialog> only closes on Esc by default).
    dialog.addEventListener('click', function (ev) {
      if (ev.target === dialog) {
        clearDialogPending(dialog);
        dialog.close();
      }
    });
    // Esc fires cancel before close — clear here so form submit is unaffected.
    dialog.addEventListener('cancel', function () {
      clearDialogPending(dialog);
    });
    dialog.addEventListener('keydown', function (ev) {
      trapDialogFocus(dialog, ev);
    });
  }

  function setupDialogs() {
    ['reject-dialog', 'delete-confirm-dialog', 'confirm-dialog'].forEach(function (id) {
      enhanceInPageDialog($(id));
    });

    var rejectForm = $('reject-form');
    if (rejectForm) {
      rejectForm.addEventListener('submit', function (ev) {
        var submitter = ev.submitter || document.activeElement;
        var value = submitter && submitter.value ? submitter.value : '';
        if (value === 'reject' && pendingRejectId) {
          var input = $('reject-reason-input');
          var reason = input && input.value.trim() ? input.value.trim() : 'Rejected by admin';
          rejectProposal(pendingRejectId, reason);
        }
        pendingRejectId = null;
      });
    }
    var deleteForm = $('delete-confirm-form');
    var deleteInput = $('delete-confirm-input');
    var deleteBtn = $('delete-confirm-btn');
    if (deleteInput && deleteBtn) {
      deleteInput.addEventListener('input', function () {
        if (pendingApproveCtx && pendingApproveCtx.requireDelete) {
          deleteBtn.disabled = deleteInput.value !== 'DELETE';
        } else {
          deleteBtn.disabled = false;
        }
      });
    }
    if (deleteForm) {
      deleteForm.addEventListener('submit', function (ev) {
        var submitter = ev.submitter || document.activeElement;
        var value = submitter && submitter.value ? submitter.value : '';
        if (value === 'confirm' && pendingApproveCtx) {
          var requireDelete = !!pendingApproveCtx.requireDelete;
          var typedOk = !requireDelete || (deleteInput && deleteInput.value === 'DELETE');
          if (typedOk) {
            doApproveProposal(pendingApproveCtx.id, pendingApproveCtx.deploymentType);
          }
        }
        pendingApproveCtx = null;
      });
    }
    var confirmForm = $('confirm-form');
    if (confirmForm) {
      confirmForm.addEventListener('submit', function (ev) {
        var submitter = ev.submitter || document.activeElement;
        var value = submitter && submitter.value ? submitter.value : '';
        var action = pendingConfirmAction;
        pendingConfirmAction = null;
        if (value === 'confirm' && action) action();
      });
    }
  }
`;
}

function pageClientScriptPartDBoot(): string {
  return `
  async function boot() {
    accessToken = readEditorToken();
    if (!accessToken) {
      showAuthGate();
      return;
    }
    try {
      var s = await api('/status');
      applyStatus(s);
      $('main-nav').hidden = false;
      $('section-status').hidden = false;
      $('section-settings').hidden = false;
      $('section-links').hidden = false;
      $('section-oauth').hidden = false;
      $('section-proposals').hidden = false;
      $('section-logs').hidden = false;
      setupDashboardMenu();
      setupStickyNav();
      // Restore the section or persistent proposal detail route.
      var initialTab = initialTabFromHash(location.hash || '');
      selectTab(initialTab, { skipHash: !!readProposalHashId(), focusHeading: !!location.hash });
      if (initialTab === 'settings') loadSettings();
      if (initialTab === 'links') loadSettings();
      if (initialTab === 'oauth') loadOAuthTab();
      if (readProposalHashId()) renderProposalsList();
      if (aiOn) {
        if (canManage) loadLinks();
        loadProposals();
        loadLogs();
      }
    } catch (e) {
      showFlash($('boot-flash'), e.message || String(e), false);
    }
  }

  var refreshBtn = $('refresh-status');
  if (refreshBtn) {
    refreshBtn.addEventListener('click', async function () {
      try {
        var s = await api('/status');
        applyStatus(s);
        if (aiOn) {
          if (canManage) loadLinks();
          loadProposals({ refreshDetail: true });
        }
      } catch (e) {
        showFlash($('status-flash'), e.message || String(e), false);
      }
    });
  }

  var logsFilter = $('logs-filter');
  if (logsFilter) {
    logsFilter.addEventListener('change', applyLogFilter);
  }
  var logsDebug = $('logs-debug');
  if (logsDebug) {
    logsDebug.addEventListener('change', applyLogFilter);
  }

  var filters = $('proposals-filters');
  if (filters) {
    filters.querySelectorAll('.filter-chip').forEach(function (chip) {
      chip.addEventListener('click', function () {
        setProposalsFilter(chip.getAttribute('data-filter'));
      });
    });
  }
  var proposalsSearch = $('proposals-search');
  if (proposalsSearch) {
    proposalsSearch.addEventListener('input', function () {
      proposalsSearchQuery = String(proposalsSearch.value || '');
      renderProposalsList();
    });
  }

  var dashPendingCard = $('dash-pending-card');
  if (dashPendingCard) {
    function goPending() {
      setProposalsFilter('pending');
      selectTab('proposals');
      loadTabData('proposals');
    }
    dashPendingCard.addEventListener('click', goPending);
    dashPendingCard.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        goPending();
      }
    });
  }

  setupDialogs();

  function routeFromLocation() {
    if (authGateShown) return;
    // A history traversal may emit both popstate and hashchange for the same URL.
    if (selectedLocationHash === String(location.hash || '')) return;
    var proposalId = readProposalHashId();
    if (proposalId) {
      selectTab('proposals', { skipHash: true, focusHeading: true });
      loadTabData('proposals');
      return;
    }
    var tab = tabFromHash(location.hash) || 'status';
    selectTab(tab, { skipHash: true, focusHeading: true });
    loadTabData(tab);
    if (tab === 'proposals') window.requestAnimationFrame(function () { window.scrollTo(0, proposalListScroll); });
  }
  window.addEventListener('hashchange', routeFromLocation);
  window.addEventListener('popstate', routeFromLocation);

${pageClientEditorJumpScript()}
${pageClientAutoRefreshScript()}
  boot();
})();
`;
}

/**
 * Dashboard auto-refresh on visibilitychange / focus (exported for tests; runs
 * inside the dashboard IIFE scope).
 */
export function pageClientEditorJumpScript(): string {
  return `
  /*
   * Jump links to the editor (#flow/<id>, #node/<id>). A click first asks an
   * already-open editor tab (BroadcastChannel 'node-red-ai-access', answered by
   * the editor sidebar script) to reveal the item; without an ack within 1000 ms
   * it opens a named window only when no live editor presence remains.
   */
  var EDITOR_WINDOW_NAME = 'node-red-editor';
  var REVEAL_CHANNEL = 'node-red-ai-access';
  function editorHashHref(kind, id) {
    var base = editorRoot && editorRoot !== '/' ? String(editorRoot).replace(/\\/$/, '') + '/' : '/';
    return base + '#' + (['flow', 'tab', 'subflow'].indexOf(kind) >= 0 ? 'flow' : kind === 'group' ? 'group' : 'node') + '/' + encodeURIComponent(String(id));
  }
  function proposalNodeJump(p, id, snapshotNodes) {
    if (!p || !p.status || p.status === 'pending' || p.status === 'conflict') return editorJumpLink('node', id, 'Show in editor', 'editor-jump-small');
    if (!snapshotNodes || !snapshotNodes[id] || !snapshotNodes[id].kind) return '';
    return '<button type="button" class="editor-jump-small" data-snapshot-focus="' + esc(id) + '" title="Select and center this node in the saved snapshot">Focus in snapshot</button>';
  }
  function editorJumpLink(kind, id, text, extraClass) {
    if (!id) return esc(text);
    return '<a class="editor-jump' + (extraClass ? ' ' + extraClass : '') + '" href="' +
      esc(editorHashHref(kind, id)) + '" target="' + EDITOR_WINDOW_NAME + '" rel="noopener" data-reveal-kind="' +
      esc(kind) + '" data-reveal-id="' + esc(String(id)) + '" title="Open in the Node-RED editor">' +
      esc(text) + '</a>';
  }
  function revealInEditor(kind, id, href) {
    var opened = false;
    var acknowledged = false;
    var ch;
    var timer;
    var scope = editorHashHref('node', '').split('#')[0];
    var key = REVEAL_CHANNEL + ':reveal:' + scope;
    var reqId = String(Date.now()) + '-' + String(Math.floor(Math.random() * 1e9));
    var message = { type: 'reveal', kind: kind, id: String(id), reqId: reqId, sentAt: Date.now(), scope: scope };
    function cleanup() {
      if (window.removeEventListener) window.removeEventListener('storage', onStorage);
      if (ch) { try { ch.close(); } catch (e) { /* ignore */ } }
    }
    function ack(m) {
      if (!m || m.type !== 'reveal-ack' || m.reqId !== reqId || acknowledged) return;
      // Even a missing node is handled by the editor card, without opening a second editor.
      acknowledged = true;
      var usedFallback = opened;
      opened = true;
      clearTimeout(timer);
      try {
        var pending = JSON.parse(localStorage.getItem(key) || 'null');
        if (pending && pending.reqId === reqId) localStorage.removeItem(key);
      } catch (e) { /* storage may be disabled */ }
      if (!usedFallback && typeof showToast === 'function') {
        showToast('Sent to Node-RED editor — switch to the editor tab to see this node', true, { durationMs: 4000, icon: 'resolved' });
      }
      cleanup();
    }
    function onStorage(ev) {
      if (ev.key !== key + ':ack' || !ev.newValue) return;
      try { ack(JSON.parse(ev.newValue)); } catch (e) { /* ignore */ }
    }
    if (window.addEventListener) window.addEventListener('storage', onStorage);
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        ch = new BroadcastChannel(REVEAL_CHANNEL);
        ch.onmessage = function (ev) { ack(ev && ev.data); };
      }
    } catch (e) { /* storage still works */ }
    timer = setTimeout(function () {
      if (opened) return;
      timer = setTimeout(cleanup, 30000);
      opened = true;
      // Heartbeats expire after crashes. Storage failures are inconclusive: avoid
      // navigating a named window that could contain undeployed editor changes.
      var liveEditor = false;
      try {
        var prefix = key + ':presence:';
        for (var i = 0; i < localStorage.length; i++) {
          var presenceKey = localStorage.key(i);
          if (!presenceKey || presenceKey.indexOf(prefix) !== 0) continue;
          var at = Number(localStorage.getItem(presenceKey));
          if (isFinite(at) && at > 0 && Date.now() - at <= 120000) liveEditor = true;
          else { localStorage.removeItem(presenceKey); i--; }
        }
      } catch (e) { liveEditor = true; }
      if (liveEditor) {
        if (typeof showToast === 'function') showToast('Switch to the Node-RED editor tab to open this item', true, { durationMs: 4000, icon: 'resolved' });
        return;
      }
      var hashAt = href.indexOf('#');
      var base = hashAt < 0 ? href : href.slice(0, hashAt);
      var hash = hashAt < 0 ? '' : href.slice(hashAt);
      var fallbackHref = base + (base.indexOf('?') < 0 ? '?' : '&') + 'aiAccessReveal=' + encodeURIComponent(reqId) + hash;
      var w = window.open(fallbackHref, EDITOR_WINDOW_NAME);
      if (typeof showToast === 'function') showToast('Opened Node-RED editor in a new tab', true, { durationMs: 4000, icon: 'resolved' });
      if (w) { try { w.focus(); } catch (e) { /* ignore */ } }
    }, 1000);
    // Persist before sending: an editor opened by the fallback can read the latest request.
    try { localStorage.setItem(key, JSON.stringify(message)); } catch (e) { /* storage may be disabled */ }
    if (ch && !opened) {
      try { ch.postMessage(message); } catch (e) { /* fallback opens the editor */ }
    }
  }

  document.addEventListener('click', function (ev) {
    var t = ev.target;
    var a = t && t.closest ? t.closest('a[data-reveal-id]') : null;
    if (!a) return;
    if (ev.button || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return; // new tab etc.
    ev.preventDefault();
    ev.stopPropagation();
    revealInEditor(a.getAttribute('data-reveal-kind'), a.getAttribute('data-reveal-id'), a.getAttribute('href'));
  });
`;
}

export function pageClientAutoRefreshScript(): string {
  return `
  /*
   * Auto-refresh when a tab left open becomes visible / focused again.
   * Throttled; skipped while a dialog (e.g. the one-time token modal) is open or
   * the user is typing in a field, so unsaved edits are never clobbered.
   * Settings forms are never reloaded automatically.
   */
  var AUTO_REFRESH_MIN_MS = 5000;
  var lastAutoRefresh = Date.now();
  var autoRefreshing = false;
  function autoRefreshBlocked() {
    if (document.querySelector('dialog[open]')) return true;
    if (document.querySelector('.approve-wrap [role="menu"]:not([hidden]), #mobile-menu:not([hidden])')) return true;
    var el = document.activeElement;
    if (el && el !== document.body) {
      var tag = (el.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable) return true;
    }
    return false;
  }
  async function autoRefresh() {
    if (document.visibilityState === 'hidden' || autoRefreshing) return;
    if (Date.now() - lastAutoRefresh < AUTO_REFRESH_MIN_MS || autoRefreshBlocked()) return;
    if (typeof proposalActionsInFlight === 'number' && proposalActionsInFlight > 0) return;
    lastAutoRefresh = Date.now();
    autoRefreshing = true;
    try {
      var gen = beginLoad('status');
      var s = await api('/status');
      if (!isLatestLoad('status', gen)) return;
      applyStatus(s);
      var sel = document.querySelector('nav.tabs button[aria-current="page"]');
      var tab = sel ? sel.getAttribute('data-tab') : '';
      if (aiOn) {
        if (canManage) loadLinks({ auto: true });
        loadProposals({ keepFlash: true, auto: true });
        loadLogs({ auto: true });
      }
      if (tab === 'oauth') { loadOAuthStatus(); loadOAuthClients(); }
      document.documentElement.setAttribute('data-auto-refreshed', String(lastAutoRefresh));
    } catch (e) {
      // Quiet: the manual Refresh button still reports errors.
    } finally {
      autoRefreshing = false;
    }
  }
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') autoRefresh();
  });
  window.addEventListener('focus', autoRefresh);

`;
}

export function pageClientScript(): string {
  return (
    pageClientScriptPartA() +
    pageClientScriptPartATimeCopy() +
    pageClientScriptPartAFormat() +
    pageClientScriptPartAAudit() +
    pageClientScriptPartATabs() +
    pageClientScriptPartA2() +
    pageClientScriptPartB() +
    pageClientScriptPartBDiff() +
    pageClientScriptPartBDiffPresence() +
    pageClientScriptPartBDiffView() +
    pageClientScriptPartBDiffView2() +
    pageClientScriptPartB2() +
    pageClientReviewScript() +
    pageClientVisualScript() +
    pageClientScriptPartB2Actions() +
    pageClientScriptPartB2Cards() +
    pageClientScriptPartB2CardsList() +
    pageClientScriptPartB2Focus() +
    pageClientScriptPartB2Apply() +
    pageClientScriptPartC() +
    pageClientScriptPartCLogs() +
    pageClientScriptPartD() +
    pageClientSettingsScript() +
    pageClientScriptPartDBoot()
  ).trim();
}
