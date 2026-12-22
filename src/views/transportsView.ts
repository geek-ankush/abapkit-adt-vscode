import * as vscode from "vscode";
import type { TransportItem } from "../core/adtService";
import type { ProjectManager } from "../core/projectManager";

export interface TransportNode extends TransportItem {
  projectId: string;
}

export class TransportsViewProvider implements vscode.TreeDataProvider<TransportNode> {
  private readonly emitter = new vscode.EventEmitter<TransportNode | undefined>();
  readonly onDidChangeTreeData = this.emitter.event;

  constructor(private readonly pm: ProjectManager) {}

  refresh(): void {
    this.emitter.fire(undefined);
  }

  getTreeItem(t: TransportNode): vscode.TreeItem {
    const svc = this.pm.getService(t.projectId);
    const isDef = svc?.defaultTransport === t.number;
    const item = new vscode.TreeItem(t.number, vscode.TreeItemCollapsibleState.None);
    item.description = `${isDef ? "★ Default · " : ""}${t.description || t.status}`;
    item.tooltip = `${t.number}\n${t.description}\nStatus: ${t.status}\nOwner: ${t.owner}`;
    item.contextValue = "transport";
    item.iconPath = new vscode.ThemeIcon(isDef ? "star-full" : "package");
    return item;
  }

  async getChildren(): Promise<TransportNode[]> {
    const id = this.pm.getActiveProjectId();
    if (!id) return [];
    const svc = this.pm.getService(id);
    if (!svc?.mcp.isConnected) return [];
    try {
      const list = await svc.listTransports();
      return list.map((t) => ({ ...t, projectId: id }));
    } catch (err) {
      vscode.window.showErrorMessage(`Failed to load transports: ${(err as Error).message}`);
      return [];
    }
  }
}
