import * as vscode from "vscode";
import { type AdtService } from "../core/adtService";
import {
  buildFeapPreviewUrl,
  parseCdsAssociations,
  parseExposedEntitiesFromSrvd,
  parseServiceBindingXml,
  type ServiceBindingInfo,
  type ServiceEntityItem,
  type ServiceNavigationItem,
} from "../core/serviceBindingUtil";
import { cspMeta, escHtml, makeNonce } from "../core/webviewUtil";
import { openDataPreviewPanel } from "./dataPreviewPanel";

export {
  buildFeapPreviewUrl,
  parseCdsAssociations,
  parseExposedEntitiesFromSrvd,
  parseServiceBindingXml,
  type ServiceBindingInfo,
  type ServiceEntityItem,
  type ServiceNavigationItem,
};

function extractEntitySetsFromTestOutput(raw: string): string[] {
  const out: string[] = [];
  const add = (n: string) => {
    const clean = n.trim();
    if (clean && !out.includes(clean)) out.push(clean);
  };
  try {
    const parsed = JSON.parse(raw);
    const list = parsed?.entitySets ?? parsed?.entities ?? parsed?.value ?? [];
    if (Array.isArray(list)) {
      for (const el of list) {
        if (typeof el === "string") add(el);
        else if (el && typeof el === "object") add(String((el as Record<string, unknown>).name ?? (el as Record<string, unknown>).entitySet ?? ""));
      }
    }
  } catch {
    const re = /entitySet["']?\s*[:=]\s*["']([A-Za-z0-9_]+)["']/gi;
    let m: RegExpExecArray | null;
    while ((m = re.exec(raw)) !== null) add(m[1]);
  }
  return out;
}

export async function openServiceBindingEditor(adt: AdtService, bindingName: string): Promise<void> {
  const panel = vscode.window.createWebviewPanel(
    "abapkitAdt.serviceBindingEditor",
    `Service Binding: ${bindingName}`,
    vscode.ViewColumn.Active,
    { enableScripts: true },
  );

  let disposed = false;
  let discoveredEntitySets: string[] = [];
  let lastTestSummary = "";
  panel.onDidDispose(() => { disposed = true; });

  const load = async (statusMsg = "") => {
    try {
      const rawXml = await adt.readSource({ kind: "SRVB", name: bindingName });
      if (disposed) return;
      const info = parseServiceBindingXml(bindingName, rawXml);
      // Always load exposed entities from the referenced Service Definition (even when SRVD shares the same name as SRVB!)
      if (info.srvdName) {
        try {
          const srvdSrc = await adt.readSource({ kind: "SRVD", name: info.srvdName });
          info.entities = parseExposedEntitiesFromSrvd(srvdSrc);
        } catch { /* fallback to entitySets from XML / TestServiceBinding */ }
      }
      if (info.entities.length === 0) {
        for (const es of [...info.entitySets, ...discoveredEntitySets]) {
          if (!info.entities.some((e) => e.alias.toLowerCase() === es.toLowerCase())) {
            info.entities.push({ alias: es, cdsEntity: es, navigations: [] });
          }
        }
      } else {
        // Discover exposed navigation associations from each exposed CDS view (matching Eclipse ADT tree)
        const exposedByCds = new Map<string, string>(
          info.entities.map((e) => [e.cdsEntity.toUpperCase(), e.alias]),
        );
        await Promise.all(
          info.entities.map(async (entity) => {
            try {
              const cdsSrc = await adt.readSource({ kind: "DDLS", name: entity.cdsEntity });
              entity.navigations = parseCdsAssociations(cdsSrc, exposedByCds);
            } catch {
              entity.navigations = [];
            }
          }),
        );
      }
      for (const es of discoveredEntitySets) {
        if (!info.entitySets.includes(es)) info.entitySets.push(es);
      }
      if (disposed) return;
      panel.webview.html = renderHtml(info, statusMsg, lastTestSummary);
    } catch (err) {
      if (disposed) return;
      const nonce = makeNonce();
      panel.webview.html = `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8" />${cspMeta(nonce)}</head><body style="font-family:var(--vscode-font-family);padding:20px;color:var(--vscode-errorForeground);">Failed to load Service Binding ${escHtml(bindingName)}: ${escHtml((err as Error).message)}</body></html>`;
    }
  };

  let busy = false;
  const sub = panel.webview.onDidReceiveMessage(async (msg) => {
    if (!msg || typeof msg !== "object" || busy || disposed) return;
    busy = true;
    try {
      if (msg.type === "publish") {
        const out = await adt.publishServiceBinding(bindingName);
        await load(`✓ Published: ${out.split("\n")[0]}`);
      } else if (msg.type === "unpublish") {
        const out = await adt.unpublishServiceBinding(bindingName);
        await load(`✓ Unpublished: ${out.split("\n")[0]}`);
      } else if (msg.type === "test") {
        const out = await adt.testServiceBinding(bindingName);
        const found = extractEntitySetsFromTestOutput(out);
        if (found.length) discoveredEntitySets = Array.from(new Set([...discoveredEntitySets, ...found]));
        lastTestSummary = out;
        if (!disposed) {
          await load(`✓ OData service tested (${found.length} entity set(s) detected).`);
        }
      } else if (msg.type === "preview") {
        const entityAlias = String(msg.alias || msg.entity || "").trim();
        const nav = String(msg.nav || "").trim();
        const target = String(msg.target || "").trim();
        if (!entityAlias) {
          vscode.window.showInformationMessage("Select an entity set or association first, then click Preview....");
        } else {
          const rawXml = await adt.readSource({ kind: "SRVB", name: bindingName });
          const info = parseServiceBindingXml(bindingName, rawXml);
          const feapUrl = buildFeapPreviewUrl({
            sapUrl: adt.connectedUrl,
            client: adt.connectedClient || "100",
            serviceUrl: info.serviceUrl,
            entitySet: entityAlias,
            bindingName: info.name,
            version: info.version,
            navigation: nav,
            secondaryEntity: target,
          });
          await vscode.env.openExternal(vscode.Uri.parse(feapUrl));
          const label = nav ? `${entityAlias} → ${nav}` : entityAlias;
          await load(`↗ Opened Fiori Elements Preview for ${label} in browser.`);
        }
      } else if (msg.type === "dataPreview") {
        const entity = String(msg.entity || "").trim();
        if (entity) await openDataPreviewPanel(adt, entity, true);
        else vscode.window.showInformationMessage("Select an entity set to inspect raw CDS rows.");
      } else if (msg.type === "refresh") {
        await load("Refreshed.");
      }
    } catch (err) {
      await load(`✗ ${(err as Error).message}`);
    } finally {
      busy = false;
    }
  });
  panel.onDidDispose(() => sub.dispose());

  await load();
}

function renderHtml(info: ServiceBindingInfo, statusMsg: string, lastTestSummary = ""): string {
  const nonce = makeNonce();
  const esRows = info.entities.length
    ? info.entities.map((e, idx) => {
        const allNav = e.navigations.map((n) => n.name).join("@@");
        const allTarget = e.navigations.map((n) => n.target).join("@@");
        const hasNav = e.navigations.length > 0;
        const navChildren = e.navigations.map((n) =>
          `<div class="es-row es-nav" data-parent-idx="${idx}" data-es="${escHtml(e.cdsEntity)}" data-alias="${escHtml(e.alias)}" data-nav="${escHtml(n.name)}" data-target="${escHtml(n.target)}" title="Association ${escHtml(n.name)} → ${escHtml(n.target)}"><span class="nav-icon">⟝</span> ${escHtml(n.name)}</div>`
        ).join("");
        return `<div class="es-group" data-group-idx="${idx}">`
          + `<div class="es-row es-entity" data-idx="${idx}" data-es="${escHtml(e.cdsEntity)}" data-alias="${escHtml(e.alias)}" data-nav="${escHtml(allNav)}" data-target="${escHtml(allTarget)}">`
          + `${hasNav ? `<span class="twisty" data-twisty="${idx}" title="Expand/Collapse">▾</span>` : `<span class="twisty-spacer"></span>`}`
          + `<span class="ent-icon">◉</span> ${escHtml(e.alias)}${e.alias.toUpperCase() !== e.cdsEntity ? ` <span class="cds-hint">(${escHtml(e.cdsEntity)})</span>` : ""}`
          + `</div>`
          + `<div class="es-children" data-children="${idx}">${navChildren}</div>`
          + `</div>`;
      }).join("")
    : `<div class="es-empty">No exposed entities found. Click <strong>Test...</strong> to query live OData metadata.</div>`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
${cspMeta(nonce)}
<style>
  body { font-family: var(--vscode-font-family); color: var(--vscode-foreground); background: var(--vscode-editor-background); padding: 14px 20px; font-size: 12px; }
  h2 { margin: 0 0 2px; font-size: 16px; font-weight: 600; }
  .sub { color: var(--vscode-descriptionForeground); margin-bottom: 12px; }
  .card { border: 1px solid var(--vscode-panel-border, #383838); border-radius: 3px; padding: 12px 14px; margin-bottom: 12px; }
  .card h3 { margin: 0 0 8px; font-size: 13px; border-bottom: 1px solid var(--vscode-panel-border, #2c2c2c); padding-bottom: 4px; }
  .two { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
  .kv { display: grid; grid-template-columns: 130px minmax(0, 1fr) auto; gap: 6px 8px; align-items: center; margin-bottom: 8px; }
  .k { color: var(--vscode-descriptionForeground); white-space: nowrap; }
  .ro { background: var(--vscode-input-background); border: 1px solid var(--vscode-input-border, #444); padding: 4px 8px; border-radius: 2px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  input.filter { width: 100%; box-sizing: border-box; padding: 4px 8px; margin-bottom: 6px; background: var(--vscode-input-background); color: var(--vscode-input-foreground); border: 1px solid var(--vscode-input-border, #444); border-radius: 2px; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border: 1px solid var(--vscode-panel-border, #2f2f2f); padding: 5px 8px; text-align: left; }
  th { background: var(--vscode-sideBarSectionHeader-background, #222); }
  .es-box { border: 1px solid var(--vscode-panel-border, #333); border-radius: 2px; overflow: hidden; }
  .es-hdr { background: var(--vscode-sideBarSectionHeader-background, #222); border-bottom: 1px solid var(--vscode-panel-border, #2f2f2f); padding: 4px 8px; font-weight: 600; font-size: 11px; }
  .es-list { min-height: 110px; max-height: 220px; overflow-y: auto; padding: 4px; }
  .es-row { display: flex; align-items: center; gap: 4px; padding: 3px 6px; cursor: pointer; border-radius: 2px; user-select: none; }
  .es-row.es-nav { padding-left: 28px; }
  .es-row:hover, .es-row.sel { background: var(--vscode-list-activeSelectionBackground); color: var(--vscode-list-activeSelectionForeground); }
  .twisty { display: inline-block; width: 14px; text-align: center; opacity: .8; font-size: 11px; }
  .twisty-spacer { display: inline-block; width: 14px; }
  .ent-icon { color: #4fa3e0; font-size: 12px; }
  .nav-icon { color: #67c2e4; font-size: 12px; }
  .cds-hint { opacity: .6; }
  .es-empty { padding: 10px; color: var(--vscode-descriptionForeground); }
  .btns { display: flex; flex-direction: column; gap: 6px; }
  button { padding: 5px 12px; border-radius: 2px; border: 1px solid var(--vscode-button-border, transparent); cursor: pointer; font-size: 12px; }
  button:disabled { opacity: 0.55; cursor: wait; }
  .primary { background: var(--vscode-button-background); color: var(--vscode-button-foreground); }
  .secondary { background: var(--vscode-button-secondaryBackground); color: var(--vscode-button-secondaryForeground); }
  .status { margin-top: 6px; color: var(--vscode-descriptionForeground); }
  details { margin-top: 12px; }
  pre { background: var(--vscode-textCodeBlock-background, #181a1f); padding: 8px; border-radius: 3px; overflow: auto; max-height: 240px; font-size: 11px; }
</style>
</head>
<body>
  <h2>Service Binding: ${escHtml(info.name)}</h2>
  <div class="sub">${escHtml(info.description || "General Information")}</div>

  <div class="card">
    <h3>General Information</h3>
    <div>Binding Type: &nbsp;&nbsp; <strong>${escHtml(info.bindingType)}</strong></div>
  </div>

  <div class="two">
    <div class="card">
      <h3>Services</h3>
      <div class="kv">
        <div class="k">Local Service Endpoint:</div>
        <div class="ro">${info.published ? "Published" : "Unpublished"}</div>
        <button class="primary" id="togglePub">${info.published ? "Unpublish" : "Publish"}</button>
      </div>
      <input class="filter" id="svcFilter" placeholder="type filter text" />
      <div style="display:grid;grid-template-columns:1fr 90px;gap:8px;">
        <table>
          <thead><tr><th>Service Name</th><th>Version</th><th>API State</th><th>Service Definition</th></tr></thead>
          <tbody><tr><td>${escHtml(info.name)}</td><td>${escHtml(info.version)}</td><td>${escHtml(info.apiState)}</td><td>${escHtml(info.srvdName)}</td></tr></tbody>
        </table>
        <div class="btns">
          <button class="secondary" id="ref">Refresh</button>
        </div>
      </div>
    </div>

    <div class="card">
      <h3>Service Version Details</h3>
      <div class="kv">
        <div class="k">Service URL:</div>
        <div class="ro" title="${escHtml(info.serviceUrl)}"><code>${escHtml(info.serviceUrl)}</code></div>
        <button class="primary" id="test">Test...</button>
      </div>
      <input class="filter" id="esFilter" placeholder="type filter text" />
      <div style="display:grid;grid-template-columns:1fr 90px;gap:8px;">
        <div class="es-box">
          <div class="es-hdr">Entity Set and Association</div>
          <div class="es-list" id="esList">${esRows}</div>
        </div>
        <div class="btns">
          <button class="primary" id="prev" title="Open Fiori Elements App Preview in browser">Preview...</button>
          <button class="secondary" id="dataPrev" title="View raw CDS rows inside VS Code">Data Preview</button>
        </div>
      </div>
    </div>
  </div>

  ${statusMsg ? `<div class="status">${escHtml(statusMsg)}</div>` : ""}
  ${lastTestSummary ? `<div class="card" style="margin-top:12px;"><h3>OData Test Result</h3><pre style="max-height:200px;">${escHtml(lastTestSummary)}</pre></div>` : ""}
  <details><summary style="cursor:pointer;color:var(--vscode-descriptionForeground);">Show raw XML</summary><pre>${escHtml(info.rawXml)}</pre></details>
<script nonce="${nonce}">
  const vscode = acquireVsCodeApi();
  let selectedEs = "";
  let selectedAlias = "";
  let selectedNav = "";
  let selectedTarget = "";
  const send = (btn, payload) => { btn.disabled = true; vscode.postMessage(payload); };
  document.getElementById("togglePub").onclick = (e) => send(e.currentTarget, { type: ${info.published ? '"unpublish"' : '"publish"'} });
  document.getElementById("test").onclick = (e) => send(e.currentTarget, { type: "test" });
  document.getElementById("ref").onclick = (e) => send(e.currentTarget, { type: "refresh" });
  document.getElementById("prev").onclick = () => vscode.postMessage({ type: "preview", entity: selectedEs, alias: selectedAlias, nav: selectedNav, target: selectedTarget });
  document.getElementById("dataPrev").onclick = () => vscode.postMessage({ type: "dataPreview", entity: selectedEs });
  document.querySelectorAll(".twisty").forEach((tw) => {
    tw.onclick = (ev) => {
      ev.stopPropagation();
      const idx = tw.getAttribute("data-twisty");
      const ch = document.querySelector('.es-children[data-children="' + idx + '"]');
      if (!ch) return;
      const hidden = ch.style.display === "none";
      ch.style.display = hidden ? "" : "none";
      tw.textContent = hidden ? "▾" : "▸";
    };
  });
  document.querySelectorAll(".es-row").forEach((el) => {
    el.onclick = () => {
      document.querySelectorAll(".es-row").forEach((x) => x.classList.remove("sel"));
      el.classList.add("sel");
      selectedEs = el.getAttribute("data-es") || "";
      selectedAlias = el.getAttribute("data-alias") || selectedEs;
      selectedNav = el.getAttribute("data-nav") || "";
      selectedTarget = el.getAttribute("data-target") || "";
    };
    el.ondblclick = () => {
      el.click();
      vscode.postMessage({ type: "preview", entity: selectedEs, alias: selectedAlias, nav: selectedNav, target: selectedTarget });
    };
  });
  document.getElementById("svcFilter").addEventListener("input", (e) => {
    const q = e.target.value.toLowerCase();
    document.querySelectorAll("table tbody tr").forEach((el) => {
      el.style.display = el.textContent.toLowerCase().includes(q) ? "" : "none";
    });
  });
  document.getElementById("esFilter").addEventListener("input", (e) => {
    const q = e.target.value.toLowerCase();
    document.querySelectorAll(".es-group").forEach((grp) => {
      grp.style.display = grp.textContent.toLowerCase().includes(q) ? "" : "none";
    });
  });
</script>
</body>
</html>`;
}
