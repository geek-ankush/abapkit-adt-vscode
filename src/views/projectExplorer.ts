import * as vscode from "vscode";
import { ADT_CATEGORIES, ADT_KIND_META, type AdtCategoryDef, type AdtFolderDef } from "../core/adtTaxonomy";
import type { AdtObjectItem } from "../core/adtService";
import { makeObjectEditorUri, type ClassIncludeKind } from "../core/adtFileSystemProvider";
import type { ProjectManager } from "../core/projectManager";

export type AdtTreeNode =
  | { nodeType: "project"; projectId: string }
  | { nodeType: "localObjectsRoot"; projectId: string }
  | { nodeType: "localUser"; projectId: string; user: string; isSelf: boolean }
  | { nodeType: "favoritesRoot"; projectId: string }
  | { nodeType: "favoriteObjectsRoot"; projectId: string }
  | { nodeType: "systemLibrary"; projectId: string }
  | { nodeType: "package"; projectId: string; packageName: string; description?: string; isFavorite: boolean }
  | { nodeType: "category"; projectId: string; packageName: string; owner?: string; category: AdtCategoryDef; items: AdtObjectItem[] }
  | { nodeType: "folder"; projectId: string; packageName: string; owner?: string; folder: AdtFolderDef; items: AdtObjectItem[] }
  | { nodeType: "object"; projectId: string; item: AdtObjectItem; isFavoriteObj?: boolean }
  | { nodeType: "classInclude"; projectId: string; item: AdtObjectItem; includeKind: ClassIncludeKind; label: string; icon: string };

export class ProjectExplorerProvider implements vscode.TreeDataProvider<AdtTreeNode> {
  private readonly onDidChangeTreeDataEmitter = new vscode.EventEmitter<AdtTreeNode | undefined>();
  readonly onDidChangeTreeData = this.onDidChangeTreeDataEmitter.event;
  constructor(private readonly pm: ProjectManager) {}

  refresh(): void {
    this.onDidChangeTreeDataEmitter.fire(undefined);
  }

  getParent(node: AdtTreeNode): AdtTreeNode | undefined {
    switch (node.nodeType) {
      case "project":
        return undefined;
      case "localObjectsRoot":
      case "favoritesRoot":
      case "favoriteObjectsRoot":
      case "systemLibrary":
        return { nodeType: "project", projectId: node.projectId };
      case "localUser":
        return { nodeType: "localObjectsRoot", projectId: node.projectId };
      case "package":
        return node.isFavorite
          ? { nodeType: "favoritesRoot", projectId: node.projectId }
          : { nodeType: "systemLibrary", projectId: node.projectId };
      case "category":
        return node.owner
          ? { nodeType: "localUser", projectId: node.projectId, user: node.owner, isSelf: false }
          : { nodeType: "package", projectId: node.projectId, packageName: node.packageName, isFavorite: false };
      case "folder": {
        const category = ADT_CATEGORIES.find((c) => c.folders.some((f) => f.id === node.folder.id));
        if (!category) return undefined;
        return { nodeType: "category", projectId: node.projectId, packageName: node.packageName, owner: node.owner, category, items: [] };
      }
      case "object": {
        if (node.isFavoriteObj) return { nodeType: "favoriteObjectsRoot", projectId: node.projectId };
        const category = ADT_CATEGORIES.find((c) => c.folders.some((f) => f.kinds.includes(node.item.kind)));
        const folder = category?.folders.find((f) => f.kinds.includes(node.item.kind));
        if (!category || !folder) return undefined;
        const pkg = (node.item.packageName || "$TMP").toUpperCase();
        const owner = pkg === "$TMP" ? (node.item.owner || this.pm.getService(node.projectId)?.connectedUser || undefined) : undefined;
        return { nodeType: "folder", projectId: node.projectId, packageName: pkg, owner, folder, items: [] };
      }
      case "classInclude":
        return { nodeType: "object", projectId: node.projectId, item: node.item };
    }
  }

  /**
   * Builds a tree node handle for Link-with-Editor reveal when an abapkit-adt:// tab becomes active.
   */
  makeRevealNode(projectId: string, kind: AdtObjectItem["kind"], name: string, packageName: string, uri: string): AdtTreeNode {
    const pkg = (packageName || "$TMP").toUpperCase();
    const owner = pkg === "$TMP" ? (this.pm.getService(projectId)?.connectedUser || undefined) : undefined;
    return {
      nodeType: "object",
      projectId,
      item: {
        name: name.toUpperCase(),
        kind,
        rawType: kind,
        packageName: pkg,
        uri,
        description: "",
        owner,
      },
    };
  }

  getTreeItem(node: AdtTreeNode): vscode.TreeItem {
    if (node.nodeType === "project") {
      const proj = this.pm.getProject(node.projectId);
      const connected = this.pm.isConnected(node.projectId);
      const svc = this.pm.getService(node.projectId);
      const label = proj?.name || node.projectId;
      // Mirror Eclipse ADT: folders only appear once logged on
      const state = connected ? vscode.TreeItemCollapsibleState.Expanded : vscode.TreeItemCollapsibleState.None;
      const item = new vscode.TreeItem(label, state);
      const kindTag = proj?.projectType === "cloud" ? "Cloud" : "ABAP";
      item.description = connected
        ? (svc?.defaultTransport ? `${kindTag} · TR: ${svc.defaultTransport}` : `${kindTag} · Connected`)
        : `${kindTag} · Logged off (click to log on)`;
      item.tooltip = proj
        ? `${proj.name}\nType: ${proj.projectType === "cloud" ? "ABAP Cloud Project" : "ABAP Project"}\nURL: ${proj.sapUrl}\nClient: ${proj.sapClient}\nUser: ${proj.sapUser}`
        : label;
      item.contextValue = connected ? "projectConnected" : "projectDisconnected";
      item.iconPath = new vscode.ThemeIcon(
        connected
          ? (proj?.projectType === "cloud" ? "cloud" : "server-environment")
          : (proj?.projectType === "cloud" ? "cloud-offline" : "plug"),
      );
      if (!connected) {
        item.command = { command: "abapkitAdt.logonProject", title: "Log On", arguments: [node] };
      }
      return item;
    }

    if (node.nodeType === "localObjectsRoot") {
      const item = new vscode.TreeItem("Local Objects ($TMP)", vscode.TreeItemCollapsibleState.Expanded);
      item.contextValue = "localObjectsRoot";
      item.iconPath = new vscode.ThemeIcon("folder-library");
      item.tooltip = "Right-click → Add Local Objects of User...";
      return item;
    }

    if (node.nodeType === "localUser") {
      const item = new vscode.TreeItem(node.user, vscode.TreeItemCollapsibleState.Collapsed);
      item.contextValue = node.isSelf ? "localUserSelf" : "localUser";
      item.description = node.isSelf ? "Local Objects ($TMP)" : "Added User";
      item.iconPath = new vscode.ThemeIcon("account");
      return item;
    }

    if (node.nodeType === "favoritesRoot") {
      const item = new vscode.TreeItem("Favorite Packages", vscode.TreeItemCollapsibleState.Expanded);
      item.contextValue = "favoritesRoot";
      item.iconPath = new vscode.ThemeIcon("star-full");
      return item;
    }

    if (node.nodeType === "favoriteObjectsRoot") {
      const item = new vscode.TreeItem("Favorite Objects", vscode.TreeItemCollapsibleState.Collapsed);
      item.contextValue = "favoriteObjectsRoot";
      item.iconPath = new vscode.ThemeIcon("bookmark");
      return item;
    }

    if (node.nodeType === "systemLibrary") {
      const item = new vscode.TreeItem("System Library", vscode.TreeItemCollapsibleState.Collapsed);
      item.contextValue = "systemLibrary";
      item.description = "All packages";
      item.iconPath = new vscode.ThemeIcon("library");
      return item;
    }

    if (node.nodeType === "package") {
      const item = new vscode.TreeItem(node.packageName, vscode.TreeItemCollapsibleState.Collapsed);
      item.description = node.description || "";
      item.contextValue = node.isFavorite ? "packageFav" : "package";
      item.iconPath = new vscode.ThemeIcon("package");
      return item;
    }

    if (node.nodeType === "category") {
      const item = new vscode.TreeItem(`${node.category.label} (${node.items.length})`, vscode.TreeItemCollapsibleState.Collapsed);
      item.contextValue = "category";
      item.iconPath = new vscode.ThemeIcon(node.category.icon);
      return item;
    }

    if (node.nodeType === "folder") {
      const item = new vscode.TreeItem(`${node.folder.label} (${node.items.length})`, vscode.TreeItemCollapsibleState.Collapsed);
      item.contextValue = `folder_${node.folder.id}`;
      item.iconPath = new vscode.ThemeIcon(node.folder.icon);
      return item;
    }

    if (node.nodeType === "classInclude") {
      const item = new vscode.TreeItem(node.label, vscode.TreeItemCollapsibleState.None);
      item.description = node.includeKind === "main" ? node.item.name : node.includeKind;
      item.contextValue = `classInc_${node.includeKind}`;
      item.iconPath = new vscode.ThemeIcon(node.icon);
      item.command = {
        command: "vscode.open",
        title: `Open ${node.label}`,
        arguments: [makeObjectEditorUri(node.projectId, "CLAS", node.item.name, node.item.packageName, node.item.uri, node.includeKind)],
      };
      return item;
    }

    const meta = ADT_KIND_META[node.item.kind];
    // Mirror Eclipse ADT: Classes expand to show Global Class, Local Types, Test Classes, Macros, Text Elements
    const collapsible = node.item.kind === "CLAS"
      ? vscode.TreeItemCollapsibleState.Collapsed
      : vscode.TreeItemCollapsibleState.None;
    const item = new vscode.TreeItem(node.item.name, collapsible);
    item.description = node.item.description || meta.label;
    item.tooltip = `${node.item.name} (${node.item.rawType || meta.label})\nPackage: ${node.item.packageName}\n${node.item.uri}`;
    item.contextValue = node.isFavoriteObj ? `favObj_${node.item.kind}` : `obj_${node.item.kind}`;
    item.iconPath = new vscode.ThemeIcon(meta.icon);
    item.command = node.item.kind === "SRVB"
      ? {
          command: "abapkitAdt.openServiceBindingEditor",
          title: "Open Service Binding",
          arguments: [node],
        }
      : {
          command: "vscode.open",
          title: "Open Object",
          arguments: [makeObjectEditorUri(node.projectId, node.item.kind, node.item.name, node.item.packageName, node.item.uri)],
        };
    return item;
  }

  async getChildren(node?: AdtTreeNode): Promise<AdtTreeNode[]> {
    // Empty root when no projects are added -> VS Code displays viewsWelcome buttons
    if (!node) {
      return this.pm.getProjects().map((p) => ({ nodeType: "project" as const, projectId: p.id }));
    }

    if (node.nodeType === "project") {
      if (!this.pm.isConnected(node.projectId)) return [];
      return [
        { nodeType: "localObjectsRoot", projectId: node.projectId },
        { nodeType: "favoritesRoot", projectId: node.projectId },
        { nodeType: "favoriteObjectsRoot", projectId: node.projectId },
        { nodeType: "systemLibrary", projectId: node.projectId },
      ];
    }

    const proj = this.pm.getProject(node.projectId);
    const svc = this.pm.getService(node.projectId);

    if (node.nodeType === "localObjectsRoot") {
      const self = (svc?.connectedUser || proj?.sapUser || "").trim().toUpperCase();
      const users = new Set<string>();
      if (self) users.add(self);
      for (const u of proj?.favoriteLocalUsers ?? []) {
        const clean = u.trim().toUpperCase();
        if (clean) users.add(clean);
      }
      return Array.from(users).map((user) => ({
        nodeType: "localUser" as const,
        projectId: node.projectId,
        user,
        isSelf: Boolean(self && user === self),
      }));
    }

    if (node.nodeType === "localUser") {
      const nodes: AdtTreeNode[] = [];
      if (!svc?.mcp.isConnected) return nodes;
      try {
        const [subPkgs, allItems] = await Promise.all([
          svc.listLocalSubPackagesForUser(node.user),
          svc.listLocalObjectsForUser(node.user),
        ]);
        for (const sp of subPkgs) {
          nodes.push({ nodeType: "package", projectId: node.projectId, packageName: sp.name, description: sp.description, isFavorite: false });
        }
        for (const category of ADT_CATEGORIES) {
          const catKinds = new Set(category.folders.flatMap((f) => f.kinds));
          const catItems = allItems.filter((i) => catKinds.has(i.kind));
          if (catItems.length > 0) {
            nodes.push({ nodeType: "category", projectId: node.projectId, packageName: "$TMP", owner: node.user, category, items: catItems });
          }
        }
      } catch (err) {
        vscode.window.showErrorMessage(`Failed to load local objects for ${node.user}: ${(err as Error).message}`);
      }
      return nodes;
    }

    if (node.nodeType === "favoritesRoot") {
      const seen = new Set<string>();
      const out: AdtTreeNode[] = [];
      for (const raw of proj?.favoritePackages ?? []) {
        const packageName = raw.trim().toUpperCase();
        if (!packageName || seen.has(packageName)) continue;
        seen.add(packageName);
        out.push({ nodeType: "package", projectId: node.projectId, packageName, isFavorite: true });
      }
      return out;
    }

    if (node.nodeType === "favoriteObjectsRoot") {
      return (proj?.favoriteObjects ?? []).map((item) => ({
        nodeType: "object" as const,
        projectId: node.projectId,
        item,
        isFavoriteObj: true,
      }));
    }

    if (node.nodeType === "systemLibrary") {
      if (!svc?.mcp.isConnected) return [];
      const pkgs = await svc.listAllPackages();
      return pkgs.map((p) => ({
        nodeType: "package" as const,
        projectId: node.projectId,
        packageName: p.name,
        description: p.description,
        isFavorite: false,
      }));
    }

    if (node.nodeType === "package") {
      if (!svc?.mcp.isConnected) return [];
      try {
        const [subPkgs, allItems] = await Promise.all([
          svc.listSubPackages(node.packageName),
          svc.listPackageObjects(node.packageName),
        ]);
        const nodes: AdtTreeNode[] = subPkgs.map((sp) => ({
          nodeType: "package" as const,
          projectId: node.projectId,
          packageName: sp.name,
          description: sp.description,
          isFavorite: false,
        }));
        for (const category of ADT_CATEGORIES) {
          const catKinds = new Set(category.folders.flatMap((f) => f.kinds));
          const catItems = allItems.filter((i) => catKinds.has(i.kind));
          if (catItems.length > 0) {
            nodes.push({ nodeType: "category", projectId: node.projectId, packageName: node.packageName, category, items: catItems });
          }
        }
        return nodes;
      } catch (err) {
        vscode.window.showErrorMessage(`Failed to load package ${node.packageName}: ${(err as Error).message}`);
        return [];
      }
    }

    if (node.nodeType === "category") {
      const nodes: AdtTreeNode[] = [];
      // Dynamic construction: ONLY show folders that actually have objects
      for (const folder of node.category.folders) {
        const folderItems = node.items.filter((i) => folder.kinds.includes(i.kind));
        if (folderItems.length > 0) {
          nodes.push({ nodeType: "folder", projectId: node.projectId, packageName: node.packageName, owner: node.owner, folder, items: folderItems });
        }
      }
      return nodes;
    }

    if (node.nodeType === "object" && node.item.kind === "CLAS") {
      const base = { nodeType: "classInclude" as const, projectId: node.projectId, item: node.item };
      return [
        { ...base, includeKind: "main", label: "Global Class", icon: "symbol-class" },
        { ...base, includeKind: "definitions", label: "Class-Relevant Local Types", icon: "symbol-type-parameter" },
        { ...base, includeKind: "implementations", label: "Local Types", icon: "symbol-method" },
        { ...base, includeKind: "testclasses", label: "Test Classes", icon: "beaker" },
        { ...base, includeKind: "macros", label: "Macros", icon: "symbol-misc" },
        { ...base, includeKind: "textelements", label: "Text Elements", icon: "symbol-text" },
      ];
    }

    if (node.nodeType === "folder") {
      return [...node.items]
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((item) => ({ nodeType: "object" as const, projectId: node.projectId, item }));
    }

    return [];
  }
}
