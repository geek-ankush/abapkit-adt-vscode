import * as vscode from "vscode";
import type { AdtService } from "../core/adtService";
import { cspMeta, escHtml, makeNonce } from "../core/webviewUtil";

export async function openNewPackageWizard(
  adt: AdtService,
  defaults: { superPackage?: string },
  onCreated: () => void,
): Promise<void> {
  if (!adt.mcp.isConnected) {
    vscode.window.showWarningMessage("Connect to a SAP system first.");
    return;
  }

  const panel = vscode.window.createWebviewPanel(
    "abapkitAdt.newPackage",
    "New ABAP Package",
    vscode.ViewColumn.Active,
    { enableScripts: true },
  );

  let disposed = false;
  let busy = false;
  panel.onDidDispose(() => { disposed = true; });

  const post = (msg: Record<string, unknown>) => {
    if (!disposed) void panel.webview.postMessage(msg);
  };

  const nonce = makeNonce();
  const superDefault = (defaults.superPackage || "").toUpperCase();
  const trDefault = adt.defaultTransport || "";

  panel.webview.html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
${cspMeta(nonce)}
<style>
  body { font-family: var(--vscode-font-family); color: var(--vscode-foreground); background: var(--vscode-editor-background); padding: 20px 28px; max-width: 680px; font-size: 12px; }
  h2 { margin: 0 0 4px; font-size: 16px; font-weight: 600; }
  .sub { color: var(--vscode-descriptionForeground); margin-bottom: 14px; }
  .grid { display: grid; grid-template-columns: 170px 1fr; gap: 9px 12px; align-items: center; }
  input, select { width: 100%; box-sizing: border-box; padding: 6px 8px; background: var(--vscode-input-background); color: var(--vscode-input-foreground); border: 1px solid var(--vscode-input-border, #444); border-radius: 3px; font-size: 12px; }
  .actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; }
  button { padding: 6px 16px; border-radius: 3px; border: 1px solid transparent; cursor: pointer; font-size: 12px; }
  button:disabled { opacity: 0.55; cursor: not-allowed; }
  .primary { background: var(--vscode-button-background); color: var(--vscode-button-foreground); }
  .secondary { background: var(--vscode-button-secondaryBackground); color: var(--vscode-button-secondaryForeground); }
  .err { color: var(--vscode-errorForeground); margin-top: 10px; min-height: 16px; }
</style>
</head>
<body>
  <h2>New ABAP Package (DEVC/K)</h2>
  <div class="sub">Create a local ($*) or transportable ABAP package.</div>
  <div class="grid">
    <label for="name">Package Name *</label>
    <input id="name" type="text" placeholder="e.g. ZMY_PKG or $MY_LOCAL" maxlength="30" />
    <label for="desc">Description *</label>
    <input id="desc" type="text" placeholder="Short description (max 60 chars)" maxlength="60" />
    <label for="superPkg">Superpackage</label>
    <input id="superPkg" type="text" value="${escHtml(superDefault)}" placeholder="(optional)" maxlength="30" />
    <label for="swc">Software Component</label>
    <input id="swc" type="text" value="LOCAL" placeholder="LOCAL or HOME" maxlength="30" />
    <label for="layer">Transport Layer</label>
    <input id="layer" type="text" placeholder="(optional, e.g. ZSAP)" maxlength="10" />
    <label for="ptype">Package Type</label>
    <select id="ptype">
      <option value="development" selected>Development</option>
      <option value="main">Main</option>
      <option value="structure">Structure</option>
    </select>
    <label for="tr">Transport Request</label>
    <input id="tr" type="text" value="${escHtml(trDefault)}" placeholder="(required for non-$ packages)" maxlength="20" />
  </div>
  <div class="err" id="err"></div>
  <div class="actions">
    <button class="secondary" id="cancel">Cancel</button>
    <button class="primary" id="create">Create Package</button>
  </div>
<script nonce="${nonce}">
  const vscode = acquireVsCodeApi();
  const $ = (id) => document.getElementById(id);
  const syncSwc = () => {
    const n = ($("name").value || "").trim().toUpperCase();
    if (n.startsWith("$")) {
      $("swc").value = "LOCAL";
      $("tr").placeholder = "(not needed for $ local package)";
    } else if ($("swc").value === "LOCAL" && n.length > 0) {
      $("swc").value = "HOME";
      $("tr").placeholder = "(required for non-$ package)";
    }
  };
  $("name").addEventListener("input", syncSwc);
  $("cancel").onclick = () => vscode.postMessage({ type: "cancel" });
  $("create").onclick = () => {
    const name = ($("name").value || "").trim().toUpperCase();
    const desc = ($("desc").value || "").trim();
    const tr = ($("tr").value || "").trim().toUpperCase();
    if (!name || !/^(\\$[A-Z0-9_]+|(\\/[A-Z0-9_]+\\/)?[A-Z][A-Z0-9_]*)$/.test(name)) {
      $("err").textContent = "Enter a valid ABAP package name (e.g. ZMY_PKG or $LOCAL_PKG).";
      return;
    }
    if (name.length > 30) {
      $("err").textContent = "Package name cannot exceed 30 characters.";
      return;
    }
    if (!desc) {
      $("err").textContent = "Description is required.";
      return;
    }
    if (!name.startsWith("$") && !tr) {
      $("err").textContent = "Transport request is required for non-local packages.";
      return;
    }
    $("err").textContent = "";
    $("create").disabled = true;
    $("create").textContent = "Creating...";
    vscode.postMessage({
      type: "create",
      payload: {
        name,
        description: desc,
        superPackage: ($("superPkg").value || "").trim().toUpperCase() || undefined,
        softwareComponent: ($("swc").value || "").trim().toUpperCase() || undefined,
        transportLayer: ($("layer").value || "").trim().toUpperCase() || undefined,
        packageType: $("ptype").value,
        transport: tr || undefined,
      },
    });
  };
  window.addEventListener("message", (e) => {
    const m = e.data;
    if (m.type === "error") {
      $("err").textContent = m.text;
      $("create").disabled = false;
      $("create").textContent = "Create Package";
    }
  });
</script>
</body>
</html>`;

  const sub = panel.webview.onDidReceiveMessage(async (msg) => {
    if (!msg || typeof msg !== "object") return;
    if (msg.type === "cancel") {
      panel.dispose();
      return;
    }
    if (msg.type === "create" && !busy) {
      busy = true;
      try {
        const res = await adt.createPackage(msg.payload);
        vscode.window.showInformationMessage(res);
        onCreated();
        panel.dispose();
      } catch (err) {
        post({ type: "error", text: (err as Error).message });
      } finally {
        busy = false;
      }
    }
  });
  panel.onDidDispose(() => sub.dispose());
}
