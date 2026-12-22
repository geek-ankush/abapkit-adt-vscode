export * from "./projectIdentity";
import * as vscode from "vscode";
import { AdtService } from "./adtService";
import type { AbapProjectConfig } from "./projectIdentity";

export class ProjectManager {
  private readonly services = new Map<string, AdtService>();
  private activeProjectId: string | undefined;

  constructor(private readonly context: vscode.ExtensionContext) {}

  getProjects(): AbapProjectConfig[] {
    const raw = vscode.workspace.getConfiguration("abapkitAdt").get<AbapProjectConfig[]>("projects", []);
    return Array.isArray(raw) ? raw : [];
  }

  getProject(id: string): AbapProjectConfig | undefined {
    return this.getProjects().find((p) => p.id === id);
  }

  getActiveProjectId(): string | undefined {
    if (this.activeProjectId && this.isConnected(this.activeProjectId)) return this.activeProjectId;
    const connected = Array.from(this.services.entries()).find(([, s]) => s.mcp.isConnected);
    return connected?.[0];
  }

  setActiveProjectId(id: string): void {
    this.activeProjectId = id;
  }

  getService(id: string): AdtService | undefined {
    return this.services.get(id);
  }

  isConnected(id: string): boolean {
    return Boolean(this.services.get(id)?.mcp.isConnected);
  }

  async saveProject(project: AbapProjectConfig, password?: string): Promise<void> {
    const projects = this.getProjects();
    const idx = projects.findIndex((p) => p.id === project.id);
    const next = idx >= 0
      ? projects.map((p, i) => (i === idx ? project : p))
      : [...projects, project];
    await vscode.workspace.getConfiguration("abapkitAdt").update("projects", next, vscode.ConfigurationTarget.Global);
    if (password) {
      await this.context.secrets.store(`abapkitAdt.pwd.${project.id}`, password);
    }
  }

  async updateProject(id: string, updater: (p: AbapProjectConfig) => AbapProjectConfig): Promise<void> {
    const existing = this.getProject(id);
    if (!existing) return;
    await this.saveProject(updater(existing));
  }

  async getPassword(id: string): Promise<string> {
    return (await this.context.secrets.get(`abapkitAdt.pwd.${id}`)) || "";
  }

  async removeProject(id: string): Promise<void> {
    this.logoff(id);
    const next = this.getProjects().filter((p) => p.id !== id);
    await vscode.workspace.getConfiguration("abapkitAdt").update("projects", next, vscode.ConfigurationTarget.Global);
    await this.context.secrets.delete(`abapkitAdt.pwd.${id}`);
    if (this.activeProjectId === id) this.activeProjectId = undefined;
  }

  async logon(id: string, passwordOverride?: string): Promise<AdtService> {
    const project = this.getProject(id);
    if (!project) throw new Error(`Project '${id}' not found.`);
    const password = passwordOverride || (await this.getPassword(id));
    if (!password) throw new Error(`No saved password for ${project.name}.`);

    const cfg = vscode.workspace.getConfiguration("abapkitAdt");
    const svc = new AdtService();
    try {
      await svc.connect({
        nodePath: cfg.get<string>("nodePath", "node"),
        serverPath: cfg.get<string>("mcpServerPath", "C:\\Development\\abapkit-mcp\\dist\\src\\index.js"),
        sapUrl: project.sapUrl,
        sapClient: project.sapClient,
        sapSysnr: project.sapSysnr,
        sapUser: project.sapUser,
        sapPassword: password,
        tlsVerify: project.tlsVerify,
        atcVariant: project.atcVariant || "DEFAULT",
      });
    } catch (err) {
      svc.dispose();
      this.services.delete(id);
      throw err;
    }
    this.services.get(id)?.dispose();
    this.services.set(id, svc);
    if (passwordOverride) {
      await this.context.secrets.store(`abapkitAdt.pwd.${id}`, passwordOverride);
    }
    this.activeProjectId = id;
    return svc;
  }

  logoff(id: string): void {
    const svc = this.services.get(id);
    if (svc) {
      svc.dispose();
      this.services.delete(id);
    }
  }

  dispose(): void {
    for (const [, svc] of this.services) svc.dispose();
    this.services.clear();
  }
}
