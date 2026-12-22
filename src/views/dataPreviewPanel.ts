import * as vscode from "vscode";
import { decodeXmlEntities, type AdtService } from "../core/adtService";
import { cspMeta, escHtml, makeNonce } from "../core/webviewUtil";

function parseTableData(raw: string): { columns: string[]; rows: string[][] } {
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") {
      const list = Array.isArray(parsed) ? parsed : (parsed.rows ?? parsed.data ?? []);
      if (Array.isArray(list) && list.length > 0 && list[0] && typeof list[0] === "object") {
        const columns = Object.keys(list[0] as Record<string, unknown>);
        const rows = list.map((r) =>
          columns.map((c) => (r && typeof r === "object" ? String((r as Record<string, unknown>)[c] ?? "") : "")),
        );
        return { columns, rows };
      }
    }
  } catch { /* fall through */ }

  if (raw.includes("<dataPreview:") || raw.includes("dataSet")) {
    const colBlocks = raw.match(/<[^>]*columns\b[\s\S]*?<\/[^>]*columns>/gi) ?? [];
    const columns: string[] = [];
    const colValues: string[][] = [];
    for (const block of colBlocks) {
      const nm = /\bname=(?:"([^"]*)"|'([^']*)')/i.exec(block);
      const colName = decodeXmlEntities(nm ? (nm[1] ?? nm[2] ?? "") : "");
      if (!colName) continue;
      columns.push(colName);
      const vals: string[] = [];
      const vr = /<[^>]*\bdata\b[^>]*(?:\/>|>([\s\S]*?)<\/[^>]*\bdata>)/gi;
      let vm: RegExpExecArray | null;
      while ((vm = vr.exec(block)) !== null) {
        vals.push(decodeXmlEntities(vm[1] ?? ""));
      }
      colValues.push(vals);
    }
    const rowCount = colValues.reduce((mx, cv) => Math.max(mx, cv.length), 0);
    const rows: string[][] = [];
    for (let r = 0; r < rowCount; r++) {
      rows.push(colValues.map((cv) => cv[r] ?? ""));
    }
    if (columns.length) return { columns, rows };
  }

  const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !/^[-=+]+$/.test(l));
  if (lines.length === 0) return { columns: ["Result"], rows: [["(no rows)"]] };
  const split = (l: string) => {
    const trimmed = l.replace(/^\||\|$/g, "");
    return (trimmed.includes("|") ? trimmed.split("|") : trimmed.split("\t")).map((c) => c.trim());
  };
  const columns = split(lines[0]);
  const rows = lines.slice(1).map(split);
  return { columns, rows };
}

export async function openDataPreviewPanel(adt: AdtService, objectName: string, isCds: boolean): Promise<void> {
  const panel = vscode.window.createWebviewPanel(
    "abapkitAdt.dataPreview",
    `Data Preview: ${objectName}`,
    vscode.ViewColumn.Active,
    { enableScripts: true },
  );

  let disposed = false;
  let seq = 0;
  panel.onDidDispose(() => { disposed = true; });

  const load = async (where = "", maxRows = 100) => {
    const mySeq = ++seq;
    const safeRows = Math.max(1, Math.min(5000, Math.floor(maxRows) || 100));
    if (!disposed) {
      panel.webview.html = renderHtml(objectName, where, safeRows, { columns: [], rows: [] }, "Loading...");
    }
    try {
      const raw = isCds && !where
        ? await adt.previewCdsData(objectName, safeRows)
        : await adt.queryTable(objectName, where, safeRows);
      if (disposed || mySeq !== seq) return;
      panel.webview.html = renderHtml(objectName, where, safeRows, parseTableData(raw));
    } catch (err) {
      if (disposed || mySeq !== seq) return;
      panel.webview.html = renderHtml(objectName, where, safeRows, { columns: [], rows: [] }, (err as Error).message);
    }
  };

  const sub = panel.webview.onDidReceiveMessage(async (msg) => {
    if (!msg || typeof msg !== "object") return;
    if (msg.type === "refresh") {
      await load(String(msg.where || "").trim(), Number(msg.maxRows) || 100);
    }
  });
  panel.onDidDispose(() => sub.dispose());

  await load("", 100);
}

function renderHtml(name: string, where: string, maxRows: number, data: { columns: string[]; rows: string[][] }, status?: string): string {
  const nonce = makeNonce();
  const thead = data.columns.map((c) => `<th>${escHtml(c)}</th>`).join("");
  const tbody = data.rows.map((r) => `<tr>${r.map((v) => `<td>${escHtml(v)}</td>`).join("")}</tr>`).join("");
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
${cspMeta(nonce)}
<style>
  body { font-family: var(--vscode-font-family); color: var(--vscode-foreground); background: var(--vscode-editor-background); padding: 14px 18px; }
  .bar { display: flex; gap: 8px; align-items: center; margin-bottom: 12px; }
  input.where { flex: 1; padding: 5px 8px; background: var(--vscode-input-background); color: var(--vscode-input-foreground); border: 1px solid var(--vscode-input-border, #444); border-radius: 3px; font-size: 12px; }
  input.rows { width: 70px; padding: 5px 6px; background: var(--vscode-input-background); color: var(--vscode-input-foreground); border: 1px solid var(--vscode-input-border, #444); border-radius: 3px; font-size: 12px; }
  button { padding: 5px 12px; background: var(--vscode-button-background); color: var(--vscode-button-foreground); border: none; border-radius: 3px; cursor: pointer; font-size: 12px; }
  .meta { font-size: 11px; color: var(--vscode-descriptionForeground); margin-bottom: 8px; }
  .wrap { overflow: auto; max-height: 82vh; border: 1px solid var(--vscode-panel-border, #333); }
  table { border-collapse: collapse; width: 100%; font-size: 12px; }
  th, td { padding: 4px 8px; border: 1px solid var(--vscode-panel-border, #2a2a2a); text-align: left; white-space: nowrap; }
  th { background: var(--vscode-sideBarSectionHeader-background, #222); position: sticky; top: 0; }
</style>
</head>
<body>
  <div class="bar">
    <strong>${escHtml(name)}</strong>
    <input class="where" id="where" type="text" value="${escHtml(where)}" placeholder="Optional SQL WHERE clause (e.g. MATNR LIKE 'A%')" />
    <input class="rows" id="maxRows" type="number" min="1" max="5000" value="${maxRows}" title="Max rows" />
    <button id="go">Run</button>
  </div>
  <div class="meta">${status ? escHtml(status) : `${data.rows.length} row(s), ${data.columns.length} column(s)`}</div>
  <div class="wrap"><table><thead><tr>${thead}</tr></thead><tbody>${tbody}</tbody></table></div>
<script nonce="${nonce}">
  const vscode = acquireVsCodeApi();
  const run = () => vscode.postMessage({
    type: "refresh",
    where: document.getElementById("where").value,
    maxRows: Number(document.getElementById("maxRows").value) || 100,
  });
  document.getElementById("go").onclick = run;
  document.getElementById("where").addEventListener("keydown", (e) => { if (e.key === "Enter") run(); });
</script>
</body>
</html>`;
}
