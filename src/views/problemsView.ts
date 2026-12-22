import * as vscode from "vscode";

export interface ProblemFinding {
  objectName: string;
  source: "Syntax" | "ATC" | "UnitTest";
  severity: "error" | "warning" | "info";
  message: string;
  targetUri?: vscode.Uri;
}

export class ProblemsViewProvider implements vscode.TreeDataProvider<ProblemFinding> {
  private readonly emitter = new vscode.EventEmitter<ProblemFinding | undefined>();
  readonly onDidChangeTreeData = this.emitter.event;
  private findings: ProblemFinding[] = [];

  setFindingsForObject(objectName: string, source: ProblemFinding["source"], rawOutput: string, targetUri?: vscode.Uri): void {
    this.findings = this.findings.filter((f) => !(f.objectName === objectName && f.source === source));
    const lines = rawOutput.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const parsed: ProblemFinding[] = [];
    for (const line of lines.slice(0, 60)) {
      const lower = line.toLowerCase();
      const zeroCounts = /\b0\s+errors?\b/.test(lower) && !/\b[1-9]\d*\s+errors?\b/.test(lower);
      const zeroFails = /\b0\s+fail(?:ed|ures?)?\b/.test(lower) && !/\b[1-9]\d*\s+fail(?:ed|ures?)?\b/.test(lower);
      const hasRealError =
        (!zeroCounts && (/\b[1-9]\d*\s+errors?\b/.test(lower) || /\b(syntax error|fatal|priority 1)\b/.test(lower) || /^\[[eax]\]/.test(lower)))
        || (!zeroFails && /\b[1-9]\d*\s+fail(?:ed|ures?)?\b/.test(lower));
      const zeroWarns = /\b0\s+warnings?\b/.test(lower) && !/\b[1-9]\d*\s+warnings?\b/.test(lower);
      const hasRealWarn = !zeroWarns && !/\bno\s+warnings?\b/.test(lower) && (/\b[1-9]\d*\s+warnings?\b/.test(lower) || /\b(warning|priority 2)\b/.test(lower) || /^\[w\]/.test(lower));
      const severity: ProblemFinding["severity"] = hasRealError ? "error" : hasRealWarn ? "warning" : "info";
      parsed.push({ objectName, source, severity, message: line.slice(0, 220), targetUri });
    }
    if (lines.length > 60) {
      parsed.push({ objectName, source, severity: "info", message: `... (+${lines.length - 60} more lines truncated)`, targetUri });
    }
    if (parsed.length === 0) {
      parsed.push({ objectName, source, severity: "info", message: `${source}: no output returned`, targetUri });
    }
    this.findings.unshift(...parsed);
    this.emitter.fire(undefined);
  }

  clear(): void {
    this.findings = [];
    this.emitter.fire(undefined);
  }

  getTreeItem(f: ProblemFinding): vscode.TreeItem {
    const item = new vscode.TreeItem(`[${f.source}] ${f.objectName}`, vscode.TreeItemCollapsibleState.None);
    item.description = f.message;
    item.tooltip = f.message;
    item.iconPath = new vscode.ThemeIcon(
      f.severity === "error" ? "error" : f.severity === "warning" ? "warning" : "info",
    );
    if (f.targetUri) {
      item.command = { command: "vscode.open", title: "Open", arguments: [f.targetUri] };
    }
    return item;
  }

  getChildren(): ProblemFinding[] {
    return this.findings;
  }
}
