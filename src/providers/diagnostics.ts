import * as vscode from "vscode";
import { ADT_SCHEME, parseObjectEditorUri } from "../core/adtFileSystemProvider";
import type { ProjectManager } from "../core/projectManager";

export interface ParsedDiagnostic {
  line: number;
  column: number;
  severity: "error" | "warning" | "info";
  message: string;
}

export function parseSyntaxJson(raw: string): ParsedDiagnostic[] {
  const out: ParsedDiagnostic[] = [];
  try {
    const parsed = JSON.parse(raw);
    const msgs = Array.isArray(parsed) ? parsed : (parsed.messages ?? parsed.findings ?? []);
    if (Array.isArray(msgs)) {
      for (const m of msgs) {
        const line = Math.max(1, Number(m.line ?? 1) || 1);
        const col = Math.max(1, Number(m.column ?? 1) || 1);
        const sevRaw = String(m.type ?? m.severity ?? "E").toUpperCase();
        const severity: ParsedDiagnostic["severity"] =
          sevRaw.startsWith("E") || sevRaw.startsWith("A") || sevRaw.startsWith("X") ? "error"
            : sevRaw.startsWith("W") ? "warning"
              : "info";
        const message = String(m.shortText ?? m.message ?? "").trim();
        if (message) out.push({ line, column: col, severity, message });
      }
      return out;
    }
  } catch { /* fallback to text lines */ }

  for (const lineText of raw.split(/\r?\n/)) {
    const m = /\[(E|W|I|A|X|ERROR|WARN|INFO)\]\s*(?:(?:line\s+)?(\d+)(?:[:,]\s*(\d+))?)?\s*[:\-–]?\s*(.+)/i.exec(lineText.trim());
    if (m) {
      const code = m[1].toUpperCase();
      const sev: ParsedDiagnostic["severity"] =
        code.startsWith("E") || code === "A" || code === "X" ? "error"
          : code.startsWith("W") ? "warning"
            : "info";
      out.push({ line: Number(m[2] ?? 1) || 1, column: Number(m[3] ?? 1) || 1, severity: sev, message: m[4].trim() });
    }
  }
  return out;
}

export class AdtDiagnosticsController {
  private readonly collection = vscode.languages.createDiagnosticCollection("abapkit-adt");

  constructor(private readonly pm: ProjectManager) {}

  dispose(): void {
    this.collection.dispose();
  }

  async checkDocument(doc: vscode.TextDocument): Promise<void> {
    if (doc.uri.scheme !== ADT_SCHEME) return;
    const info = parseObjectEditorUri(doc.uri);
    const adt = this.pm.getService(info.projectId);
    if (!adt?.mcp.isConnected) return;
    try {
      const raw = await adt.checkSyntaxJson(info.adtUri);
      const parsed = parseSyntaxJson(raw);
      const diags = parsed.map((d) => {
        const lineIdx = Math.max(0, Math.min(doc.lineCount - 1, d.line - 1));
        const lineLen = doc.lineAt(lineIdx).text.length;
        const colIdx = Math.max(0, Math.min(lineLen, d.column - 1));
        const range = new vscode.Range(lineIdx, colIdx, lineIdx, Math.max(colIdx, lineLen));
        const sev = d.severity === "error"
          ? vscode.DiagnosticSeverity.Error
          : d.severity === "warning"
            ? vscode.DiagnosticSeverity.Warning
            : vscode.DiagnosticSeverity.Information;
        const diag = new vscode.Diagnostic(range, d.message, sev);
        diag.source = "ABAPKIT ADT";
        return diag;
      });
      this.collection.set(doc.uri, diags);
    } catch {
      /* don't disrupt typing on transient errors */
    }
  }

  clear(uri: vscode.Uri): void {
    this.collection.delete(uri);
  }
}
