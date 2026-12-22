import * as vscode from "vscode";
import { decodeXmlEntities } from "../core/adtService";
import { makeObjectEditorUri } from "../core/adtFileSystemProvider";
import { normalizeAdtKind } from "../core/adtTaxonomy";
import type { ProjectManager } from "../core/projectManager";

export interface InactiveItem {
  projectId: string;
  name: string;
  type: string;
  uri: string;
}

export function parseInactiveObjects(raw: string, projectId: string): InactiveItem[] {
  const out: InactiveItem[] = [];
  const seen = new Set<string>();
  const refRe = /<[^>]*ref\b([^>]*)/gi;
  let m: RegExpExecArray | null;
  while ((m = refRe.exec(raw)) !== null) {
    const attrs = m[1];
    const get = (k: string) => {
      const am = new RegExp(`(?:^|\\s)(?:\\w+:)?${k}=(?:"([^"]*)"|'([^']*)')`, "i").exec(attrs);
      return decodeXmlEntities(am ? (am[1] ?? am[2] ?? "") : "");
    };
    const uri = get("uri");
    const name = get("name").toUpperCase();
    const type = get("type");
    if (!uri || !name || seen.has(uri)) continue;
    seen.add(uri);
    out.push({ projectId, name, type, uri });
  }
  return out;
}

export class InactiveObjectsProvider implements vscode.TreeDataProvider<InactiveItem> {
  private readonly emitter = new vscode.EventEmitter<InactiveItem | undefined>();
  readonly onDidChangeTreeData = this.emitter.event;
  private lastItems: InactiveItem[] = [];

  constructor(private readonly pm: ProjectManager) {}

  refresh(): void {
    this.emitter.fire(undefined);
  }

  getCachedItems(): InactiveItem[] {
    return this.lastItems;
  }

  getTreeItem(i: InactiveItem): vscode.TreeItem {
    const item = new vscode.TreeItem(i.name, vscode.TreeItemCollapsibleState.None);
    item.description = `${i.type} · inactive`;
    item.tooltip = i.uri;
    item.contextValue = "inactiveObj";
    item.iconPath = new vscode.ThemeIcon("circle-outline");
    const kind = normalizeAdtKind(i.type);
    if (kind) {
      item.command = {
        command: "vscode.open",
        title: "Open",
        arguments: [makeObjectEditorUri(i.projectId, kind, i.name, "$TMP", i.uri)],
      };
    }
    return item;
  }

  async getChildren(): Promise<InactiveItem[]> {
    const id = this.pm.getActiveProjectId();
    if (!id) {
      this.lastItems = [];
      return [];
    }
    const svc = this.pm.getService(id);
    if (!svc?.mcp.isConnected) {
      this.lastItems = [];
      return [];
    }
    try {
      const raw = await svc.getInactiveObjects();
      this.lastItems = parseInactiveObjects(raw, id);
      return this.lastItems;
    } catch (err) {
      this.lastItems = [];
      vscode.window.showErrorMessage(`Failed to load inactive objects: ${(err as Error).message}`);
      return [];
    }
  }
}
