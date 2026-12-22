import * as vscode from "vscode";
import { ADT_KIND_META, type AdtObjectKind } from "../core/adtTaxonomy";
import { AdtService } from "../core/adtService";
import { makeObjectEditorUri } from "../core/adtFileSystemProvider";
import { ADT_TEMPLATES } from "./adtTemplates";
import { cspMeta, escHtml, makeNonce } from "../core/webviewUtil";
import { openServiceBindingEditor } from "../views/serviceBindingEditor";

export interface WizardDefaults {
  kind: AdtObjectKind;
  packageName?: string;
  referencedObject?: string;
}

export async function openNewObjectWizard(
  projectId: string,
  adt: AdtService,
  defaults: WizardDefaults,
  onCreated: () => void,
): Promise<void> {
  if (!adt.mcp.isConnected) {
    vscode.window.showWarningMessage("Connect to a SAP system first using the Connect (plug) icon in ABAPKIT ADT.");
    return;
  }

  const meta = ADT_KIND_META[defaults.kind];
  const templates = ADT_TEMPLATES[defaults.kind] ?? [];
  const panel = vscode.window.createWebviewPanel(
    "abapkitAdt.newObjectWizard",
    `New ${meta.label}`,
    vscode.ViewColumn.Active,
    { enableScripts: true },
  );

  let disposed = false;
  panel.onDidDispose(() => { disposed = true; });
  const post = (m: Record<string, unknown>) => { if (!disposed) void panel.webview.postMessage(m); };

  const refLabel =
    defaults.kind === "BDEF" ? "Root CDS Entity"
      : defaults.kind === "DDLX" ? "Annotated CDS View"
        : defaults.kind === "DCLS" ? "Protected CDS Entity"
          : defaults.kind === "SRVD" ? "Exposed CDS Entity"
            : defaults.kind === "SRVB" ? "Service Definition"
              : defaults.kind === "DDLS" ? "Base Table / View"
                : defaults.kind === "CLAS" ? "Referenced Entity (optional)"
                  : "";

  const initialName = "";
  const initialRef = (defaults.referencedObject || "").toUpperCase();
  const initialTemplates = templates.map((t) => ({
    id: t.id,
    label: t.label,
    description: t.description,
    // send template preview generator via placeholder replacement on the webview
    sample: t.render({ name: "__NAME__", description: "__DESC__", ref: "__REF__" }),
  }));

  panel.webview.html = renderWizardHtml({
    title: `New ${meta.label}`,
    kind: defaults.kind,
    packageName: (defaults.packageName || "$TMP").toUpperCase(),
    transport: adt.defaultTransport || "",
    refLabel,
    referencedObject: initialRef,
    initialName,
    templates: initialTemplates,
  });

  const sub = panel.webview.onDidReceiveMessage(async (msg) => {
    if (msg.type === "cancel") {
      panel.dispose();
      return;
    }
    if (msg.type === "create") {
      const name = String(msg.name || "").trim().toUpperCase();
      const description = String(msg.description || "").trim();
      const packageName = String(msg.packageName || "$TMP").trim().toUpperCase();
      const transport = String(msg.transport || "").trim().toUpperCase();
      const referencedObject = String(msg.referencedObject || "").trim().toUpperCase();
      const serviceBindingCategory = msg.serviceBindingCategory === "0" ? "0" : "1";
      const source = typeof msg.source === "string" && msg.source.trim() ? msg.source : undefined;

      if (!name) {
        post({ type: "status", ok: false, text: "Object Name is required." });
        return;
      }
      if (!description) {
        post({ type: "status", ok: false, text: "Description is required." });
        return;
      }
      if (!packageName.startsWith("$") && !transport) {
        post({ type: "status", ok: false, text: "Transport Request is required for non-local packages." });
        return;
      }
      if (defaults.kind === "SRVB" && !referencedObject) {
        post({ type: "status", ok: false, text: "Service Definition name is required." });
        return;
      }

      post({ type: "status", ok: true, text: `Creating ${meta.label} ${name}...` });
      try {
        await adt.createObject({
          kind: defaults.kind,
          name,
          description,
          packageName,
          transport,
          referencedObject,
          serviceBindingCategory,
          source,
        });
        onCreated();
        vscode.window.showInformationMessage(`Created ${meta.label} ${name} in ${packageName}.`);
        panel.dispose();
        if (defaults.kind === "SRVB") {
          await openServiceBindingEditor(adt, name);
        } else {
          const docUri = makeObjectEditorUri(projectId, defaults.kind, name, packageName);
          await vscode.commands.executeCommand("vscode.open", docUri);
        }
      } catch (err) {
        post({ type: "status", ok: false, text: `Creation failed: ${(err as Error).message}` });
      }
    }
  });
  panel.onDidDispose(() => sub.dispose());
}

const esc = escHtml;

function renderWizardHtml(d: {
  title: string;
  kind: AdtObjectKind;
  packageName: string;
  transport: string;
  refLabel: string;
  referencedObject: string;
  initialName: string;
  templates: Array<{ id: string; label: string; description: string; sample: string }>;
}): string {
  const nonce = makeNonce();
  const showRef = Boolean(d.refLabel);
  const isSrvb = d.kind === "SRVB";
  const hasTemplates = d.templates.length > 0;
  const templatesJson = JSON.stringify(d.templates).replace(/</g, "\\u003c");

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
${cspMeta(nonce)}
<style>
  body { font-family: var(--vscode-font-family); color: var(--vscode-foreground); background: var(--vscode-editor-background); padding: 20px 28px; max-width: 780px; }
  h2 { margin: 0 0 4px; font-weight: 600; }
  .sub { color: var(--vscode-descriptionForeground); margin-bottom: 16px; font-size: 12px; }
  .grid { display: grid; grid-template-columns: 170px 1fr; gap: 9px 12px; align-items: center; }
  label { font-size: 12px; }
  input, select, textarea { width: 100%; box-sizing: border-box; padding: 6px 8px; background: var(--vscode-input-background); color: var(--vscode-input-foreground); border: 1px solid var(--vscode-input-border, #444); border-radius: 3px; font-size: 12px; }
  .section { margin-top: 18px; border-top: 1px solid var(--vscode-panel-border, #333); padding-top: 14px; }
  .tpl-layout { display: grid; grid-template-columns: 270px 1fr; gap: 12px; margin-top: 8px; }
  .tpl-list { max-height: 250px; overflow-y: auto; border: 1px solid var(--vscode-panel-border, #333); border-radius: 3px; }
  .tpl-item { padding: 7px 10px; cursor: pointer; border-bottom: 1px solid var(--vscode-panel-border, #2a2a2a); }
  .tpl-item:hover { background: var(--vscode-list-hoverBackground); }
  .tpl-item.active { background: var(--vscode-list-activeSelectionBackground); color: var(--vscode-list-activeSelectionForeground); }
  .tpl-title { font-size: 12px; font-weight: 600; }
  .tpl-desc { font-size: 11px; opacity: 0.78; margin-top: 2px; }
  textarea#preview { height: 250px; font-family: var(--vscode-editor-font-family, monospace); font-size: 12px; resize: vertical; white-space: pre; }
  .actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 18px; }
  button { padding: 6px 16px; border-radius: 3px; border: 1px solid transparent; cursor: pointer; font-size: 12px; }
  .primary { background: var(--vscode-button-background); color: var(--vscode-button-foreground); }
  .secondary { background: var(--vscode-button-secondaryBackground); color: var(--vscode-button-secondaryForeground); }
  #status { margin-top: 12px; font-size: 12px; white-space: pre-wrap; }
  .err { color: var(--vscode-errorForeground); }
  .ok { color: var(--vscode-charts-green, #4ec9b0); }
</style>
</head>
<body>
  <h2>${esc(d.title)}</h2>
  <div class="sub">Eclipse ADT 3.62.1 creation wizard — choose a template below and customize the preview before clicking Finish.</div>
  <div class="grid">
    <label for="packageName">Package</label>
    <input id="packageName" type="text" value="${esc(d.packageName)}" />
    <label for="name">Name</label>
    <input id="name" type="text" value="${esc(d.initialName)}" placeholder="Z..." autofocus />
    <label for="description">Description</label>
    <input id="description" type="text" placeholder="Short description" />
    ${showRef ? `<label for="referencedObject">${esc(d.refLabel)}</label><input id="referencedObject" type="text" value="${esc(d.referencedObject)}" />` : ""}
    ${isSrvb ? `<label for="category">Binding Type</label><select id="category"><option value="1" selected>OData V4 - Web API (category 1)</option><option value="0">OData V4 - UI (category 0)</option></select>` : ""}
    <label for="transport">Transport Request</label>
    <input id="transport" type="text" value="${esc(d.transport)}" placeholder="(leave blank for $TMP)" />
  </div>
  ${hasTemplates ? `
  <div class="section">
    <div style="font-size:12px;font-weight:600;">Templates (${d.templates.length})</div>
    <div class="tpl-layout">
      <div class="tpl-list" id="tplList"></div>
      <textarea id="preview" spellcheck="false"></textarea>
    </div>
  </div>` : ""}
  <div class="actions">
    <button class="secondary" id="cancel">Cancel</button>
    <button class="primary" id="finish">Finish</button>
  </div>
  <div id="status"></div>
<script nonce="${nonce}">
  const vscode = acquireVsCodeApi();
  const $ = (id) => document.getElementById(id);
  const templates = ${templatesJson};
  let selectedIdx = 0;
  let userEdited = false;

  function renderPreview() {
    if (!templates.length || userEdited) return;
    const t = templates[selectedIdx];
    const name = ($("name").value || "Z_OBJECT").trim().toUpperCase();
    const desc = ($("description").value || name).trim();
    const ref = ($("referencedObject") ? $("referencedObject").value : "").trim().toUpperCase();
    $("preview").value = t.sample
      .replaceAll("__NAME__", name)
      .replaceAll("__DESC__", desc)
      .replaceAll("__REF__", ref);
  }

  function renderList() {
    const list = $("tplList");
    if (!list) return;
    list.innerHTML = "";
    templates.forEach((t, idx) => {
      const div = document.createElement("div");
      div.className = "tpl-item" + (idx === selectedIdx ? " active" : "");
      div.innerHTML = '<div class="tpl-title"></div><div class="tpl-desc"></div>';
      div.children[0].textContent = t.label;
      div.children[1].textContent = t.description;
      div.onclick = () => {
        selectedIdx = idx;
        userEdited = false;
        renderList();
        renderPreview();
      };
      list.appendChild(div);
    });
  }

  if (templates.length) {
    renderList();
    renderPreview();
    $("preview").addEventListener("input", () => { userEdited = true; });
    $("name").addEventListener("input", renderPreview);
    $("description").addEventListener("input", renderPreview);
    if ($("referencedObject")) $("referencedObject").addEventListener("input", renderPreview);
  }

  $("cancel").onclick = () => vscode.postMessage({ type: "cancel" });
  $("finish").onclick = () => vscode.postMessage({
    type: "create",
    packageName: $("packageName").value,
    name: $("name").value,
    description: $("description").value,
    referencedObject: $("referencedObject") ? $("referencedObject").value : "",
    serviceBindingCategory: $("category") ? $("category").value : "1",
    transport: $("transport").value,
    source: $("preview") ? $("preview").value : "",
  });
  window.addEventListener("message", (e) => {
    const m = e.data;
    if (m.type === "status") {
      const s = $("status");
      s.textContent = m.text;
      s.className = m.ok ? "ok" : "err";
    }
  });
</script>
</body>
</html>`;
}
