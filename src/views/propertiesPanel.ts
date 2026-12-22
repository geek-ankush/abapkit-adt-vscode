import * as vscode from "vscode";
import type { AdtService } from "../core/adtService";
import { cspMeta, escHtml, makeNonce } from "../core/webviewUtil";

const LABELS: Array<[string, string]> = [
  ["name", "Name"],
  ["type", "Object Type"],
  ["description", "Description"],
  ["packageName", "Package"],
  ["superPackage", "Superpackage"],
  ["softwareComponent", "Software Component"],
  ["transportLayer", "Transport Layer"],
  ["packageType", "Package Type"],
  ["recordChanges", "Record Changes"],
  ["responsible", "Responsible / Owner"],
  ["masterLanguage", "Original Language"],
  ["language", "Language"],
  ["abapLanguageVersion", "ABAP Language Version"],
  ["version", "Version / State"],
  ["createdBy", "Created By"],
  ["createdAt", "Created At"],
  ["changedBy", "Changed By"],
  ["changedAt", "Changed At"],
  ["uri", "ADT URI"],
];

export async function openPropertiesPanel(
  adt: AdtService,
  title: string,
  uriOrPackage: { uri?: string; packageName?: string; kind?: string; name?: string },
): Promise<void> {
  const panel = vscode.window.createWebviewPanel(
    "abapkitAdt.properties",
    title,
    vscode.ViewColumn.Active,
    { enableScripts: false },
  );
  let disposed = false;
  panel.onDidDispose(() => { disposed = true; });

  const renderError = (msg: string) => {
    if (disposed) return;
    const nonce = makeNonce();
    panel.webview.html = `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8" />${cspMeta(nonce)}</head><body style="font-family:var(--vscode-font-family);padding:20px;color:var(--vscode-errorForeground);">${escHtml(msg)}</body></html>`;
  };

  try {
    const props = uriOrPackage.packageName && !uriOrPackage.uri
      ? await adt.getPackageInfo(uriOrPackage.packageName)
      : await adt.getObjectProperties(uriOrPackage.uri || "");
    if (disposed) return;
    const nonce = makeNonce();
    const rows = LABELS
      .filter(([k]) => Boolean(props[k]))
      .map(([k, label]) => `<tr><th>${escHtml(label)}</th><td>${escHtml(props[k])}</td></tr>`)
      .join("");
    const rawXml = props.rawXml || "";
    panel.webview.html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
${cspMeta(nonce)}
<style>
  body { font-family: var(--vscode-font-family); color: var(--vscode-foreground); background: var(--vscode-editor-background); padding: 16px 22px; font-size: 12px; }
  h2 { margin: 0 0 12px; font-size: 16px; font-weight: 600; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th, td { border: 1px solid var(--vscode-panel-border, #333); padding: 6px 10px; text-align: left; vertical-align: top; }
  th { width: 190px; background: var(--vscode-sideBarSectionHeader-background, #222); color: var(--vscode-descriptionForeground); font-weight: 600; }
  td { word-break: break-word; }
  details { margin-top: 10px; }
  summary { cursor: pointer; color: var(--vscode-descriptionForeground); }
  pre { background: var(--vscode-textCodeBlock-background, #181a1f); border: 1px solid var(--vscode-panel-border, #333); padding: 10px; border-radius: 3px; overflow: auto; max-height: 360px; font-size: 11px; }
</style>
</head>
<body>
  <h2>${escHtml(title)}</h2>
  ${rows ? `<table><tbody>${rows}</tbody></table>` : `<p>No structured attributes returned by ADT.</p>`}
  ${rawXml ? `<details><summary>Show raw ADT XML</summary><pre>${escHtml(rawXml)}</pre></details>` : ""}
</body>
</html>`;
  } catch (err) {
    renderError(`Failed to load properties: ${(err as Error).message}`);
  }
}
