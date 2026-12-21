/** CSS for the /ai-access dashboard (light theme only; no dark-mode variant). */

import { DIFF_SPLIT_MIN_PX } from './diff-ui.js';

function pageStylesPartA(): string {
  return `
:root {
  color-scheme: light;
  --bg: #eef2f5;
  --ink: #1a2330;
  --muted: #5a6a7a;
  --accent: #0a5c45;
  --accent-soft: #dceee7;
  --warn-bg: #fff7eb;
  --warn-border: #d9a15b;
  --danger: #9b2c2c;
  --card: #ffffff;
  --line: #cfd8e3;
  --ok: #1b6b4a;
  --soft: #f4f7fa;
  --input-bg: #ffffff;
}
* { box-sizing: border-box; }
/* Author display rules (e.g. .ttl-custom-row { display:flex }) must not defeat [hidden]. */
[hidden] { display: none !important; }
body {
  margin: 0;
  font-family: "Source Sans 3", "Segoe UI", sans-serif;
  background:
    radial-gradient(ellipse at 0% 0%, #d4ebe2 0%, transparent 45%),
    linear-gradient(165deg, #e8eef3 0%, var(--bg) 55%, #e4ebe6 100%);
  color: var(--ink);
  min-height: 100vh;
  font-size: 17px;
  line-height: 1.55;
}
main {
  width: 100%;
  max-width: 1600px;
  margin: 0 auto;
  padding: 2.25rem clamp(0.85rem, 2.5vw, 1.75rem) 3.5rem;
}
h1 {
  font-size: clamp(1.85rem, 3.5vw, 2.45rem);
  letter-spacing: -0.03em;
  margin: 0 0 0.35rem;
}
.lede {
  color: var(--muted);
  font-size: 1.02rem;
  line-height: 1.5;
  margin: 0 0 0.85rem;
}
/* Signed-out card: same look as the OAuth consent / sign-in page (light only). */
.auth-gate {
  --sg-bg: #f3f4f6; --sg-card: #fff; --sg-text: #111827; --sg-muted: #4b5563; --sg-line: #e5e7eb;
  --sg-soft: #f9fafb; --sg-brand: #0a5c45; --sg-brand-2: #084b38; --sg-focus: #2563eb;
  color-scheme: light;
  position: fixed; inset: 0; z-index: 1000; overflow: auto;
  display: flex; align-items: center; justify-content: center; padding: 24px 16px;
  background: var(--sg-bg); color: var(--sg-text);
  font: 15px/1.5 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
}
.auth-gate[hidden] { display: none !important; }
body.signed-out { overflow: hidden; }
.auth-gate * { box-sizing: border-box; }
.auth-gate .sg-card { width: 100%; max-width: 440px; margin: 0; background: var(--sg-card); border: 1px solid var(--sg-line); border-radius: 16px; box-shadow: 0 10px 30px rgba(0,0,0,.08); overflow: hidden; }
.auth-gate .sg-head { display: flex; align-items: center; gap: 12px; padding: 18px 22px; border-bottom: 1px solid var(--sg-line); }
.auth-gate .logo { width: 40px; height: 40px; flex: none; }
.auth-gate .sg-brand b { display: block; font-size: 15px; }
.auth-gate .sg-brand span { font-size: 13px; color: var(--sg-muted); }
.auth-gate .sg-body { padding: 20px 22px 22px; }
.auth-gate h1 { font-size: 19px; line-height: 1.3; margin: 0 0 6px; color: var(--sg-text); }
.auth-gate .sg-sub { margin: 0 0 14px; color: var(--sg-muted); font-size: 14px; }
.auth-gate .sg-status { font-size: 14px; color: var(--sg-muted); margin: 0 0 14px; }
.auth-gate .sg-status.error { color: var(--danger); }
.auth-gate .sg-actions { display: flex; gap: 10px; }
.auth-gate button { font: inherit; border-radius: 10px; padding: 10px 16px; cursor: pointer; border: 1px solid var(--sg-line); background: var(--sg-card); color: var(--sg-text); }
.auth-gate button:focus-visible, .auth-gate input:focus-visible, .auth-gate a:focus-visible { outline: 3px solid var(--sg-focus); outline-offset: 2px; }
.auth-gate button[disabled] { opacity: .6; cursor: default; }
.auth-gate .sg-primary { flex: 1; background: var(--sg-brand); border-color: var(--sg-brand); color: #fff; font-weight: 600; }
.auth-gate .sg-primary:hover:not([disabled]) { background: var(--sg-brand-2); }
.auth-gate .sg-secondary { flex: none; }
.auth-gate .sg-login { display: grid; gap: 10px; margin: 0 0 4px; }
.auth-gate .sg-login label { display: grid; gap: 4px; font-size: 13px; color: var(--sg-muted); }
.auth-gate .sg-login input { font: inherit; padding: 9px 11px; border-radius: 10px; border: 1px solid var(--sg-line); background: var(--sg-soft); color: var(--sg-text); }
.auth-gate .sg-editor-option { display: inline-block; margin: 10px 0 14px; font-size: 14px; }
.auth-gate .sg-editor-option[hidden] { display: none; }
.auth-gate .sg-foot { padding: 12px 22px; border-top: 1px solid var(--sg-line); font-size: 14px; font-weight: 500; color: var(--sg-text); background: var(--sg-soft); }
.auth-gate a { color: var(--sg-focus); }
@media (max-width: 699px) {
  .diff-mode-toggle button[data-diff-mode="split"], button[data-conflict-diff-mode="split"] { display: none; }
}
@media (max-width: 420px) { .auth-gate .sg-actions { flex-direction: column-reverse; } .auth-gate .sg-secondary { flex: 1; } }
`;
}

function pageStylesPartA2(): string {
  return `
/* Layout uses the existing palette, including any host theme variable overrides. */
.settings-layout { display: block; min-width: 0; }
nav.tabs { display: flex; align-items: center; gap: 2px; }
nav.tabs button { display: inline-flex; align-items: center; gap: 6px; border: 0; background: transparent; color: var(--ink); padding: 8px 10px; border-radius: 6px; cursor: pointer; font: inherit; white-space: nowrap; }
nav.tabs button svg { flex: 0 0 16px; }
nav.tabs button:hover { background: var(--soft); }
.settings-layout :is(button, summary, [role="button"]):focus { outline: none; }
.settings-layout :is(button, summary, [role="button"]):focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
nav.tabs button[aria-current="page"] { background: var(--accent-soft); color: var(--accent); font-weight: 600; }
.settings-layout > section.panel { min-width: 0; }
section.panel h2 {
  padding-bottom: 0.65rem;
  border-bottom: 1px solid var(--line);
  font-size: 1.65rem;
  font-weight: 500;
}
section.panel > h3 { margin: 1.4rem 0 0.75rem; font-size: 1.15rem; font-weight: 600; }
.settings-subpart > h3 { margin: 1.4rem 0 0.75rem; font-size: 1.15rem; }
@media (max-width: 768px) {
  .settings-layout > section.panel { padding: 1rem; }
}
.tab-badge {
  display: inline-block;
  margin-left: 0.25rem;
  min-width: 1.15rem;
  max-width: 14rem;
  padding: 0.05rem 0.45rem;
  border-radius: 999px;
  background: var(--card);
  color: var(--accent);
  font-size: 0.85rem;
  font-weight: 700;
  line-height: 1.25;
  vertical-align: middle;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
nav.tabs button[aria-current="page"] .tab-badge {
  background: rgba(255, 255, 255, 0.92);
  color: var(--accent);
}
section.panel {
  display: none;
  background: var(--card);
  border: 1px solid var(--line);
  border-radius: 10px;
  padding: 1.15rem 1.25rem 1.35rem;
}
section.panel.active { display: block; }
section.panel h2 {
  margin: 0 0 0.75rem;
  font-size: 1.65rem;
}
/* Tab navigation focuses these headings for screen-reader announcements. */
h1[tabindex="-1"]:focus,
h2[tabindex="-1"]:focus {
  outline: none;
}
.panel-header { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem; margin-bottom: 0.75rem; }
section.panel .panel-header h2 { margin: 0; }
.segmented-control { display: inline-flex; margin-left: auto; }
.segmented-control button { font: inherit; font-size: 0.85rem; padding: 0.4rem 0.65rem; border: 1px solid var(--line); background: var(--card); color: var(--ink); cursor: pointer; }
.segmented-control button + button { border-left: 0; }
.segmented-control button:first-child { border-radius: 7px 0 0 7px; }
.segmented-control button:last-child { border-radius: 0 7px 7px 0; }
.segmented-control button[aria-checked="true"] { background: var(--accent); color: #fff; }
.segmented-control button:disabled { opacity: 0.5; cursor: not-allowed; }
.segmented-control button:focus-visible { position: relative; outline: 2px solid var(--accent); outline-offset: 2px; }

.warning {
  background: var(--warn-bg);
  border: 1px solid var(--warn-border);
  border-radius: 10px;
  padding: 0.95rem 1.1rem;
  margin-bottom: 1.15rem;
}
.warning h2 { margin: 0 0 0.35rem; font-size: 1.05rem; }
.warning p { margin: 0; line-height: 1.45; }
dl.status {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.25rem;
  margin: 0;
}
dt { color: var(--muted); }
dl.status dd { margin-bottom: 0.75rem; }
dd {
  margin: 0;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 0.9rem;
  word-break: break-all;
}
.badge {
  display: inline-block;
  margin-top: 0.9rem;
  padding: 0.22rem 0.55rem;
  border-radius: 6px;
  cursor: help;
  background: var`;
}

function pageStylesPartB(): string {
  return `(--accent-soft);
  color: var(--accent);
  font-size: 0.82rem;
  font-weight: 650;
}
.muted { color: var(--muted); font-size: 0.92rem; }
.empty-state {
  padding: 1.25rem 0.85rem;
  text-align: left;
  border: 1px dashed var(--line);
  border-radius: 8px;
  background: var(--soft);
}
.empty-state .empty-title {
  margin: 0 0 0.25rem;
  font-weight: 650;
  color: var(--ink);
}
.empty-state .muted { margin: 0; }
.row-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
  justify-content: flex-end;
  align-items: center;
}
.links-table { width: 100%; border-collapse: collapse; }
.links-table th, .links-table td {
  text-align: left;
  padding: 0.45rem 0.4rem;
  border-bottom: 1px solid var(--line);
  vertical-align: middle;
}
.kind-badge {
  display: inline-block;
  padding: 0.12rem 0.45rem;
  border-radius: 4px;
  font-size: 0.88rem;
  font-weight: 650;
  white-space: nowrap;
  background: var(--soft);
  color: #3a4a42;
}
.kind-badge.kind-get_link { background: #e8f1fb; color: #1a4a7a; }
.kind-badge.kind-rest { background: #eef6ea; color: #2a5a28; }
.kind-badge.kind-mcp { background: #f4efe6; color: #6a4a14; }
.token-kind-label {
  margin: 0 0 0.35rem;
  font-weight: 650;
  color: var(--ink);
}
button.action.copied {
  background: var(--accent-soft);
  border-color: var(--accent);
  color: var(--accent);
}
.row {
  display: flex;
  justify-content: flex-start;
  flex-wrap: wrap;
  gap: 0.55rem;
  align-items: end;
  margin-bottom: 0.85rem;
}
label {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  font-size: 0.85rem;
  color: var(--muted);
}
input, select, textarea, button.action {
  font: inherit;
  border: 1px solid var(--line);
  border-radius: 7px;
  padding: 0.4rem 0.55rem;
  background: var(--card);
  color: var(--ink);
}
textarea { min-height: 4rem; width: min(100%, 28rem); }
button.action {
  cursor: pointer;
  background: var(--accent);
  border-color: var(--accent);
  color: #fff;
  font-weight: 600;
}
button.action.secondary {
  background: var(--card);
  color: var(--ink);
  border-color: var(--line);
}
button.action.danger {
  background: var(--danger);
  border-color: var(--danger);
}
button.action:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.9rem;
}
th, td {
  text-align: left;
  padding: 0.45rem 0.35rem;
  border-bottom: 1px solid var(--line);
  vertical-align: top;
}
th { color: var(--muted); font-weight: 600; }
.token-once {
  background: var(--soft);
  border: 1px dashed var(--accent);
  border-radius: 8px;
  padding: 0.75rem 0.9rem;
  margin: 0.75rem 0;
  word-break: break-all;
}
.token-once strong { display: block; margin-bottom: 0.35rem; }
.token-once .token-copy-block {
  margin: 0.6rem 0;
  padding: 0.55rem 0.65rem;
  background: var(--card);
  border: 1px solid var(--line);
  border-radius: 6px;
  font-size: 0.8rem;
  white-space: pre-wrap;
  word-break: break-word;
}
.token-once #token-copy-btn { margin-top: 0.35rem; }
.token-once #token-docs-hint { margin: 0.45rem 0 0; }
.token-usage {
  background: var(--panel-soft, var(--soft));
  border: 1px solid var(--line);
  border-radius: 8px;
  padding: 0.75rem 0.9rem;
  margin: 0.75rem 0;
}
.token-usage .token-kind-label { font-weight: 600; margin: 0 0 0.25rem; }
.token-usage .token-copy-block {
  margin: 0.6rem 0;
  padding: 0.55rem 0.65rem;
  background: var(--card);
  border: 1px solid var(--line);
  border-radius: 6px;
  font-size: 0.8rem;
  white-space: pre-wrap;
  word-break: break-word;
}
.token-usage .token-usage-note { font-size: 0.85rem; margin: 0.4rem 0 0; }
dialog.token-modal { width: min(720px, 94vw); max-width: min(720px, 94vw); max-height: 90vh; overflow: auto; }
.token-modal-head { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; }
.token-modal-close { min-width: 2.2rem; font-size: 1.1rem; line-height: 1; }
.token-modal-warning {
  margin: 0.4rem 0 0.6rem;
  padding: 0.5rem 0.65rem;
  border: 1px solid #f0c36d;
  background: #fff8e5;
  border-radius: 6px;
  color: #6b4a00;
}
.flash {
  margin: 0.5rem 0 0.85rem;
  padding: 0.55rem 0.7rem;
  border-radius: 7px;
  font-size: 0.9rem;
}
.flash.error { background: #fdecec; color: var(--danger); }
.flash.ok { background: #e8f6ef; color: var(--ok); }
.proposal-detail {
  margin-top: 0.75rem;
  padding: 0.75rem;
  background: var(--soft);
  border-radius: 8px;
  border: 1px solid var(--line);
  overflow-wrap: anywhere;
}
.proposal-detail pre {
  margin: 0.4rem 0 0;
  white-space: pre;
  font-family: ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace;
  font-size: 0.82rem;
  max-height: 14rem;
  overflow: auto;
}
.readonly-note {
  margin: 0 0 0.85rem;
  color: var(--muted);
  font-size: 0.92rem;
}
`;
}

function pageStylesPartC(): string {
  return `
.logs-toolbar { margin-bottom: 0.65rem; }
table.audit-table {
  table-layout: fixed;
  width: 100%;
}
.audit-table .col-when {
  width: 9.5rem;
  min-width: 9.5rem;
  white-space: nowrap;
  overflow-wrap: normal;
  word-break: normal;
}
.audit-table .col-action {
  width: 6.5rem;
  min-width: 6.5rem;
  white-space: nowrap;
  overflow-wrap: normal;
  word-break: normal;
}
.audit-table .col-actor {
  width: 9rem;
  min-width: 8rem;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  overflow-wrap: normal;
  word-break: normal;
}
.audit-table .col-details { width: auto; }
.audit-table td.col-details, .audit-table th.col-details {
  overflow-wrap: anywhere;
  word-break: break-word;
  white-space: normal;
}
.action-badge {
  display: inline-block;
  padding: 0.12rem 0.45rem;
  border-radius: 5px;
  font-size: 0.88rem;
  font-weight: 650;
  letter-spacing: 0.01em;
  white-space: nowrap;
  background: #eef2f5;
  color: var(--ink);
}
.action-badge.action-created { background: #e8f1fb; color: #1a4a7a; }
.action-badge.action-approved { background: #e8f6ef; color: var(--ok); }
.action-badge.action-rejected { background: #f4efe6; color: #6a4a14; }
.action-badge.action-failed { background: #fdeceb; color: var(--danger); }
.audit-summary { line-height: 1.4; }
.audit-raw {
  margin-top: 0.25rem;
  font-size: 0.8rem;
}
.audit-raw summary {
  cursor: pointer;
  color: var(--muted);
  user-select: none;
}
.audit-raw pre {
  margin: 0.35rem 0 0;
  white-space: pre-wrap;
  word-break: break-word;
  max-height: 10rem;
  overflow: auto;
  font-size: 0.88rem;
  background: var(--soft);
  padding: 0.4rem 0.5rem;
  border-radius: 6px;
}
.id-short {
  font-size: 0.85em;
  cursor: help;
  border-bottom: 1px dotted var(--line);
}
`;
}

function pageStylesPartD(): string {
  return `
.diff-mode-toggle {
  display: inline-flex;
  border: 1px solid var(--line);
  border-radius: 7px;
  overflow: hidden;
  background: var(--soft);
}
/* Keep the ring inside the segmented group's rounded overflow clip. */
.settings-layout .diff-mode-toggle button:focus-visible { outline-offset: -3px; border-radius: inherit; }
.diff-mode-toggle button {
  border: 0;
  background: transparent;
  color: var(--muted);
  font: inherit;
  font-size: 0.82rem;
  padding: 0.28rem 0.65rem;
  cursor: pointer;
}
.diff-mode-toggle button[aria-pressed="true"] {
  background: var(--accent);
  color: #fff;
}
.diff-summary { margin: 0 0 0.35rem; }
.status-pill.conflict { background: #fff1df; color: #9a4700; border: 1px solid #edbd80; }
.rebase-chip { font-size: 0.8rem; color: #245d46; background: #eaf5ee; border-radius: 4px; padding: 0.2rem 0.4rem; }
.proposal-conflicts { background: #fff8ee; border: 1px solid #edbd80; border-radius: 6px; padding: 1rem; margin: 0.75rem 0; overflow-wrap: anywhere; }
.proposal-conflict { border-bottom: 1px solid #edbd80; padding-bottom: 0.75rem; margin-bottom: 0.75rem; }
.stale-banner {
  margin: 0 0 0.55rem;
  padding: 0.45rem 0.6rem;
  background: var(--warn-bg);
  border: 1px solid var(--warn-border);
  border-radius: 6px;
  color: #6a4a14;
  font-size: 0.9rem;
}
.diff-section { margin-top: 0.55rem; }
.diff-section h4 {
  margin: 0 0 0.3rem;
  font-size: 0.92rem;
}
.diff-section ul {
  margin: 0;
  padding-left: 1.1rem;
}
.modified-node {
  margin: 0.35rem 0 0.55rem;
  padding-bottom: 0.35rem;
  border-bottom: 1px solid var(--line);
}
.prop-change { margin: 0.25rem 0 0.35rem; font-size: 0.88rem; }
.prop-change-scalar.split {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  gap: 0.45rem;
  align-items: start;
}
.prop-change-scalar .scalar-side {
  min-width: 0;
}
.prop-change-scalar .scalar-side .side-label {
  display: block;
  font-size: 0.88rem;
  color: var(--muted);
  margin-bottom: 0.15rem;
}
`;
}

function pageStylesPartE(): string {
  return `
.shareddiff, .unified { min-width: 0; margin-top: 4px; border: 1px solid var(--line); border-radius: 5px; overflow: hidden; background: var(--soft); }
.diffrow { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 0; }
.diffscroll { max-height: 26rem; overflow: auto; }
.diffheaders { position: sticky; top: 0; z-index: 1; background: #eef2f5; }
.diffhead { background: #eef2f5; color: var(--muted); font: 650 0.85rem/1.4 ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace; letter-spacing: 0.02em; padding: 0.2rem 0.55rem; border-bottom: 1px solid var(--line); }
.shareddiff .diffrow > :last-child { border-left: 1px solid var(--line); }
.shareddiff .diffcol { min-width: 0; min-height: 24px; }
.line, .unifiedline { display: flex; font: 0.88rem/1.4 ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace; white-space: pre-wrap; color: var(--muted); padding: 0 0.35rem 0 0; }
.line span, .unifiedline span { min-width: 0; overflow-wrap: anywhere; }
.line i, .unifiedline i { flex: 0 0 2.6rem; font-style: normal; text-align: right; padding-right: 0.35rem; color: #8a97a6; border-right: 1px solid var(--line); user-select: none; }
.line b, .unifiedline b { flex: 0 0 1.1rem; text-align: center; font-weight: 650; user-select: none; }
.line span, .unifiedline span { padding-left: 0.35rem; }
.line.del, .unifiedline.del { background: #fdeceb; color: #7a1f1f; }
.line.ins, .unifiedline.ins { background: #e6f6ec; color: #145a32; }
.line.equal, .unifiedline.equal { background: var(--soft); color: var(--muted); }
.shareddiff .filler { background: #f0f3f6; }
.fieldsummary { display: flex; align-items: center; gap: 10px; margin: 8px 0; color: #6b7986; font-size: 12px; }
.fieldsummary .diffmodes { margin-left: auto; flex-shrink: 0; }
.diffmodes button { font-size: 12px; padding: 5px 9px; background: var(--card); }
.diffmodes button[aria-pressed="true"] { color: var(--accent); background: #e8f2ee; box-shadow: inset 0 0 0 1px #82af9e; font-weight: 650; }
.diff-before { color: var(--danger); word-break: break-word; }
.diff-after { color: var(--ok); word-break: break-word; }
`;
}

function pageStylesPartF(): string {
  return `
.proposal-detail {
  scroll-margin-top: var(--nav-height, 6rem);
}
.proposal-detail.proposal-highlight {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
  box-shadow: 0 0 0 4px var(--accent-soft);
}
.proposal-heading {
  font-size: 1.05rem;
  font-weight: 650;
  margin: 0 0 0.15rem;
  letter-spacing: -0.01em;
}
.proposal-id {
  margin: 0 0 0.35rem;
  font-size: 0.8rem;
}
.node-presence {
  margin: 0.35rem 0 0.55rem;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: var(--soft);
}
.node-presence > summary {
  cursor: pointer;
  padding: 0.4rem 0.55rem;
  user-select: none;
  list-style: none;
}
.node-presence > summary::-webkit-details-marker { display: none; }
.node-presence.node-added > summary { background: #e6f6ec; }
.node-presence.node-removed > summary { background: #fdeceb; }
.presence-summary-text { font-weight: 600; }
.presence-body { padding: 0.35rem 0.55rem 0.55rem; }
.presence-key-fields { margin-bottom: 0.35rem; }
.presence-all-props {
  margin-top: 0.35rem;
  border-top: 1px dashed var(--line);
  padding-top: 0.25rem;
}
.presence-all-props > summary {
  cursor: pointer;
  color: var(--muted);
  font-size: 0.85rem;
  user-select: none;
}
.presence-text { margin: 0.25rem 0; }
.presence-text > summary {
  cursor: pointer;
  font-size: 0.88rem;
  user-select: none;
}
.presence-text-toolbar {
  display: flex;
  gap: 0.4rem;
  margin: 0.25rem 0;
}
.presence-preview-toggle {
  font: inherit;
  font-size: 0.8rem;
  padding: 0.15rem 0.55rem;
  border: 1px solid var(--line);
  border-radius: 4px;
  background: var(--card);
  color: var(--ink);
  cursor: pointer;
}
.presence-preview-toggle[aria-pressed="true"] {
  background: var(--accent-soft);
  border-color: var(--accent);
}
.presence-preview-host {
  margin: 0.3rem 0;
  border: 1px solid var(--line);
  border-radius: 5px;
  background: var(--card);
  overflow: hidden;
}
.presence-preview-frame {
  display: block;
  width: 100%;
  min-height: 10rem;
  max-height: 18rem;
  border: 0;
  background: var(--card);
}
.presence-pre {
  margin: 0.3rem 0 0;
  white-space: pre;
  overflow: auto;
  max-height: 14rem;
  font-family: ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace;
  font-size: 0.88rem;
  line-height: 1.4;
  background: var(--card);
  border: 1px solid var(--line);
  border-radius: 5px;
  padding: 0.4rem 0.5rem;
}
.vs-current {
  margin-top: 0.85rem;
  border-top: 1px dashed var(--line);
  padding-top: 0.55rem;
}
.vs-current > summary {
  cursor: pointer;
  color: var(--muted);
  font-size: 0.9rem;
  user-select: none;
}
@media (max-width: ${DIFF_SPLIT_MIN_PX}px) {
  .prop-change-scalar.split {
    grid-template-columns: 1fr;
  }
  .prop-change-scalar .scalar-arrow { display: none; }
}
@media (max-width: 640px) {
  dl.status { grid-template-columns: 1fr; }
  .audit-table .col-when { width: 7.5rem; min-width: 7.5rem; }
  .audit-table .col-action { width: 5.5rem; min-width: 5.5rem; }
  .audit-table .col-actor { width: 7rem; min-width: 6rem; }
}
`;
}

function pageStylesPartG(): string {
  return `
.dash-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.65rem;
  margin: 0 0 1rem;
}
.dash-card {
  border-bottom: 1px solid var(--line);
  padding: 0.75rem 0;
}
.dash-card-clickable { cursor: pointer; }
.dash-card-clickable:hover { border-color: var(--accent); background: var(--accent-soft); }
.dash-label { color: var(--muted); font-size: 0.8rem; margin-bottom: 0.2rem; }
.dash-value { font-size: 1.25rem; font-weight: 700; letter-spacing: -0.02em; }
.permissions-blurb { margin: 0 0 1rem; max-width: 42rem; line-height: 1.45; }
.tech-details { margin: 0.5rem 0 0; }
.tech-details > summary {
  cursor: pointer;
  color: var(--muted);
  font-size: 0.92rem;
  user-select: none;
  margin-bottom: 0.45rem;
}
.filter-row {
  display: flex;
  justify-content: flex-start;
  flex-wrap: nowrap;
  overflow-x: auto;
  gap: 0.4rem;
  /* Reserve the 2px outline + 2px offset and rounding room without moving content. */
  padding: 5px;
  margin: -5px -5px calc(0.75rem - 5px);
  align-items: center;
}
.proposals-search {
  flex: 1 1 12rem;
  min-width: 10rem;
  max-width: 22rem;
  border: 1px solid var(--line);
  border-radius: 8px;
  padding: 0.28rem 0.65rem;
  font: inherit;
  font-size: 0.88rem;
  background: var(--card);
  color: var(--ink);
}
.proposals-search:focus {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
}
button.id-copy {
  display: inline;
  margin: 0;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
  vertical-align: baseline;
}
button.id-copy:hover .id-short,
button.id-copy:focus .id-short {
  text-decoration: underline;
  text-underline-offset: 2px;
}
button.id-copy:focus-visible { border-radius: 3px; }
.filter-chip {
  border: 1px solid var(--line);
  background: var(--card);
  color: var(--ink);
  border-radius: 999px;
  padding: 0.28rem 0.75rem;
  font: inherit;
  font-size: 0.88rem;
  cursor: pointer;
}
.filter-chip[aria-pressed="true"] {
  background: var(--accent);
  border-color: var(--accent);
  color: #fff;
}
.proposal-card-compact {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem 0.75rem;
  align-items: baseline;
  padding: 0.55rem 0.75rem;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--soft);
  margin-top: 0.45rem;
  cursor: pointer;
}
.proposal-card-compact:hover { border-color: var(--accent); }
.proposal-plain-summary { margin: 0.15rem 0 0.35rem; color: var(--ink); font-size: 0.95rem; }
.proposal-meta-line { color: var(--muted); font-size: 0.88rem; }
.proposal-flow { color: var(--ink); font-weight: 600; }
.editor-jump { color: inherit; text-decoration: underline dotted; text-underline-offset: 2px; }
.editor-jump:hover { color: var(--accent, #8f0000); text-decoration-style: solid; }
.editor-jump-small { font-size: 12px; font-weight: 500; margin-left: 6px; }
.editor-jump-small::after { content: ' \\2197'; }
.proposal-changes { margin: 0.35rem 0 0.55rem; }
.delete-banner {
  margin: 0 0 0.55rem;
  padding: 0.55rem 0.7rem;
  background: #fdeceb;
  border: 1px solid #e2a0a0;
  border-radius: 6px;
  color: var(--danger);
  font-weight: 650;
  font-size: 0.92rem;
}
.secret-patterns-empty-warning {
    list-style: none;
    color: #b42318;
    font-weight: 600;
  }
  .restored-secrets-danger {
    border-color: #b42318 !important;
    background: #fef3f2 !important;
    color: #7a271a;
  }
  .restored-secrets-danger .proposal-warnings-title { color: #b42318; font-weight: 700; }
  .proposal-warnings {
  margin: 0 0 0.55rem;
  padding: 0.55rem 0.7rem;
  background: #fff8e8;
  border: 1px solid #e0c070;
  border-radius: 6px;
  color: #6a4a14;
  font-size: 0.9rem;
}
.proposal-warnings-title {
  margin: 0 0 0.35rem;
  font-weight: 650;
  font-size: 0.92rem;
}
.proposal-warnings ul {
  margin: 0;
  padding-left: 1.15rem;
}
.proposal-warnings li {
  margin: 0.15rem 0;
  line-height: 1.4;
}
.proposal-warnings .warn-code {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.82em;
  opacity: 0.85;
}
.diff-warnings {
  margin: 0.45rem 0 0.65rem;
}
.danger-text { color: var(--danger); }
.ttl-custom-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  align-items: flex-end;
  /* No extra margin: sit on the same baseline as sibling fields in .row. */
  margin: 0;
  align-self: flex-end;
}
.ttl-custom-row label { margin: 0; }
.ttl-long-warn {
  margin: 0.5rem 0 0;
  color: #b42318;
  font-size: 0.9rem;
}
.ttl-reset-note {
  margin: 0.35rem 0 0;
  color: var(--muted, #667);
  font-size: 0.85rem;
}
.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
.token-once .copy-ai-primary {
  font-size: 1.05rem;
  padding: 0.65rem 1rem;
  width: 100%;
  max-width: 28rem;
}
.mcp-setup-panel {
  margin: 0.75rem 0 0.25rem;
}
.mcp-setup-fallback {
  margin: 0 0 0.65rem;
}
.mcp-setup-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
  margin: 0 0 0.65rem;
}
.mcp-setup-tab {
  appearance: none;
  border: 1px solid var(--border, #ccd);
  background: var(--surface, var(--card));
  color: inherit;
  border-radius: 4px;
  padding: 0.35rem 0.65rem;
  font: inherit;
  cursor: pointer;
}
.mcp-setup-tab.is-active {
  border-color: var(--accent, #1a4a7a);
  background: #e8f1fb;
}
.mcp-setup-snippet {
  margin: 0 0 0.65rem;
  padding: 0.75rem;
  overflow: auto;
  max-height: 16rem;
  font-size: 0.85rem;
  white-space: pre-wrap;
  word-break: break-word;
  background: var(--code-bg, var(--soft));
  border-radius: 4px;
}
`;
}

function pageStylesPartH(): string {
  return `
.stale-group {
  margin: 1rem 0 0;
  border: 1px solid var(--warn-border);
  border-radius: 8px;
  background: var(--warn-bg);
  padding: 0.35rem 0.75rem 0.75rem;
}
.stale-group > summary {
  cursor: pointer;
  font-weight: 650;
  color: #6a4a14;
  padding: 0.45rem 0;
  user-select: none;
}
.stale-group-actions { margin: 0.35rem 0 0.55rem; }
.stale-item {
  margin: 0.55rem 0 0;
  padding: 0.55rem 0.65rem;
  background: var(--card);
  border: 1px solid var(--line);
  border-radius: 7px;
}
.stale-item-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem 0.75rem;
  align-items: center;
  justify-content: space-between;
}
.stale-item-main {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  min-width: 0;
}
.stale-reason {
  font-size: 0.85rem;
  font-weight: 400;
}
.stale-item-diff { margin-top: 0.45rem; }
.stale-item-diff > summary {
  cursor: pointer;
  color: var(--muted);
  font-size: 0.9rem;
  user-select: none;
}
.dismiss-vs-reject { margin: 0.25rem 0 0.45rem; font-size: 0.88rem; }
.vs-current-plain { margin: 0.45rem 0 0; }
.large-diff-btn {
  display: inline-block;
  cursor: pointer;
  color: var(--accent);
  font-weight: 600;
  list-style: none;
}
.large-diff-btn::-webkit-details-marker { display: none; }
.large-diff-details { margin-top: 0.25rem; }
.toast-host {
  /* Bottom-left: keeps clear of right-aligned table actions (e.g. Revoke). */
  position: fixed;
  left: 1rem;
  bottom: 1rem;
  z-index: 80;
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
  max-width: min(28rem, calc(100vw - 2rem));
}
.toast {
  background: var(--ink);
  color: #fff;
  padding: 0.9rem 1.05rem;
  border-radius: 10px;
  font-size: 1rem;
  line-height: 1.45;
  box-shadow: 0 10px 28px rgba(0,0,0,0.2);
}
.toast .toast-title { font-weight: 600; display: block; margin: 0 0 0.2rem; }
.toast .toast-body { display: block; }
.toast a.toast-link {
  color: #fff;
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 2px;
  margin-left: 0.35rem;
}
.toast.ok { background: var(--ok); }
.decided-more { margin: 0.75rem 0 0; display: flex; gap: 0.6rem; align-items: center; }
.toast.error { background: var(--danger); }
.dialog-proposal-title {
  margin: 0 0 0.55rem;
  font-weight: 600;
  font-size: 1.02rem;
  color: var(--ink);
  word-break: break-word;
}
.cross-tab-hint {
  margin: 0.75rem 0 0;
  padding: 0.65rem 0.8rem;
  background: var(--accent-soft);
  border-radius: 8px;
  font-size: 0.95rem;
}
.cross-tab-hint button {
  margin-left: 0.35rem;
  font: inherit;
  color: var(--accent);
  background: none;
  border: none;
  padding: 0;
  text-decoration: underline;
  cursor: pointer;
  font-weight: 600;
}
.search-cleared-note {
  margin: 0 0 0.65rem;
  font-size: 0.92rem;
}
dialog {
  border: 1px solid var(--line);
  border-radius: 10px;
  padding: 1rem 1.15rem;
  max-width: min(28rem, 94vw);
  box-shadow: 0 12px 40px rgba(26, 35, 48, 0.18);
}
dialog::backdrop { background: rgba(26, 35, 48, 0.35); }
dialog h3 { margin: 0 0 0.4rem; }
.dialog-actions { justify-content: flex-end; margin: 0.85rem 0 0; }
.advanced-block { margin: 0.45rem 0; }
.advanced-block > summary {
  cursor: pointer;
  color: var(--muted);
  font-size: 0.88rem;
  user-select: none;
}
.full-deploy-warn {
  margin: 0.35rem 0 0;
  color: var(--danger);
  font-size: 0.85rem;
}
.time-relative[title] { cursor: help; border-bottom: 1px dotted var(--line); }
.status-pill.pending, .status-pill.approved { color: var(--accent); background: #e8f3ed; border: 1px solid #bddbcd; }
.status-pill.conflict, .rebase-chip.conflict { color: #946000; background: #fff4d9; border: 1px solid #ecd298; }
.status-pill {
  display: inline-block;
  padding: 0.1rem 0.45rem;
  border-radius: 5px;
  font-size: 0.88rem;
  font-weight: 650;
  text-transform: capitalize;
}
.status-pill.pending { background: #e8f1fb; color: #1a4a7a; }
.status-pill.approved { background: #e8f6ef; color: var(--ok); }
.status-pill.rejected { background: #f4efe6; color: #6a4a14; }
.status-pill.failed { background: #fdeceb; color: var(--danger); }
.status-pill.withdrawn { background: #eef0f3; color: #4a5564; }
.status-pill.landed-after-withdraw { background: #fff3cd; color: #7a4b00; }
.status-pill.expired { background: #f3ebe0; color: #8a5a00; }
.status-pill.superseded { background: #ebe4f5; color: #5b3d8a; }
.debug-toggle {
  flex-direction: row;
  align-items: center;
  gap: 0.35rem;
  margin-left: auto;
}
.debug-toggle input { width: auto; }
`;
}

function pageStylesDashboard(): string {
  return `
.card {
  background: var(--card);
  border: 0;
  border-bottom: 1px solid var(--line);
  padding: 1.25rem 0;
  margin: 0;
}
.card h3 { margin: 0 0 0.75rem; font-size: 1.05rem; }
.card-head { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; margin-bottom: 0.5rem; }
.card-head h3 { margin: 0; }
.settings-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0;
  align-items: start;
  margin-bottom: 0;
}
.settings-grid .card { margin: 0; min-width: 0; }
/* Setting groups and form fields follow the same vertical reading order. */
.settings-subpart { padding-bottom: 1.25rem; border-bottom: 1px solid var(--line); }
section.panel:not(#section-proposals) .row { flex-direction: column; align-items: flex-start; }
/* Outrank the settings row above (including the ID specificity inside :not()). */
section.panel#section-links .row.token-create-row { flex-direction: row; flex-wrap: wrap; gap: 0.55rem; justify-content: flex-start; align-items: flex-end; }
.token-create-row > label, .token-create-row > button { flex: 0 0 auto; max-width: 100%; }
.token-create-row input, .token-create-row select { max-width: 100%; min-width: 0; }
#link-label { width: 16rem; }
#link-ttl-custom-amount { width: 7ch; box-sizing: border-box; }
@media (max-width: 600px) {
  section.panel#section-links .row.token-create-row { flex-direction: column; align-items: flex-start; }
  .token-create-row .ttl-custom-row { align-self: flex-start; max-width: 100%; flex-wrap: wrap; }
}
.logs-toolbar { padding-bottom: 1rem; border-bottom: 1px solid var(--line); }
.logs-toolbar .debug-toggle { margin-left: 0; }
section.panel { scroll-margin-top: 1rem; }
.proposal-conflict, .conflict-choice { padding: 1rem; margin: 0.75rem 0; border: 1px solid var(--warn-border); border-radius: 8px; background: var(--warn-bg); }
.conflict-option { margin: 0.8rem 0; }
.conflict-values dl { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.75rem; }
.conflict-values dl > div { min-width: 0; }
.conflict-values dd { margin: 0; }
.conflict-values pre { max-height: 20rem; overflow: auto; white-space: pre-wrap; overflow-wrap: anywhere; font-size: 0.92rem; }
.review-warnings .proposal-warnings { border: 0; padding: 0; background: transparent; }
.no-net-change { padding: 1rem; border: 1px solid var(--line); border-radius: 8px; }
.spinner { display: inline-block; width: 1em; height: 1em; border: 2px solid currentColor; border-right-color: transparent; border-radius: 50%; animation: recheck-spin .7s linear infinite; }
@keyframes recheck-spin { to { transform: rotate(360deg); } }
@media (max-width: 850px) { .conflict-values dl { grid-template-columns: 1fr; } }
@media (prefers-reduced-motion: reduce) { .spinner { animation: none; } }
.form-row { margin: 0 0 0.9rem; }
.form-row:last-child { margin-bottom: 0; }
.form-row > label, .form-row > .label { display: block; font-weight: 600; margin: 0 0 0.3rem; }
.field-line { display: flex; flex-wrap: nowrap; align-items: center; gap: 0.5rem; min-width: 0; }
.field-line .grow { flex: 1 1 auto; min-width: 0; }
.field-line input.num { width: 7.5rem; flex: 0 0 auto; }
.field-line select { flex: 0 1 auto; width: auto; max-width: 100%; min-width: 0; }
.field-line .unit { color: var(--muted); white-space: nowrap; }
.field-line code { overflow-wrap: anywhere; padding: 0.35rem 0.5rem; background: var(--soft); border-radius: 6px; }
.hint { display: block; color: var(--muted); font-size: 0.88rem; font-weight: 400; margin: 0.25rem 0 0; line-height: 1.4; }
.warn-text { color: #8a5a00; }
.toggle-row { display: flex; align-items: flex-start; gap: 0.5rem; justify-content: space-between; }

#oauth-enabled {
  appearance: none;
  box-sizing: border-box;
  display: inline-block;
  position: relative;
  width: 2.4rem;
  height: 1.35rem;
  flex: 0 0 auto;
  border: 1px solid var(--line);
  border-radius: 1rem;
  background: var(--line);
  cursor: pointer;
  vertical-align: middle;
}
#oauth-enabled::before {
  content: '';
  position: absolute;
  top: 0.15rem;
  left: 0.15rem;
  width: 0.9rem;
  height: 0.9rem;
  border-radius: 50%;
  background: var(--card);
}
#oauth-enabled:checked { background: var(--accent); border-color: var(--accent); }
#oauth-enabled:checked::before { left: calc(100% - 1.05rem); }
#oauth-enabled:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
#oauth-enabled:disabled { opacity: 0.5; cursor: not-allowed; }

.switch-label { display: flex; gap: 0.6rem; align-items: flex-start; cursor: pointer; }
.switch-label input { margin-top: 0.25rem; width: 1.05rem; height: 1.05rem; flex: 0 0 auto; }
.visual-move-toggle { display: flex; flex-direction: row; align-items: center; flex-shrink: 0; gap: 0.6rem; padding: 10px 14px; border-bottom: 1px solid #dce3e8; white-space: nowrap; cursor: pointer; }
.visual-move-toggle input { appearance: none; box-sizing: border-box; display: inline-block; position: relative; width: 2.4rem; height: 1.35rem; flex: 0 0 auto; border: 1px solid var(--red-ui-form-input-border-color, #888); border-radius: 1rem; background: var(--red-ui-form-input-border-color, #888); cursor: pointer; vertical-align: middle; }
.visual-move-toggle input::before { content: ''; position: absolute; top: 0.15rem; left: 0.15rem; width: 0.9rem; height: 0.9rem; border-radius: 50%; background: var(--red-ui-primary-background, #fff); }
.visual-move-toggle input:checked { background: var(--red-ui-text-color-link, #4682b4); border-color: var(--red-ui-text-color-link, #4682b4); }
.visual-move-toggle input:checked::before { left: calc(100% - 1.05rem); }
.visual-move-toggle input:focus-visible { outline: 2px solid var(--red-ui-form-input-border-selected-color, #4682b4); outline-offset: 3px; }
.visual-move-toggle input:disabled { opacity: 0.5; cursor: not-allowed; }
.lock-badge {
  font-size: 0.8rem; color: var(--muted); border: 1px solid var(--line);
  border-radius: 999px; padding: 0.1rem 0.5rem; white-space: nowrap;
}
.chip-list { list-style: none; display: flex; flex-wrap: wrap; gap: 0.4rem; margin: 0.5rem 0 0.6rem; padding: 0; }
.chip {
  display: inline-flex; align-items: center; gap: 0.25rem; padding: 0.15rem 0.25rem 0.15rem 0.55rem;
  border: 1px solid var(--line); border-radius: 999px; background: var(--soft); font-size: 0.85rem;
}
.chip code { background: none; padding: 0; }
.chip-remove {
  border: 0; background: transparent; color: var(--muted); cursor: pointer; font-size: 1rem;
  line-height: 1; padding: 0.1rem 0.35rem; border-radius: 999px;
}
.chip-remove:hover, .chip-remove:focus-visible { color: var(--danger); background: #fdecec; }
.chip-empty { font-size: 0.88rem; }
.notice { padding: 0.6rem 0.8rem; border-radius: 8px; background: var(--soft); border: 1px solid var(--line); }
.check-result { margin: 0.6rem 0 0; padding: 0.6rem 0.8rem; border-radius: 8px; font-weight: 600; overflow-wrap: anywhere; }
.check-result.is-ok { color: var(--ok); background: #e8f6ef; border: 1px solid #a8d8b4; }
.check-result.is-fail { color: var(--danger); background: #fdecec; border: 1px solid #f0c4c4; }
.check-result.is-pending { color: var(--muted); font-weight: 400; background: var(--soft); border: 1px solid var(--line); }
.steps { margin: 0.5rem 0 0.5rem 1.2rem; padding: 0; }
.steps li { margin: 0.2rem 0; }
.client-row, .conflict-list li { overflow-wrap: anywhere; }
.client-row {
  display: flex; align-items: center; justify-content: space-between; gap: 0.75rem;
  padding: 0.55rem 0; border-top: 1px solid var(--line);
}
.client-row:first-child { border-top: 0; }
.client-row .client-meta { color: var(--muted); font-size: 0.85rem; }
.conflict-list { margin: 0.4rem 0 0 1.2rem; padding: 0; }
.conflict-list li { margin: 0.25rem 0; }
@media (max-width: 640px) {
  .field-line { flex-wrap: wrap; }
}
`;
}

export function pageStyles(): string {
  return (
    pageStylesPartA() +
    pageStylesPartA2() +
    pageStylesPartB() +
    pageStylesPartC() +
    pageStylesPartD() +
    pageStylesPartE() +
    pageStylesPartF() +
    pageStylesPartG() +
    pageStylesPartH() +
    pageStylesDashboard() +
    pageStylesVisual()
  ).trim();
}

function pageStylesVisual(): string {
  return `
body { background: var(--bg); font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; font-size: 14px; }
.settings-layout > section.panel:not(#section-proposals) { font-size: 17px; }
main { max-width: 1600px; padding: 25px 30px 50px; }
.dashboard-header { position: sticky; top: 0; z-index: 40; height: 68px; display: flex; align-items: center; gap: 20px; padding: 0 30px; background: var(--card); border-bottom: 1px solid var(--line); }
.dashboard-brand { display: flex; align-items: center; gap: 10px; color: var(--ink); font-size: 16px; font-weight: 650; text-decoration: none; white-space: nowrap; flex-shrink: 0; }
.dashboard-brand .logo { width: 28px; height: 28px; flex: none; }
.dashboard-header .header-icons { margin-left: auto; gap: 4px; }
.header-icons button { width: 34px; height: 34px; justify-content: center; padding: 8px; }
.dashboard-header :is(button, a):focus, #mobile-menu button:focus { outline: none; }
.dashboard-header :is(button, a):focus-visible, #mobile-menu button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
#menu-toggle { display: none; font: inherit; background: transparent; border: 1px solid var(--line); border-radius: 6px; font-size: 21px; padding: 2px 8px; cursor: pointer; }
#menu-scrim { position: fixed; inset: 0; background: #182d3c66; z-index: 50; }
#mobile-menu { position: fixed; inset: 0 auto 0 0; width: min(290px, 90vw); padding: 22px; background: var(--card); z-index: 51; box-shadow: 5px 0 25px #152d3520; overflow-y: auto; }
#mobile-menu nav { flex-direction: column; align-items: stretch; gap: 8px; margin-top: 25px; }
#mobile-menu nav button { text-align: left; padding: 12px; }
.menu-heading { display: flex; align-items: center; justify-content: space-between; font-size: 18px; font-weight: 650; }
#menu-close { font: inherit; font-size: 24px; background: transparent; border: 0; cursor: pointer; }
.utility-divider { border: 0; border-top: 1px solid var(--line); margin: 8px 0; width: 100%; }
#section-proposals { background: transparent; padding: 0; border: 0; }
#proposals-list-header, #proposals-filters, #proposals-list .proposal-card-compact { line-height: normal; }
#section-proposals .list-eyebrow { font-size: 11px; letter-spacing: 1.5px; color: #617384; font-weight: 700; margin-bottom: 8px; }
#section-proposals .list-intro { display: flex; justify-content: space-between; align-items: center; gap: 16px; margin-bottom: 23px; }
#section-proposals h1 { margin: 0 0 8px; font-size: 24px; font-weight: 650; letter-spacing: -.03em; line-height: 1.2; }
#section-proposals .list-intro p { margin: 0; color: #6b7986; font-size: 13px; }
#section-proposals .list-sort { flex-shrink: 0; text-align: right; }
#proposals-filters { margin: -5px -5px 13px; gap: 8px; flex-wrap: wrap; }
#proposals-filters .filter-chip { border-radius: 22px; padding: 8px 14px; font-size: 13px; background: var(--card); }
#proposals-filters .filter-chip[aria-pressed="true"] { background: #e8f2ee; border-color: #a9ccbb; color: var(--accent); font-weight: 650; }
#proposals-filters .filter-chip span { margin-left: 8px; opacity: .7; }
.proposals-search { margin-left: auto; max-width: 22rem; min-width: 0; font-size: 13px; }
#proposals-list { background: var(--card); border: 1px solid var(--line); border-radius: 9px; overflow: hidden; }
#proposals-list .empty-state { padding: 65px 20px; text-align: center; border: 0; border-radius: 0; background: var(--card); }
#proposals-list .empty-title { padding: 0; border: 0; margin: 0 0 10px; font-size: 19px; font-weight: 650; }
#proposals-list .empty-state .muted { font-size: 14px; color: #6b7986; }
#proposals-list .proposal-card-compact { display: block; margin: 0; padding: 22px; background: var(--card); border: 0; border-bottom: 1px solid #e0e6eb; border-radius: 0; cursor: pointer; }
#proposals-list .proposal-card-compact:last-child { border-bottom: 0; }
#proposals-list .proposal-card-compact:hover { background: #f7faf9; }
.proposal-top { display: flex; gap: 9px; align-items: center; margin-bottom: 11px; }
.proposal-row-heading { display: flex; align-items: center; gap: 7px; flex: 1; min-width: 0; }
.proposal-row-heading strong { font-size: 16px; font-weight: 650; }
.status-icon { display: inline-block; flex-shrink: 0; vertical-align: middle; }
.proposal-inline-warning { display: inline-flex; align-items: center; flex-shrink: 0; color: #946000; }
.proposal-inline-warning .status-icon { width: 16px; height: 16px; }
.proposal-row-meta { display: flex; align-items: center; gap: 17px; color: #6b7986; font-size: 12px; }
.flow-name { color: #425566; }
.proposal-by { margin-left: auto; }
.row-chevron { color: #96a3ad; margin-left: 8px; }
.change-counts { display: inline-flex; gap: 5px; flex-wrap: wrap; }
.change-counts > span { display: inline-flex; align-items: center; gap: 3px; border: 1px solid; border-radius: 12px; padding: 1px 6px; font-size: 11px; line-height: 1.5; white-space: nowrap; }
.change-counts .added { background: #edf8ef; border-color: #b9dfc2; color: #2a9d4a; }
.change-counts .removed { background: #fcf0f0; border-color: #e8c4c4; color: #c65353; }
.change-counts .modified { background: #eef4ff; border-color: #c4d5fa; color: #2f6fed; }
.change-counts .status-icon { width: 12px; height: 12px; }
.change-counts .moved { background: #f3f0fa; border-color: #d3cce6; color: #7a6fb0; }
.change-counts .conflict { background: #fff7e8; border-color: #efd7aa; color: #b77913; }
.status-pill.pending, .status-pill.approved { color: var(--accent); background: #e8f3ed; border: 1px solid #bddbcd; }
.status-pill.conflict, .rebase-chip.conflict { color: #946000; background: #fff4d9; border: 1px solid #ecd298; }
.status-pill { border-radius: 20px; text-transform: capitalize; font-size: 11px; font-weight: 500; padding: 3px 9px; white-space: nowrap; }
.rebase-chip { border: 1px solid #bddbcd; border-radius: 20px; padding: 3px 9px; font-size: 11px; color: var(--accent); background: #e8f3ed; white-space: nowrap; }
#proposal-detail-page .proposal-detail { border: 0; border-radius: 0; background: transparent; margin: 0; padding: 0; }
.proposal-card-head { display: flex; align-items: center; gap: 9px; flex-wrap: wrap; }
.proposal-card-head .proposal-heading { flex-basis: 100%; margin: 0 0 3px; font-size: 24px; font-weight: 650; }
.proposal-card-head .proposal-meta-line { font-size: 12px; }
.proposal-actions { margin: 18px 0; }
.action-row { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
.action-row .review-actions { display: flex; gap: 8px; align-items: center; margin-left: auto; flex-shrink: 0; }
.action-row button { height: 37px; box-sizing: border-box; display: inline-flex; align-items: center; justify-content: center; padding: 0 13px; font: inherit; font-size: 13px; line-height: 1; margin: 0; border: 1px solid var(--line); border-radius: 6px; cursor: pointer; }
.action-row .back-proposals { color: var(--accent); background: var(--card); }
.proposal-history-notice { flex: 1 1 180px; max-width: 420px; margin: 0 0 0 auto; color: var(--muted); font-size: 13px; line-height: 1.5; text-align: right; }
.approve-wrap { position: relative; }
.approve-split { display: flex; }
.approve-split button { background: #0a5c45; color: #fff; border-color: #0a5c45; gap: 8px; }
.approve-split button:disabled { opacity: .45; cursor: not-allowed; }
.approve-split button:hover:enabled { background: #084b39; }
.approve-split .approve-btn { border-radius: 6px 0 0 6px; }
.approve-split .approve-options { border-radius: 0 6px 6px 0; border-left: 1px solid #ffffff66; padding: 0 10px; }
.approve-split svg { width: 27px; height: 25px; display: block; }
#approve-menu { position: absolute; right: 0; top: calc(100% + 6px); width: 365px; max-width: calc(100vw - 30px); max-height: min(420px, 60dvh); overflow: auto; background: var(--card); border: 1px solid var(--line); border-radius: 6px; box-shadow: 0 8px 28px #152d3533; padding: 5px; z-index: 35; }
#approve-menu button { height: auto; display: flex; gap: 12px; width: 100%; text-align: left; justify-content: flex-start; border: 0; border-radius: 3px; padding: 10px 8px; background: var(--card); line-height: 1.4; }
#approve-menu button:hover { background: var(--soft); }
#approve-menu button.selected { background: var(--accent-soft); }
#approve-menu svg { width: 32px; height: 32px; flex-shrink: 0; box-sizing: content-box; border: 2px solid transparent; padding: 2px; }
#approve-menu .selected svg { border-color: var(--accent); border-radius: 3px; }
#approve-menu strong { display: block; font-size: 14px; margin-bottom: 4px; }
#approve-menu small { display: block; color: #697580; font-size: 12px; line-height: 1.45; }
.full-deploy-warn { flex-basis: 100%; text-align: right; color: #946000; font-size: 12px; }
.proposal-notes { margin: 0 0 10px; font-size: 12px; }
.proposal-notes > summary { cursor: pointer; color: var(--muted); }
.proposal-notes[open] > summary { margin-bottom: 8px; }
.proposal-detail > .proposal-warnings { padding: 7px 10px; font-size: 12px; }
.proposal-detail > .proposal-warnings p { margin: 0 0 5px; overflow-wrap: anywhere; }
.visual-eyebrow { text-transform: uppercase; font-size: 11px; letter-spacing: 1.5px; color: var(--muted); font-weight: 700; margin-bottom: 8px; }
.visual-detail-counts { display: flex; gap: 7px; }
.visual-detail-counts span { background: var(--card); border: 1px solid var(--line); border-radius: 5px; padding: 5px 9px; font-size: 12px; }
.visual-summary { display: flex; justify-content: space-between; align-items: center; gap: 15px; margin: 22px 0 13px; }
.visual-legend { display: flex; flex-wrap: wrap; gap: 13px; color: var(--muted); font-size: 11px; }
.visual-legend span { display: flex; gap: 5px; align-items: center; text-transform: capitalize; }
.visual-legend i, .visual-kind-badges i { width: 15px; height: 15px; display: inline-grid; place-items: center; border-radius: 50%; color: white; flex-shrink: 0; font-style: normal; }
.context-dot { background: #a8b0b6; }
.visual-legend .status-icon, .visual-kind-badges i .status-icon { width: 12px; height: 12px; }
.visual-legend .editor-merged-dot { color: #00a9c3; }
.visual-diff-placeholder { display: flex; align-items: center; gap: 10px; color: var(--muted); font-size: 12px; }
.visual-workspace { border: 1px solid var(--line); border-radius: 9px; overflow: hidden; background: var(--card); }
.visual-workhead { height: 46px; display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 0 17px; border-bottom: 1px solid #dce3e8; font-size: 13px; }
.visual-workhead strong span { font-weight: 400; margin-left: 10px; }
.visual-workhead > span { color: #6b7986; font-size: 12px; }
.visual-body { display: flex; height: 70vh; }
.visual-canvas-wrap { position: relative; flex: 1; min-width: 0; overflow: hidden; }
.visual-canvas { width: 100%; height: 100%; display: block; cursor: grab; touch-action: none; user-select: none; }
.visual-canvas:active { cursor: grabbing; }
.visual-node text { font-family: Arial, Helvetica, sans-serif; }
.visual-node.changed, .visual-run, .visual-collapse { cursor: pointer; }
.visual-node:focus-visible, .visual-group:focus-visible { outline: none; }
.context-node { opacity: .55; }
.context-node svg { filter: grayscale(1); }
.visual-layout { position: absolute; right: 14px; top: 12px; display: flex; }
.visual-layout button, .visual-tools button, .visual-show-all { background: var(--card); border: 1px solid var(--line); font: inherit; font-size: 12px; padding: 5px 9px; cursor: pointer; border-radius: 5px; }
/* Paint the outer ring over adjacent toolbar buttons. */
.visual-layout button:focus-visible, .visual-tools button:focus-visible { position: relative; z-index: 1; }
.visual-layout button:first-child { border-radius: 5px 0 0 5px; }
.visual-layout button:last-child { border-radius: 0 5px 5px 0; border-left: 0; }
.visual-layout button[aria-pressed="true"] { color: var(--accent); background: var(--accent-soft); }
.visual-canvas-note { position: absolute; left: 18px; top: 16px; color: #7a8790; font-size: 11px; pointer-events: none; line-height: 1.6; }
.visual-pan-hint { position: absolute; bottom: 20px; left: 18px; color: #6b7986; font-size: 11px; pointer-events: none; }
.visual-tools { position: absolute; right: 14px; bottom: 15px; display: flex; gap: 4px; align-items: center; }
.visual-zoom { color: #6b7986; font-size: 11px; margin-right: 5px; }
.visual-changed-list { width: 310px; flex-shrink: 0; border-left: 1px solid var(--line); display: flex; flex-direction: column; overflow: hidden; background: #fafcfd; }
.visual-list-head { position: sticky; top: 0; flex-shrink: 0; padding: 14px 15px; border-bottom: 1px solid #dce3e8; background: #fafcfd; font-size: 13px; z-index: 1; }
.visual-node-list { flex: 1; min-height: 0; overflow-y: auto; background: var(--card); }
.visual-change-row { display: grid; grid-template-columns: max-content 58px minmax(0,1fr) auto; gap: 5px 9px; padding: 12px 14px; width: 100%; text-align: left; border: 0; border-bottom: 1px solid #e8edf0; border-radius: 0; background: var(--card); cursor: pointer; font: inherit; }
.visual-change-row:hover { background: #f7faf9; }
.visual-change-row.selected { background: #eef4ff; box-shadow: inset 3px 0 #2f6fed; }
.visual-change-row.moved.selected { background: #f3f0fa; box-shadow: inset 3px 0 #7a6fb0; }
.visual-kind-badges { grid-row: 1 / 3; display: flex; gap: 3px; }
.visual-node-type { grid-column: 2; grid-row: 1; align-self: center; min-width: 0; overflow-wrap: anywhere; color: #7c8994; font: 10px ui-monospace, monospace; }
.visual-change-row strong { grid-column: 3; grid-row: 1; min-width: 0; overflow-wrap: anywhere; font-size: 12px; font-weight: 600; }
.visual-node-summary { grid-column: 2 / 5; grid-row: 2; font-size: 11px; color: var(--muted); }
.visual-node-arrow { grid-column: 4; grid-row: 1; color: #9aa6b0; }
.visual-changed-list > p { flex-shrink: 0; padding: 8px 14px; margin: 0; color: #7c8994; font-size: 11px; border-top: 1px solid #dce3e8; }
.visual-show-all { margin-left: auto; color: var(--accent); }
.detailregion { border-top: 1px solid #dce3e8; width: 100%; min-width: 0; }
.visual-diff-placeholder { padding: 16px 18px; flex-wrap: wrap; }
.drawer { width: 100%; min-width: 0; background: var(--card); }
.drawerhead { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; padding: 9px 18px 6px; }
.drawerhead > div { min-width: 0; overflow-wrap: anywhere; }
.drawerhead .visual-eyebrow { margin-bottom: 3px; }
.drawer .drawerhead h2 { font-size: 17px; font-weight: 650; margin: 2px 0; padding: 0; border: 0; }
.drawer-subtitle { color: #6b7986; font-size: 12px; }
.drawer-close { flex-shrink: 0; background: transparent; border: 0; padding: 2px 8px; font-size: 20px; cursor: pointer; color: inherit; }
.drawercontent { padding: 0 18px 18px; font-size: 12px; min-width: 0; overflow-wrap: anywhere; }
.drawercontent > .visual-show-all { display: block; margin-top: 12px; }
.drawer-editor-link { margin-top: 10px; }
.drawer-notice { background: #fff7e5; border: 1px solid #f0d9a8; border-radius: 5px; padding: 7px 9px; line-height: 1.35; margin-bottom: 9px; }
.drawercontent .diff-section { margin-top: 0; }
.chooserow { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 14px; margin: 10px 0; }
.chooserow .conflict-option { min-width: 0; margin: 0; }
.chooserow button.resolve-conflict-btn { width: 100%; margin: 0; border: 1px solid #9db7ad; border-radius: 5px; color: var(--accent); background: var(--card); font-size: 12px; font-weight: 400; padding: 10px 2px; }
.drawer .conflict-base { margin-top: 8px; }
.drawer .conflict-values pre { white-space: pre-wrap; overflow-wrap: anywhere; }
.editor-merged-marker, .resolved-marker { display: inline-flex; align-items: center; gap: 3px; }
.editor-merged-marker { color: #00a9c3; }
.resolved-marker { color: var(--accent); }
.conflict-choice { border-left: 3px solid var(--accent); }
.shareddiff[data-chosen="live"] .diffrow > :last-child,
.shareddiff[data-chosen="proposed"] .diffrow > :first-child { opacity: .4; }
.shareddiff .line.chosen-line, .unifiedline.chosen-line { font-weight: 700; }
.unifiedline.rejected { opacity: .4; }
.chooserow button.chosen { color: #fff; background: var(--accent); border-color: var(--accent); }
@media (min-width: 851px) and (max-width: 1100px) {
  .dashboard-header { padding: 0 16px; gap: 10px; }
  .dashboard-header nav button { padding: 8px 6px; font-size: 13px; }
  .dashboard-header .header-icons { gap: 2px; }
}
@media (max-width: 850px) {
  main { padding: 20px 15px 40px; }
  .dashboard-header { padding: 0 15px; gap: 10px; }
  .dashboard-header .desktop-nav { display: none; }
  #menu-toggle { display: block; flex-shrink: 0; }
  .dashboard-header .header-icons { gap: 2px; }
  .proposal-top { flex-wrap: wrap; gap: 7px; }
  .proposal-row-heading { flex-basis: 100%; }
  .proposal-row-heading strong { font-size: 15px; }
  #proposals-list .proposal-card-compact { padding: 17px 14px; }
  .proposal-row-meta { flex-wrap: wrap; gap: 10px 15px; }
  .proposal-by { flex-basis: 100%; margin-left: 0; font-size: 11px; }
  .row-chevron { display: none; }
  #section-proposals h1 { font-size: 22px; }
  #section-proposals .list-intro { align-items: flex-start; gap: 10px; margin-bottom: 20px; }
  #section-proposals .list-sort { max-width: 100px; font-size: 11px; line-height: 1.5; }
  #proposals-filters { gap: 6px; overflow: visible; }
  .proposals-search { margin-left: 0; flex-basis: 100%; max-width: 100%; }
  .proposal-row-heading strong { line-height: 1.45; }
  .proposal-row-meta { line-height: 1.5; }
  #proposals-filters .filter-chip { padding: 7px 10px; font-size: 12px; }
  .visual-summary { flex-direction: column; align-items: flex-start; }
  .visual-body { height: auto; flex-direction: column; }
  .visual-canvas-wrap { height: 70vh; flex: none; }
  .visual-changed-list { border-left: 0; border-top: 1px solid var(--line); width: 100%; max-height: 280px; }
  .visual-node-list { max-height: 215px; }
  .proposal-card-head .proposal-heading { font-size: 21px; }
  .visual-workhead > span { display: none; }
}
@media (max-width: 699px) {
  .diff-mode-toggle button[data-diff-mode="split"], button[data-conflict-diff-mode="split"] { display: none; }
}
@media (max-width: 420px) {
  .dashboard-header { padding: 0 10px; gap: 8px; }
  .dashboard-brand { gap: 6px; }
  .dashboard-brand .logo { width: 26px; height: 26px; }
  .visual-canvas-note { top: 52px; left: 12px; font-size: 10px; }
  .visual-pan-hint { bottom: 49px; font-size: 10px; }
}
`;
}
