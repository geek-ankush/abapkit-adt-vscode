import * as vscode from "vscode";
import {
  deriveProjectId,
  deriveProjectName,
  normalizeSapUrl,
  type AbapProjectConfig,
  type AbapProjectType,
  type ProjectManager,
} from "../core/projectManager";
import { cspMeta, escHtml, makeNonce } from "../core/webviewUtil";

export async function openProjectDialog(
  pm: ProjectManager,
  opts: { mode: "new" | "edit"; projectType?: AbapProjectType; existing?: AbapProjectConfig },
  onChanged: () => void,
): Promise<void> {
  const existing = opts.existing;
  const projectType: AbapProjectType = existing?.projectType ?? opts.projectType ?? "onprem";
  const savedPassword = existing ? await pm.getPassword(existing.id) : "";

  const title = opts.mode === "edit"
    ? `Project Properties: ${existing?.name ?? ""}`
    : (projectType === "cloud" ? "New ABAP Cloud Project" : "New ABAP Project");

  const panel = vscode.window.createWebviewPanel(
    "abapkitAdt.projectDialog",
    title,
    vscode.ViewColumn.Active,
    { enableScripts: true },
  );

  let disposed = false;
  panel.onDidDispose(() => { disposed = true; });
  const post = (m: Record<string, unknown>) => { if (!disposed) void panel.webview.postMessage(m); };

  panel.webview.html = renderProjectHtml({
    title,
    projectType,
    name: existing?.name || "",
    sapUrl: existing?.sapUrl || "",
    sapClient: existing?.sapClient || "100",
    sapSysnr: existing?.sapSysnr || "00",
    sapUser: existing?.sapUser || "",
    hasPassword: Boolean(savedPassword),
    tlsVerify: existing ? existing.tlsVerify : projectType === "cloud",
    atcVariant: existing?.atcVariant || "DEFAULT",
  });

  const sub = panel.webview.onDidReceiveMessage(async (msg) => {
    if (msg.type === "cancel") {
      panel.dispose();
      return;
    }
    if (msg.type === "save") {
      const sapSysnr = String(msg.sapSysnr || "00").trim();
      const sapUrl = normalizeSapUrl(String(msg.sapUrl || ""), sapSysnr);
      const sapClient = String(msg.sapClient || "100").trim();
      const sapUser = String(msg.sapUser || "").trim().toUpperCase();
      const sapPassword = String(msg.sapPassword || "") || savedPassword;
      const tlsVerify = Boolean(msg.tlsVerify);
      const atcVariant = String(msg.atcVariant || "DEFAULT").trim() || "DEFAULT";
      const customName = String(msg.name || "").trim();

      if (!sapUrl || !sapUser || !sapPassword) {
        post({ type: "status", ok: false, text: "SAP URL / Host, User, and Password are required." });
        return;
      }

      const id = existing?.id || deriveProjectId(sapUrl, sapClient, sapUser);
      const name = customName || deriveProjectName(sapUrl, sapClient, sapUser);
      const project: AbapProjectConfig = {
        id,
        name,
        projectType,
        sapUrl,
        sapClient,
        sapSysnr,
        sapUser,
        tlsVerify,
        atcVariant,
        favoritePackages: existing?.favoritePackages ?? [],
        favoriteLocalUsers: existing?.favoriteLocalUsers ?? [],
        favoriteObjects: existing?.favoriteObjects ?? [],
      };

      post({ type: "status", ok: true, text: `Saving and logging on to ${name}...` });
      try {
        await pm.saveProject(project, sapPassword);
        await pm.logon(id, sapPassword);
        onChanged();
        vscode.window.showInformationMessage(`Connected to ${name}.`);
        panel.dispose();
      } catch (err) {
        // Keep the saved project so the user can retry/edit without retyping
        onChanged();
        post({ type: "status", ok: false, text: `Logon failed: ${(err as Error).message}` });
      }
    }
  });
  panel.onDidDispose(() => sub.dispose());
}

const esc = escHtml;

function renderProjectHtml(d: {
  title: string;
  projectType: AbapProjectType;
  name: string;
  sapUrl: string;
  sapClient: string;
  sapSysnr: string;
  sapUser: string;
  hasPassword: boolean;
  tlsVerify: boolean;
  atcVariant: string;
}): string {
  const nonce = makeNonce();
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
${cspMeta(nonce)}
<style>
  body { font-family: var(--vscode-font-family); color: var(--vscode-foreground); background: var(--vscode-editor-background); padding: 20px 28px; max-width: 620px; }
  h2 { margin: 0 0 6px; font-weight: 600; }
  .sub { color: var(--vscode-descriptionForeground); margin-bottom: 18px; font-size: 12px; }
  .grid { display: grid; grid-template-columns: 160px 1fr; gap: 10px 12px; align-items: center; }
  label { font-size: 12px; }
  input[type="text"], input[type="password"] { width: 100%; box-sizing: border-box; padding: 6px 8px; background: var(--vscode-input-background); color: var(--vscode-input-foreground); border: 1px solid var(--vscode-input-border, #444); border-radius: 3px; }
  .row { display: flex; align-items: center; gap: 8px; grid-column: 2; font-size: 12px; }
  .actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 20px; }
  button { padding: 6px 16px; border-radius: 3px; border: 1px solid transparent; cursor: pointer; font-size: 12px; }
  .primary { background: var(--vscode-button-background); color: var(--vscode-button-foreground); }
  .secondary { background: var(--vscode-button-secondaryBackground); color: var(--vscode-button-secondaryForeground); }
  #status { margin-top: 14px; font-size: 12px; white-space: pre-wrap; }
  .err { color: var(--vscode-errorForeground); }
  .ok { color: var(--vscode-charts-green, #4ec9b0); }
</style>
</head>
<body>
  <h2>${esc(d.title)}</h2>
  <div class="sub">Add multiple SAP systems or multiple clients of the same system. Passwords are stored separately in VS Code SecretStorage.</div>
  <div class="grid">
    <label for="sapUrl">Server / ADT URL</label>
    <input id="sapUrl" type="text" value="${esc(d.sapUrl)}" placeholder="${d.projectType === "cloud" ? "https://my-system.abap.hana.ondemand.com" : "s4hana.example.com or https://host:44300"}" />
    <label for="sapClient">Client</label>
    <input id="sapClient" type="text" value="${esc(d.sapClient)}" />
    <label for="sapSysnr">Instance / SysNr</label>
    <input id="sapSysnr" type="text" value="${esc(d.sapSysnr)}" />
    <label for="sapUser">User</label>
    <input id="sapUser" type="text" value="${esc(d.sapUser)}" placeholder="e.g. S4ABAP82" />
    <label for="sapPassword">Password</label>
    <input id="sapPassword" type="password" placeholder="${d.hasPassword ? "(saved — leave blank to keep)" : "Enter password"}" />
    <label for="name">Project Name</label>
    <input id="name" type="text" value="${esc(d.name)}" placeholder="(auto: HOST_CLIENT_user_en)" />
    <label for="atcVariant">ATC Variant</label>
    <input id="atcVariant" type="text" value="${esc(d.atcVariant)}" />
    <div class="row"><input id="tlsVerify" type="checkbox" ${d.tlsVerify ? "checked" : ""} /><label for="tlsVerify">Verify TLS certificates (disable only for self-signed dev servers)</label></div>
  </div>
  <div class="actions">
    <button class="secondary" id="cancel">Cancel</button>
    <button class="primary" id="save">Finish &amp; Log On</button>
  </div>
  <div id="status"></div>
<script nonce="${nonce}">
  const vscode = acquireVsCodeApi();
  const $ = (id) => document.getElementById(id);
  $("cancel").onclick = () => vscode.postMessage({ type: "cancel" });
  $("save").onclick = () => vscode.postMessage({
    type: "save",
    name: $("name").value,
    sapUrl: $("sapUrl").value,
    sapClient: $("sapClient").value,
    sapSysnr: $("sapSysnr").value,
    sapUser: $("sapUser").value,
    sapPassword: $("sapPassword").value,
    atcVariant: $("atcVariant").value,
    tlsVerify: $("tlsVerify").checked,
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
