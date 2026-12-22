import * as vscode from "vscode";
import { ADT_KIND_META, type AdtObjectKind } from "./adtTaxonomy";
import { buildAdtUri } from "./adtService";
import type { ProjectManager } from "./projectManager";

export const ADT_SCHEME = "abapkit-adt";
export type ClassIncludeKind = "main" | "definitions" | "implementations" | "testclasses" | "macros" | "textelements";

export function makeObjectEditorUri(
  projectId: string,
  kind: AdtObjectKind,
  name: string,
  packageName = "$TMP",
  adtUri?: string,
  classInclude?: ClassIncludeKind,
): vscode.Uri {
  const ext = ADT_KIND_META[kind].extension;
  const suffix = classInclude && classInclude !== "main" ? `.${classInclude}` : "";
  const params: Record<string, string> = {
    projectId,
    kind,
    name: name.toUpperCase(),
    pkg: packageName.toUpperCase(),
    adtUri: adtUri || buildAdtUri(kind, name),
  };
  if (classInclude) params.inc = classInclude;
  const query = new URLSearchParams(params).toString();
  return vscode.Uri.parse(`${ADT_SCHEME}:/${encodeURIComponent(projectId)}/${kind}/${name.toUpperCase()}${suffix}${ext}?${query}`);
}

export function parseObjectEditorUri(uri: vscode.Uri): {
  projectId: string;
  kind: AdtObjectKind;
  name: string;
  packageName: string;
  adtUri: string;
  classInclude?: ClassIncludeKind;
} {
  const q = new URLSearchParams(uri.query);
  const projectId = q.get("projectId") || "";
  const kind = (q.get("kind") || "PROG").toUpperCase() as AdtObjectKind;
  const name = (q.get("name") || "").toUpperCase();
  const packageName = (q.get("pkg") || "$TMP").toUpperCase();
  const adtUri = q.get("adtUri") || buildAdtUri(kind, name);
  const classInclude = (q.get("inc") || undefined) as ClassIncludeKind | undefined;
  return { projectId, kind, name, packageName, adtUri, classInclude };
}

export class AdtFileSystemProvider implements vscode.FileSystemProvider {
  private readonly onDidChangeFileEmitter = new vscode.EventEmitter<vscode.FileChangeEvent[]>();
  readonly onDidChangeFile = this.onDidChangeFileEmitter.event;
  private readonly mtimes = new Map<string, number>();

  constructor(private readonly pm: ProjectManager) {}

  watch(): vscode.Disposable {
    return new vscode.Disposable(() => undefined);
  }

  stat(uri: vscode.Uri): vscode.FileStat {
    return {
      type: vscode.FileType.File,
      ctime: 0,
      mtime: this.mtimes.get(uri.toString()) ?? Date.now(),
      size: 0,
    };
  }

  readDirectory(): [string, vscode.FileType][] {
    return [];
  }

  createDirectory(): void {
    throw vscode.FileSystemError.NoPermissions("Folders are managed via right-click New wizards.");
  }

  async readFile(uri: vscode.Uri): Promise<Uint8Array> {
    const info = parseObjectEditorUri(uri);
    const adt = this.pm.getService(info.projectId);
    if (!adt?.mcp.isConnected) {
      throw vscode.FileSystemError.Unavailable(`Project '${info.projectId}' is not logged on.`);
    }
    let source: string;
    try {
      if (info.kind === "CLAS" && info.classInclude && info.classInclude !== "main") {
        if (info.classInclude === "textelements") {
          try {
            source = await adt.getTextElements("CLAS", info.name);
          } catch (teErr) {
            const msg = (teErr as Error).message || "";
            if (/404|not found|does not exist|empty/i.test(msg)) {
              source = `" No Text Elements defined yet for ${info.name}.\n`;
            } else {
              throw new vscode.FileSystemError(`Failed to read Text Elements for ${info.name}: ${msg}`);
            }
          }
        } else {
          try {
            source = await adt.readClassLocal(info.name, info.classInclude);
          } catch (localErr) {
            const msg = (localErr as Error).message || "";
            if (/404|not found|does not exist|no include|empty/i.test(msg)) {
              source = `" No '${info.classInclude}' include exists yet for ${info.name}.\n`;
            } else {
              throw new vscode.FileSystemError(`Failed to read '${info.classInclude}' for ${info.name}: ${msg}`);
            }
          }
        }
      } else {
        source = await adt.readSource({ kind: info.kind, name: info.name, uri: info.adtUri });
      }
    } catch (err) {
      throw new vscode.FileSystemError(`Failed to open ${info.name}: ${(err as Error).message}`);
    }
    this.mtimes.set(uri.toString(), Date.now());
    return Buffer.from(source, "utf8");
  }

  async writeFile(uri: vscode.Uri, content: Uint8Array): Promise<void> {
    const info = parseObjectEditorUri(uri);
    const adt = this.pm.getService(info.projectId);
    if (!adt?.mcp.isConnected) {
      throw vscode.FileSystemError.Unavailable(`Project '${info.projectId}' is not logged on.`);
    }
    const source = Buffer.from(content).toString("utf8");
    let msg: string;
    if (info.kind === "CLAS" && info.classInclude && info.classInclude !== "main") {
      if (info.classInclude === "textelements") {
        msg = await adt.modifyTextElements("CLAS", info.name, source, info.packageName);
      } else {
        const mainSrc = await adt.readSource({ kind: "CLAS", name: info.name, uri: info.adtUri });
        msg = await adt.saveClassLocals(info.name, mainSrc, info.classInclude, source, info.packageName);
      }
    } else {
      msg = await adt.saveSource({ kind: info.kind, name: info.name, packageName: info.packageName, uri: info.adtUri }, source);
    }
    this.mtimes.set(uri.toString(), Date.now());
    this.onDidChangeFileEmitter.fire([{ type: vscode.FileChangeType.Changed, uri }]);
    vscode.window.setStatusBarMessage(`$(check) Saved ${info.name} to SAP${msg ? ` — ${msg.split("\n")[0].slice(0, 80)}` : ""}`, 5000);
  }

  delete(): void {
    throw vscode.FileSystemError.NoPermissions("Use right-click Delete in ABAPKIT ADT Project Explorer.");
  }

  rename(): void {
    throw vscode.FileSystemError.NoPermissions("Renaming is not supported on abapkit-adt:// URIs.");
  }

  invalidate(uri: vscode.Uri): void {
    this.mtimes.set(uri.toString(), Date.now());
    this.onDidChangeFileEmitter.fire([{ type: vscode.FileChangeType.Changed, uri }]);
  }
}
