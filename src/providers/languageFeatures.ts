import * as vscode from "vscode";
import { ADT_SCHEME, makeObjectEditorUri, parseObjectEditorUri } from "../core/adtFileSystemProvider";
import { normalizeAdtKind } from "../core/adtTaxonomy";
import type { ProjectManager } from "../core/projectManager";

const COMMON_COMPLETIONS = [
  "SELECT", "FROM", "WHERE", "INTO TABLE", "CORRESPONDING FIELDS OF TABLE",
  "DATA(", "VALUE #(", "NEW #(", "CONV #(", "CAST #(", "COND #(", "SWITCH #(",
  "LOOP AT", "ENDLOOP.", "IF", "ELSEIF", "ELSE.", "ENDIF.", "CASE", "WHEN", "ENDCASE.",
  "TRY.", "CATCH", "ENDTRY.", "METHOD", "ENDMETHOD.", "CLASS", "ENDCLASS.",
  "INTERFACE", "ENDINTERFACE.", "DEFINE ROOT VIEW ENTITY", "AS SELECT FROM",
  "DEFINE VIEW ENTITY", "DEFINE SERVICE", "EXPOSE", "MANAGED IMPLEMENTATION IN CLASS",
  "PROJECTION;", "STRICT ( 2 );", "CREATE;", "UPDATE;", "DELETE;", "LOCK MASTER",
  "AUTHORIZATION MASTER ( INSTANCE )", "WITH DRAFT;",
];

function extractUriFromXml(raw: string): { uri: string; name: string; type: string } | null {
  const m = /<[^>]*objectReference\b([^>]*)/i.exec(raw);
  if (!m) return null;
  const attrs = m[1];
  const get = (k: string) => new RegExp(`(?:^|\\s)(?:\\w+:)?${k}="([^"]*)"`, "i").exec(attrs)?.[1] ?? "";
  const uri = get("uri");
  if (!uri) return null;
  return { uri, name: get("name"), type: get("type") };
}

function stripHtml(raw: string): string {
  return raw
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|tr|h[1-6])>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/[ \t]+/g, " ")
    .trim();
}

/**
 * Mirrors Eclipse ADT Quick Fixes (Ctrl+1 / Ctrl+.) — including:
 * - One-click Behavior Pool Class (ZBP_*) creation from a BDEF
 * - Create BDEF from Root CDS View Entity
 * - Create Metadata Extension (DDLX) / Access Control (DCL) from CDS View
 * - Create Service Binding from Service Definition
 * - Add missing METHOD implementation / ABAP Unit Test stub in Classes
 */
export class AdtCodeActionProvider implements vscode.CodeActionProvider {
  provideCodeActions(doc: vscode.TextDocument, range: vscode.Range): vscode.CodeAction[] {
    if (doc.uri.scheme !== ADT_SCHEME) return [];
    const info = parseObjectEditorUri(doc.uri);
    const text = doc.getText();
    const line = doc.lineAt(range.start.line).text;
    const actions: vscode.CodeAction[] = [];

    // BDEF -> Create Behavior Pool Class (ZBP_*)
    if (info.kind === "BDEF") {
      const m = /implementation\s+in\s+class\s+([A-Za-z0-9_/]+)/i.exec(text);
      if (m) {
        const clsName = m[1].toUpperCase();
        const rootMatch = /define\s+behavior\s+for\s+([A-Za-z0-9_/]+)/i.exec(text);
        const rootView = (rootMatch?.[1] || info.name).toUpperCase();
        const act = new vscode.CodeAction(`ABAPKIT: Create Behavior Pool Class ${clsName}`, vscode.CodeActionKind.QuickFix);
        act.command = {
          command: "abapkitAdt.quickCreateBehaviorPool",
          title: act.title,
          arguments: [doc.uri, clsName, rootView],
        };
        act.isPreferred = true;
        actions.push(act);
      }
    }

    // Root CDS -> Create Behavior Definition
    if (info.kind === "DDLS" && /define\s+root\s+view\s+entity/i.test(text)) {
      const bdefAct = new vscode.CodeAction(`ABAPKIT: Create Behavior Definition for ${info.name}`, vscode.CodeActionKind.QuickFix);
      bdefAct.command = {
        command: "abapkitAdt.newBdef",
        title: bdefAct.title,
        arguments: [{ nodeType: "object", projectId: info.projectId, item: { name: info.name, kind: "DDLS", rawType: "DDLS/DF", packageName: info.packageName, uri: info.adtUri, description: "" } }],
      };
      actions.push(bdefAct);
    }

    // Any CDS -> Create DDLX / DCL
    if (info.kind === "DDLS") {
      const node = { nodeType: "object", projectId: info.projectId, item: { name: info.name, kind: "DDLS", rawType: "DDLS/DF", packageName: info.packageName, uri: info.adtUri, description: "" } };
      const ddlxAct = new vscode.CodeAction(`ABAPKIT: Create Metadata Extension for ${info.name}`, vscode.CodeActionKind.Refactor);
      ddlxAct.command = { command: "abapkitAdt.newDdlx", title: ddlxAct.title, arguments: [node] };
      const dclAct = new vscode.CodeAction(`ABAPKIT: Create Access Control (DCL) for ${info.name}`, vscode.CodeActionKind.Refactor);
      dclAct.command = { command: "abapkitAdt.newDcl", title: dclAct.title, arguments: [node] };
      actions.push(ddlxAct, dclAct);
    }

    // SRVD -> Create Service Binding
    if (info.kind === "SRVD") {
      const srvbAct = new vscode.CodeAction(`ABAPKIT: Create Service Binding for ${info.name}`, vscode.CodeActionKind.QuickFix);
      srvbAct.command = {
        command: "abapkitAdt.newSrvb",
        title: srvbAct.title,
        arguments: [{ nodeType: "object", projectId: info.projectId, item: { name: info.name, kind: "SRVD", rawType: "SRVD/SRV", packageName: info.packageName, uri: info.adtUri, description: "" } }],
      };
      srvbAct.isPreferred = true;
      actions.push(srvbAct);
    }

    // Class: Method declaration -> add stub implementation (only on main global class)
    if (info.kind === "CLAS" && (!info.classInclude || info.classInclude === "main")) {
      const trimmedLine = line.trim();
      if (!trimmedLine.startsWith('"') && !trimmedLine.startsWith("*")) {
        const mm = /\b(?:CLASS-)?METHODS?\s+([A-Za-z_][A-Za-z0-9_~]*)/i.exec(line);
        if (mm) {
          const methName = mm[1];
          const escName = methName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
          const codeOnly = text.replace(/^\s*\*.*$/gm, "").replace(/".*$/gm, "");
          const implRe = new RegExp(`\\bMETHOD\\s+${escName}\\b`, "i");
          if (!implRe.test(codeOnly)) {
            const endImplIdx = text.search(/ENDCLASS\.\s*$/i);
            if (endImplIdx >= 0) {
              const act = new vscode.CodeAction(`ABAPKIT: Add implementation for METHOD ${methName}`, vscode.CodeActionKind.QuickFix);
              const edit = new vscode.WorkspaceEdit();
              const pos = doc.positionAt(endImplIdx);
              edit.insert(doc.uri, pos, `  METHOD ${methName.toLowerCase()}.\n\n  ENDMETHOD.\n\n`);
              act.edit = edit;
              act.isPreferred = true;
              actions.push(act);
            }
          }
        }
      }
    }

    return actions;
  }
}

export class AdtDefinitionProvider implements vscode.DefinitionProvider {
  constructor(private readonly pm: ProjectManager) {}

  async provideDefinition(doc: vscode.TextDocument, pos: vscode.Position): Promise<vscode.Location | undefined> {
    if (doc.uri.scheme !== ADT_SCHEME) return undefined;
    const info = parseObjectEditorUri(doc.uri);
    const adt = this.pm.getService(info.projectId);
    if (!adt?.mcp.isConnected) return undefined;
    try {
      const raw = await adt.getNavigationTarget(`${info.adtUri}/source/main`, doc.getText(), pos.line + 1, pos.character);
      const ref = extractUriFromXml(raw);
      if (!ref) return undefined;
      const fragMatch = /#start=(\d+)(?:,(\d+))?/i.exec(ref.uri);
      const cleanUri = ref.uri.split("#")[0];
      const lineNo = fragMatch ? Math.max(0, Number(fragMatch[1]) - 1) : 0;
      const colNo = fragMatch?.[2] ? Math.max(0, Number(fragMatch[2])) : 0;
      const kind = normalizeAdtKind(ref.type);
      const name = ref.name || cleanUri.split("/").pop() || "";
      if (!kind || !name) return undefined;
      const targetPkg = /\bpackageName="([^"]+)"/i.exec(raw)?.[1] || info.packageName;
      const targetUri = makeObjectEditorUri(info.projectId, kind, name, targetPkg, cleanUri);
      return new vscode.Location(targetUri, new vscode.Position(lineNo, colNo));
    } catch {
      return undefined;
    }
  }
}

export class AdtHoverProvider implements vscode.HoverProvider {
  constructor(private readonly pm: ProjectManager) {}

  async provideHover(doc: vscode.TextDocument, pos: vscode.Position): Promise<vscode.Hover | undefined> {
    if (doc.uri.scheme !== ADT_SCHEME) return undefined;
    const info = parseObjectEditorUri(doc.uri);
    const adt = this.pm.getService(info.projectId);
    if (!adt?.mcp.isConnected) return undefined;
    try {
      const raw = await adt.getElementInfo(`${info.adtUri}/source/main`, doc.getText(), pos.line + 1, pos.character);
      const clean = stripHtml(raw).slice(0, 1200);
      if (!clean) return undefined;
      return new vscode.Hover(new vscode.MarkdownString(clean));
    } catch {
      return undefined;
    }
  }
}

export class AdtCompletionProvider implements vscode.CompletionItemProvider {
  constructor(private readonly pm: ProjectManager) {}

  async provideCompletionItems(doc: vscode.TextDocument, pos: vscode.Position): Promise<vscode.CompletionItem[]> {
    const items: vscode.CompletionItem[] = COMMON_COMPLETIONS.map((kw) => {
      const ci = new vscode.CompletionItem(kw, vscode.CompletionItemKind.Keyword);
      ci.sortText = `z_${kw}`;
      return ci;
    });
    if (doc.uri.scheme !== ADT_SCHEME) return items;
    const info = parseObjectEditorUri(doc.uri);
    const adt = this.pm.getService(info.projectId);
    if (!adt?.mcp.isConnected) return items;
    try {
      const raw = await adt.getCodeCompletion(`${info.adtUri}/source/main`, doc.getText(), pos.line + 1, pos.character);
      const propRe = /<[^>]*proposal\b[^>]*>([\s\S]*?)<\/[^>]*proposal>|<[^>]*IDENTIFIER[^>]*>([^<]+)</gi;
      let m: RegExpExecArray | null;
      const seen = new Set<string>();
      let count = 0;
      while ((m = propRe.exec(raw)) !== null && count < 60) {
        const label = (m[2] || /<[^>]*identifier[^>]*>([^<]+)</i.exec(m[1] || "")?.[1] || "").trim();
        if (!label || seen.has(label.toUpperCase())) continue;
        seen.add(label.toUpperCase());
        const ci = new vscode.CompletionItem(label, vscode.CompletionItemKind.Property);
        ci.sortText = `a_${String(count).padStart(3, "0")}`;
        items.unshift(ci);
        count++;
      }
    } catch { /* keep local keyword proposals */ }
    return items;
  }
}

export class AdtFormattingProvider implements vscode.DocumentFormattingEditProvider {
  constructor(private readonly pm: ProjectManager) {}

  async provideDocumentFormattingEdits(doc: vscode.TextDocument): Promise<vscode.TextEdit[]> {
    if (doc.uri.scheme !== ADT_SCHEME) return [];
    const info = parseObjectEditorUri(doc.uri);
    const adt = this.pm.getService(info.projectId);
    if (!adt?.mcp.isConnected) return [];
    try {
      const formatted = await adt.formatSource(doc.getText());
      if (!formatted || formatted === doc.getText()) return [];
      if (/^(error|http\s+\d{3}|<html)/i.test(formatted.trim())) return [];
      const fullRange = new vscode.Range(
        doc.positionAt(0),
        doc.positionAt(doc.getText().length),
      );
      return [vscode.TextEdit.replace(fullRange, formatted)];
    } catch {
      return [];
    }
  }
}
