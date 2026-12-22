import * as vscode from "vscode";

/**
 * Pure local parser providing Outline View, Breadcrumbs, and Ctrl+Shift+O navigation
 * for ABAP Classes, Interfaces, Programs, Includes, CDS Views, BDEFs, and SRVDs.
 */
export class AdtDocumentSymbolProvider implements vscode.DocumentSymbolProvider {
  provideDocumentSymbols(doc: vscode.TextDocument): vscode.DocumentSymbol[] {
    const symbols: vscode.DocumentSymbol[] = [];
    for (let i = 0; i < doc.lineCount; i++) {
      const text = doc.lineAt(i).text;
      const range = doc.lineAt(i).range;

      const patterns: Array<[RegExp, vscode.SymbolKind, string]> = [
        [/^\s*CLASS\s+([A-Za-z0-9_/]+)\s+(DEFINITION|IMPLEMENTATION)/i, vscode.SymbolKind.Class, "class"],
        [/^\s*INTERFACE\s+([A-Za-z0-9_/]+)/i, vscode.SymbolKind.Interface, "interface"],
        [/^\s*METHOD\s+([A-Za-z0-9_/~]+)/i, vscode.SymbolKind.Method, "method"],
        [/^\s*(?:CLASS-)?METHODS\s+([A-Za-z0-9_/~]+)/i, vscode.SymbolKind.Method, "decl"],
        [/^\s*FORM\s+([A-Za-z0-9_/]+)/i, vscode.SymbolKind.Function, "form"],
        [/^\s*FUNCTION\s+([A-Za-z0-9_/]+)/i, vscode.SymbolKind.Function, "function"],
        [/^\s*(PUBLIC|PROTECTED|PRIVATE)\s+SECTION/i, vscode.SymbolKind.Namespace, "section"],
        [/^\s*DEFINE\s+(?:ROOT\s+)?(?:VIEW\s+ENTITY|VIEW|ABSTRACT\s+ENTITY|CUSTOM\s+ENTITY|TABLE\s+FUNCTION|HIERARCHY|SERVICE|ROLE|BEHAVIOR\s+FOR)\s+([A-Za-z0-9_/]+)/i, vscode.SymbolKind.Struct, "entity"],
        [/^\s*ANNOTATE\s+(?:VIEW|ENTITY)\s+([A-Za-z0-9_/]+)/i, vscode.SymbolKind.Struct, "annotate"],
        [/^\s*EXPOSE\s+([A-Za-z0-9_/]+)/i, vscode.SymbolKind.Property, "expose"],
        [/^\s*(?:DATA|CLASS-DATA|CONSTANTS|TYPES)\s*:?\s+([A-Za-z0-9_/]+)/i, vscode.SymbolKind.Variable, "var"],
      ];

      for (const [re, kind, detail] of patterns) {
        const m = re.exec(text);
        if (m && m[1]) {
          const name = m[2] ? `${m[1]} (${m[2].toUpperCase()})` : m[1];
          symbols.push(new vscode.DocumentSymbol(name, detail, kind, range, range));
          break;
        }
      }
    }
    return symbols;
  }
}
