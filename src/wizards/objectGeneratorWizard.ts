import * as vscode from "vscode";
import { AdtService, buildAdtUri } from "../core/adtService";
import {
  buildRapGenerationPlan,
  validateRapPlanOptions,
  type RapPlanOptions,
} from "../core/rapGeneratorPlan";
import { cspMeta, escHtml, makeNonce } from "../core/webviewUtil";

export {
  buildRapGenerationPlan,
  validateRapPlanOptions,
  type RapPlanOptions,
  type RapPlanStep,
} from "../core/rapGeneratorPlan";

export async function openObjectGeneratorWizard(
  adt: AdtService,
  defaults: { packageName?: string; sourceObject?: string },
  onDone: () => void,
): Promise<void> {
  if (!adt.mcp.isConnected) {
    vscode.window.showWarningMessage("Connect to a SAP system first using the Connect (plug) icon in ABAPKIT ADT.");
    return;
  }

  const panel = vscode.window.createWebviewPanel(
    "abapkitAdt.objectGenerator",
    "Generate ABAP Repository Objects",
    vscode.ViewColumn.Active,
    { enableScripts: true },
  );

  let disposed = false;
  let busy = false;
  panel.onDidDispose(() => { disposed = true; });

  const post = (payload: Record<string, unknown>) => {
    if (!disposed) {
      void panel.webview.postMessage(payload);
    }
  };

  panel.webview.html = renderGeneratorHtml({
    packageName: (defaults.packageName || "$TMP").toUpperCase(),
    sourceTable: (defaults.sourceObject || "MARA").toUpperCase(),
    baseName: (defaults.sourceObject || "ENTITY").toUpperCase().replace(/^Z[IC]_/, "").replace(/^Z/, ""),
    transport: adt.defaultTransport || "",
  });

  const sub = panel.webview.onDidReceiveMessage(async (msg) => {
    if (!msg || typeof msg !== "object") return;
    if (msg.type === "cancel") {
      panel.dispose();
      return;
    }
    if (msg.type === "validate") {
      const issues = validateRapPlanOptions(msg.options as RapPlanOptions);
      post({ type: "validation", issues });
      return;
    }
    if (msg.type === "generate") {
      if (busy) return;
      const opts = msg.options as RapPlanOptions;
      const issues = validateRapPlanOptions(opts);
      const errors = issues.filter((i) => i.severity === "error");
      if (errors.length > 0) {
        post({ type: "validation", issues });
        post({ type: "log", text: `✗ Validation failed (${errors.length} error(s)):\n${errors.map((e) => `  • ${e.message}`).join("\n")}` });
        post({ type: "done", created: 0, failed: errors.length, text: "Fix validation errors above before generating." });
        return;
      }

      const steps = buildRapGenerationPlan(opts);
      if (steps.length === 0) {
        post({ type: "done", created: 0, failed: 0, text: "Select at least one artifact to generate." });
        return;
      }

      busy = true;
      const autoActivate = Boolean(msg.autoActivate);
      let created = 0;
      let failed = 0;
      let activated = 0;
      try {
        for (const s of steps) {
          if (disposed) break;
          post({ type: "log", text: `⏳ Creating ${s.label}: ${s.name} (${s.kind})...` });
          try {
            await adt.createObject(s.input);
            created++;
            post({ type: "log", text: `✓ Created ${s.name} (${s.kind})` });
            if (autoActivate) {
              try {
                await adt.activate(buildAdtUri(s.kind, s.name));
                activated++;
                post({ type: "log", text: `  ⚡ Activated ${s.name}` });
              } catch (actErr) {
                post({ type: "log", text: `  ⚠ Activation deferred for ${s.name}: ${(actErr as Error).message}` });
              }
            }
          } catch (err) {
            failed++;
            post({ type: "log", text: `✗ Failed ${s.name}: ${(err as Error).message}` });
          }
        }
        const summary = `Finished: ${created}/${steps.length} created, ${activated} activated, ${failed} failed.`;
        post({ type: "done", created, failed, text: summary });
        if (failed > 0) {
          vscode.window.showWarningMessage(`ABAP Object Generator: ${summary}`);
        } else {
          vscode.window.showInformationMessage(`ABAP Object Generator: ${summary}`);
        }
        onDone();
      } catch (err) {
        const em = (err as Error).message || String(err);
        post({ type: "done", created, failed: failed + 1, text: `✗ Generator aborted: ${em}` });
        vscode.window.showErrorMessage(`ABAP Object Generator failed: ${em}`);
      } finally {
        busy = false;
      }
    }
  });
  panel.onDidDispose(() => sub.dispose());
}

function renderGeneratorHtml(d: { packageName: string; sourceTable: string; baseName: string; transport: string }): string {
  const nonce = makeNonce();
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
${cspMeta(nonce)}
<style>
  body { font-family: var(--vscode-font-family); color: var(--vscode-foreground); background: var(--vscode-editor-background); padding: 20px 28px; max-width: 820px; font-size: 12px; }
  h2 { margin: 0 0 4px; font-weight: 600; font-size: 16px; }
  .sub { color: var(--vscode-descriptionForeground); margin-bottom: 14px; font-size: 12px; }
  .grid { display: grid; grid-template-columns: 170px 1fr; gap: 9px 12px; align-items: center; }
  label { font-size: 12px; }
  input, select { width: 100%; box-sizing: border-box; padding: 6px 8px; background: var(--vscode-input-background); color: var(--vscode-input-foreground); border: 1px solid var(--vscode-input-border, #444); border-radius: 3px; font-size: 12px; }
  input.invalid { border-color: var(--vscode-inputValidation-errorBorder, #e5534b); }
  .checks { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 14px; margin-top: 14px; padding: 12px; border: 1px solid var(--vscode-panel-border, #333); border-radius: 4px; }
  .checks label { display: flex; align-items: center; gap: 7px; font-size: 12px; }
  .preview { margin-top: 12px; padding: 8px 12px; border: 1px solid var(--vscode-panel-border, #333); border-radius: 4px; font-size: 11px; color: var(--vscode-descriptionForeground); }
  .issues { margin-top: 10px; }
  .issue { padding: 5px 9px; border-radius: 3px; margin-bottom: 4px; font-size: 11px; }
  .issue.error { background: var(--vscode-inputValidation-errorBackground, rgba(229,83,75,.15)); border: 1px solid var(--vscode-inputValidation-errorBorder, #e5534b); }
  .issue.warning { background: var(--vscode-inputValidation-warningBackground, rgba(210,153,34,.15)); border: 1px solid var(--vscode-inputValidation-warningBorder, #d29922); }
  .actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 14px; }
  button { padding: 6px 16px; border-radius: 3px; border: 1px solid transparent; cursor: pointer; font-size: 12px; }
  button:disabled { opacity: 0.5; cursor: not-allowed; }
  .primary { background: var(--vscode-button-background); color: var(--vscode-button-foreground); }
  .secondary { background: var(--vscode-button-secondaryBackground); color: var(--vscode-button-secondaryForeground); }
  pre#log { margin-top: 14px; padding: 10px; background: var(--vscode-textCodeBlock-background, #181a1f); border: 1px solid var(--vscode-panel-border, #333); border-radius: 3px; font-size: 12px; max-height: 240px; overflow-y: auto; white-space: pre-wrap; }
</style>
</head>
<body>
  <h2>Generate ABAP Repository Objects...</h2>
  <div class="sub">Mirrors Eclipse ADT's Object Generator (com.sap.adt.objectgenerator.ui). Validates naming, 30-char limits, transport, and artifact dependencies before generating.</div>
  <div class="grid">
    <label for="packageName">Package *</label>
    <input id="packageName" type="text" value="${escHtml(d.packageName)}" placeholder="e.g. $TMP or ZPKG" />
    <label for="sourceTable">Source Table / Entity *</label>
    <input id="sourceTable" type="text" value="${escHtml(d.sourceTable)}" placeholder="e.g. MARA" />
    <label for="baseName">Artifact Base Name *</label>
    <input id="baseName" type="text" value="${escHtml(d.baseName)}" placeholder="e.g. SALESORDER" />
    <label for="bindingCategory">Service Binding Type</label>
    <select id="bindingCategory">
      <option value="1" selected>OData V4 - Web API (ZAPI_*_O4)</option>
      <option value="0">OData V4 - UI (ZUI_*_O4)</option>
    </select>
    <label for="transport">Transport Request</label>
    <input id="transport" type="text" value="${escHtml(d.transport)}" placeholder="(required for non-$ packages)" />
  </div>
  <div class="checks">
    <label><input type="checkbox" id="c_root" checked /> Root Interface View (ZI_*)</label>
    <label><input type="checkbox" id="c_proj" checked /> Projection View (ZC_*)</label>
    <label><input type="checkbox" id="c_ddlx" checked /> Metadata Extension (DDLX)</label>
    <label><input type="checkbox" id="c_dcl" checked /> Access Control (DCLS)</label>
    <label><input type="checkbox" id="c_rbdef" checked /> Root Behavior Definition</label>
    <label><input type="checkbox" id="c_pbdef" checked /> Projection Behavior Definition</label>
    <label><input type="checkbox" id="c_bpool" checked /> Behavior Pool Class (ZBP_*)</label>
    <label><input type="checkbox" id="c_srvd" checked /> Service Definition (SRVD)</label>
    <label><input type="checkbox" id="c_srvb" checked /> Service Binding (SRVB)</label>
    <label><input type="checkbox" id="c_act" checked /> Auto-activate after create</label>
  </div>
  <div class="preview" id="preview"></div>
  <div class="issues" id="issues"></div>
  <div class="actions">
    <button class="secondary" id="val">Validate</button>
    <button class="secondary" id="cancel">Close</button>
    <button class="primary" id="gen">Generate Stack</button>
  </div>
  <pre id="log">Ready. Validate inputs and click Generate Stack to create selected RAP artifacts.</pre>
<script nonce="${nonce}">
  const vscode = acquireVsCodeApi();
  const $ = (id) => document.getElementById(id);
  const readOptions = () => ({
    packageName: $("packageName").value,
    sourceTable: $("sourceTable").value,
    baseName: $("baseName").value,
    bindingCategory: $("bindingCategory").value,
    transport: $("transport").value,
    includeRootCds: $("c_root").checked,
    includeProjectionCds: $("c_proj").checked,
    includeDdlx: $("c_ddlx").checked,
    includeDcl: $("c_dcl").checked,
    includeRootBdef: $("c_rbdef").checked,
    includeProjectionBdef: $("c_pbdef").checked,
    includeBehaviorPool: $("c_bpool").checked,
    includeSrvd: $("c_srvd").checked,
    includeSrvb: $("c_srvb").checked,
  });

  const renderPreview = () => {
    const o = readOptions();
    const clean = (o.baseName || "").trim().toUpperCase().replace(/^Z[IC]_/, "").replace(/^Z/, "") || "ENTITY";
    const pfx = o.bindingCategory === "0" ? "ZUI" : "ZAPI";
    const names = [];
    if (o.includeRootCds) names.push("ZI_" + clean);
    if (o.includeProjectionCds) names.push("ZC_" + clean);
    if (o.includeDdlx) names.push("DDLX:" + "ZC_" + clean);
    if (o.includeDcl) names.push("DCL:" + "ZI_" + clean);
    if (o.includeRootBdef) names.push("BDEF:" + "ZI_" + clean);
    if (o.includeProjectionBdef) names.push("BDEF:" + "ZC_" + clean);
    if (o.includeBehaviorPool) names.push("ZBP_" + clean);
    if (o.includeSrvd) names.push(pfx + "_" + clean + "_SRV");
    if (o.includeSrvb) names.push(pfx + "_" + clean + "_O4");
    $("preview").textContent = names.length
      ? "Planned (" + names.length + "): " + names.join(" → ")
      : "No artifacts selected.";
  };

  const renderIssues = (issues) => {
    ["packageName", "sourceTable", "baseName", "transport"].forEach((id) => $(id).classList.remove("invalid"));
    const box = $("issues");
    box.innerHTML = "";
    let hasError = false;
    (issues || []).forEach((i) => {
      if (i.severity === "error") {
        hasError = true;
        const f = $(i.field);
        if (f) f.classList.add("invalid");
      }
      const div = document.createElement("div");
      div.className = "issue " + i.severity;
      div.textContent = (i.severity === "error" ? "✗ " : "⚠ ") + i.message;
      box.appendChild(div);
    });
    $("gen").disabled = hasError;
  };

  const triggerValidate = () => {
    renderPreview();
    vscode.postMessage({ type: "validate", options: readOptions() });
  };

  ["packageName", "sourceTable", "baseName", "transport", "bindingCategory",
   "c_root", "c_proj", "c_ddlx", "c_dcl", "c_rbdef", "c_pbdef", "c_bpool", "c_srvd", "c_srvb"
  ].forEach((id) => {
    $(id).addEventListener("input", triggerValidate);
    $(id).addEventListener("change", triggerValidate);
  });

  $("val").onclick = triggerValidate;
  $("cancel").onclick = () => vscode.postMessage({ type: "cancel" });
  $("gen").onclick = () => {
    $("gen").disabled = true;
    $("gen").textContent = "Generating...";
    $("log").textContent = "Starting generation...\n";
    vscode.postMessage({
      type: "generate",
      autoActivate: $("c_act").checked,
      options: readOptions(),
    });
  };

  window.addEventListener("error", (ev) => {
    $("log").textContent += "✗ UI Error: " + (ev.message || ev.error) + "\n";
  });

  window.addEventListener("message", (e) => {
    const m = e.data;
    if (m.type === "validation") {
      renderIssues(m.issues);
    } else if (m.type === "log") {
      $("log").textContent += m.text + "\n";
      $("log").scrollTop = $("log").scrollHeight;
    } else if (m.type === "done") {
      $("log").textContent += m.text + "\n";
      $("log").scrollTop = $("log").scrollHeight;
      $("gen").textContent = "Generate Stack";
      triggerValidate();
    }
  });

  triggerValidate();
</script>
</body>
</html>`;
}
