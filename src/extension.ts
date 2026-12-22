import * as vscode from "vscode";
import type { AdtObjectItem } from "./core/adtService";
import { ADT_SCHEME, AdtFileSystemProvider, makeObjectEditorUri, parseObjectEditorUri, type ClassIncludeKind } from "./core/adtFileSystemProvider";
import type { AdtObjectKind } from "./core/adtTaxonomy";
import { ProjectManager } from "./core/projectManager";
import { ProjectExplorerProvider, type AdtTreeNode } from "./views/projectExplorer";
import { TransportsViewProvider, type TransportNode } from "./views/transportsView";
import { ProblemsViewProvider } from "./views/problemsView";
import { InactiveObjectsProvider } from "./views/inactiveObjectsView";
import { openDataPreviewPanel } from "./views/dataPreviewPanel";
import { openServiceBindingEditor } from "./views/serviceBindingEditor";
import { openPropertiesPanel } from "./views/propertiesPanel";
import { openNewPackageWizard } from "./wizards/newPackageWizard";
import { openOtherAbapObjectWizard } from "./wizards/otherObjectWizard";
import { cspMeta, makeNonce } from "./core/webviewUtil";
import { AdtDiagnosticsController } from "./providers/diagnostics";
import { AdtCodeActionProvider, AdtCompletionProvider, AdtDefinitionProvider, AdtFormattingProvider, AdtHoverProvider } from "./providers/languageFeatures";
import { AdtDocumentSymbolProvider } from "./providers/outlineProvider";
import { openProjectDialog } from "./wizards/connectionDialog";
import { openNewObjectWizard } from "./wizards/newObjectWizard";
import { openObjectGeneratorWizard } from "./wizards/objectGeneratorWizard";

let projectManager: ProjectManager | undefined;

export function activate(context: vscode.ExtensionContext): void {
  const pm = new ProjectManager(context);
  projectManager = pm;

  const fsProvider = new AdtFileSystemProvider(pm);
  const explorer = new ProjectExplorerProvider(pm);
  const transports = new TransportsViewProvider(pm);
  const inactive = new InactiveObjectsProvider(pm);
  const problems = new ProblemsViewProvider();
  const diagnostics = new AdtDiagnosticsController(pm);
  const abapSelector: vscode.DocumentSelector = [{ language: "abapkit-abap" }, { language: "abapkit-cds" }, { scheme: ADT_SCHEME }];

  const explorerView = vscode.window.createTreeView("abapkitAdt.explorer", {
    treeDataProvider: explorer,
    showCollapseAll: true,
  });

  const refreshAll = () => {
    explorer.refresh();
    transports.refresh();
    inactive.refresh();
  };

  context.subscriptions.push(
    vscode.workspace.registerFileSystemProvider(ADT_SCHEME, fsProvider, { isCaseSensitive: true }),
    explorerView,
    vscode.window.registerTreeDataProvider("abapkitAdt.transports", transports),
    vscode.window.registerTreeDataProvider("abapkitAdt.inactive", inactive),
    vscode.window.registerTreeDataProvider("abapkitAdt.problems", problems),
    diagnostics,
    // Phase A: Language Intelligence (Quick Fixes, F3 Navigation, F2 Hover, Completion, Formatting)
    vscode.languages.registerCodeActionsProvider(abapSelector, new AdtCodeActionProvider(), {
      providedCodeActionKinds: [vscode.CodeActionKind.QuickFix, vscode.CodeActionKind.Refactor],
    }),
    vscode.languages.registerDefinitionProvider(abapSelector, new AdtDefinitionProvider(pm)),
    vscode.languages.registerHoverProvider(abapSelector, new AdtHoverProvider(pm)),
    vscode.languages.registerCompletionItemProvider(abapSelector, new AdtCompletionProvider(pm), "~", ">", ".", "-"),
    vscode.languages.registerDocumentFormattingEditProvider(abapSelector, new AdtFormattingProvider(pm)),
    // Phase B: Outline / Breadcrumbs / Ctrl+Shift+O
    vscode.languages.registerDocumentSymbolProvider(abapSelector, new AdtDocumentSymbolProvider()),
    // Live syntax diagnostics on open & save
    vscode.workspace.onDidOpenTextDocument((doc) => { void diagnostics.checkDocument(doc); }),
    vscode.workspace.onDidCloseTextDocument((doc) => { diagnostics.clear(doc.uri); }),
    vscode.workspace.onDidSaveTextDocument((doc) => {
      void diagnostics.checkDocument(doc);
      inactive.refresh();
    }),
    // Link with Editor
    vscode.window.onDidChangeActiveTextEditor((ed) => {
      const uri = ed?.document.uri;
      if (!uri || uri.scheme !== ADT_SCHEME) return;
      const info = parseObjectEditorUri(uri);
      if (!info.projectId || !pm.isConnected(info.projectId)) return;
      const node = explorer.makeRevealNode(info.projectId, info.kind, info.name, info.packageName, info.adtUri);
      void Promise.resolve(explorerView.reveal(node, { select: true, focus: false, expand: true })).catch(() => undefined);
    }),
  );

  const resolveProjectId = (arg?: AdtTreeNode | vscode.Uri): string | undefined => {
    if (arg && "projectId" in arg && arg.projectId) return arg.projectId;
    if (arg instanceof vscode.Uri && arg.scheme === ADT_SCHEME) return parseObjectEditorUri(arg).projectId;
    const activeDoc = vscode.window.activeTextEditor?.document.uri;
    if (activeDoc?.scheme === ADT_SCHEME) return parseObjectEditorUri(activeDoc).projectId;
    return pm.getActiveProjectId();
  };

  const requireService = (arg?: AdtTreeNode | vscode.Uri) => {
    const projectId = resolveProjectId(arg);
    if (!projectId) {
      vscode.window.showWarningMessage("Add and log on to an ABAP Project first.");
      return null;
    }
    const adt = pm.getService(projectId);
    if (!adt?.mcp.isConnected) {
      vscode.window.showWarningMessage(`Project '${projectId}' is logged off. Click it to log on.`);
      return null;
    }
    pm.setActiveProjectId(projectId);
    return { projectId, adt };
  };

  const resolveObject = (arg?: AdtTreeNode | vscode.Uri): { projectId: string; item: AdtObjectItem } | null => {
    if (arg && "nodeType" in arg && arg.nodeType === "object") {
      return { projectId: arg.projectId, item: arg.item };
    }
    const uri = arg instanceof vscode.Uri ? arg : vscode.window.activeTextEditor?.document.uri;
    if (uri && uri.scheme === ADT_SCHEME) {
      const info = parseObjectEditorUri(uri);
      return {
        projectId: info.projectId,
        item: { name: info.name, kind: info.kind, rawType: info.kind, packageName: info.packageName, uri: info.adtUri, description: "" },
      };
    }
    return null;
  };

  const resolvePackage = (arg?: AdtTreeNode): string => {
    if (arg && "packageName" in arg) return arg.packageName;
    return "$TMP";
  };

  const registerNew = (cmd: string, kind: AdtObjectKind) =>
    vscode.commands.registerCommand(cmd, async (node?: AdtTreeNode) => {
      const ctx = requireService(node);
      if (!ctx) return;
      const refObj = node && node.nodeType === "object" ? node.item.name : undefined;
      const pkg = node && node.nodeType === "object" ? node.item.packageName : resolvePackage(node);
      await openNewObjectWizard(ctx.projectId, ctx.adt, { kind, packageName: pkg, referencedObject: refObj }, refreshAll);
    });

  context.subscriptions.push(
    vscode.commands.registerCommand("abapkitAdt.newAbapProject", () =>
      openProjectDialog(pm, { mode: "new", projectType: "onprem" }, refreshAll),
    ),
    vscode.commands.registerCommand("abapkitAdt.newAbapCloudProject", () =>
      openProjectDialog(pm, { mode: "new", projectType: "cloud" }, refreshAll),
    ),
    vscode.commands.registerCommand("abapkitAdt.editProject", async (node?: AdtTreeNode) => {
      const id = resolveProjectId(node);
      const existing = id ? pm.getProject(id) : undefined;
      if (!existing) return;
      await openProjectDialog(pm, { mode: "edit", existing }, refreshAll);
    }),
    vscode.commands.registerCommand("abapkitAdt.logonProject", async (node?: AdtTreeNode) => {
      const id = resolveProjectId(node);
      const proj = id ? pm.getProject(id) : undefined;
      if (!proj) return;
      try {
        await vscode.window.withProgress(
          { location: vscode.ProgressLocation.Notification, title: `Logging on to ${proj.name}...` },
          () => pm.logon(proj.id),
        );
        refreshAll();
      } catch (err) {
        const action = await vscode.window.showErrorMessage(`Logon failed for ${proj.name}: ${(err as Error).message}`, "Edit Project");
        if (action === "Edit Project") {
          await openProjectDialog(pm, { mode: "edit", existing: proj }, refreshAll);
        }
      }
    }),
    vscode.commands.registerCommand("abapkitAdt.logoffProject", (node?: AdtTreeNode) => {
      const id = resolveProjectId(node);
      if (!id) return;
      pm.logoff(id);
      refreshAll();
    }),
    vscode.commands.registerCommand("abapkitAdt.removeProject", async (node?: AdtTreeNode) => {
      const id = resolveProjectId(node);
      const proj = id ? pm.getProject(id) : undefined;
      if (!proj) return;
      const ok = await vscode.window.showWarningMessage(`Remove project '${proj.name}' from ABAPKIT ADT? (No SAP objects will be deleted.)`, { modal: true }, "Remove");
      if (ok !== "Remove") return;
      await pm.removeProject(proj.id);
      refreshAll();
    }),

    vscode.commands.registerCommand("abapkitAdt.refresh", refreshAll),
    vscode.commands.registerCommand("abapkitAdt.clearProblems", () => problems.clear()),

    vscode.commands.registerCommand("abapkitAdt.addFavoritePackage", async (node?: AdtTreeNode) => {
      const id = resolveProjectId(node);
      if (!id) return;
      const pkg = (await vscode.window.showInputBox({ prompt: "Add Favorite SAP Package", placeHolder: "e.g. Z_MY_PKG" }))?.trim().toUpperCase();
      if (!pkg) return;
      await pm.updateProject(id, (p) => ({
        ...p,
        favoritePackages: p.favoritePackages.includes(pkg) ? p.favoritePackages : [...p.favoritePackages, pkg],
      }));
      explorer.refresh();
    }),
    vscode.commands.registerCommand("abapkitAdt.removeFavoritePackage", async (node?: AdtTreeNode) => {
      if (!node || node.nodeType !== "package") return;
      await pm.updateProject(node.projectId, (p) => ({
        ...p,
        favoritePackages: p.favoritePackages.filter((x) => x.toUpperCase() !== node.packageName.toUpperCase()),
      }));
      explorer.refresh();
    }),
    vscode.commands.registerCommand("abapkitAdt.addLocalUser", async (node?: AdtTreeNode) => {
      const id = resolveProjectId(node);
      if (!id) return;
      const user = (await vscode.window.showInputBox({ prompt: "Add Local Objects ($TMP) of User", placeHolder: "e.g. S4ABAP82" }))?.trim().toUpperCase();
      if (!user) return;
      await pm.updateProject(id, (p) => ({
        ...p,
        favoriteLocalUsers: p.favoriteLocalUsers.map((u) => u.toUpperCase()).includes(user)
          ? p.favoriteLocalUsers
          : [...p.favoriteLocalUsers, user],
      }));
      explorer.refresh();
    }),
    vscode.commands.registerCommand("abapkitAdt.removeLocalUser", async (node?: AdtTreeNode) => {
      if (!node || node.nodeType !== "localUser") return;
      await pm.updateProject(node.projectId, (p) => ({
        ...p,
        favoriteLocalUsers: p.favoriteLocalUsers.filter((u) => u.toUpperCase() !== node.user.toUpperCase()),
      }));
      explorer.refresh();
    }),
    vscode.commands.registerCommand("abapkitAdt.addFavoriteObject", async (node?: AdtTreeNode) => {
      const resolved = resolveObject(node);
      if (!resolved) return;
      await pm.updateProject(resolved.projectId, (p) => ({
        ...p,
        favoriteObjects: p.favoriteObjects.some((o) => o.kind === resolved.item.kind && o.name.toUpperCase() === resolved.item.name.toUpperCase())
          ? p.favoriteObjects
          : [...p.favoriteObjects, resolved.item],
      }));
      explorer.refresh();
    }),
    vscode.commands.registerCommand("abapkitAdt.removeFavoriteObject", async (node?: AdtTreeNode) => {
      const resolved = resolveObject(node);
      if (!resolved) return;
      await pm.updateProject(resolved.projectId, (p) => ({
        ...p,
        favoriteObjects: p.favoriteObjects.filter(
          (o) => !(o.kind === resolved.item.kind && o.name.toUpperCase() === resolved.item.name.toUpperCase()),
        ),
      }));
      explorer.refresh();
    }),

    vscode.commands.registerCommand("abapkitAdt.searchObject", async (node?: AdtTreeNode) => {
      const ctx = requireService(node);
      if (!ctx) return;
      const query = (await vscode.window.showInputBox({ prompt: "Open ABAP Development Object", placeHolder: "e.g. ZCL_*, ZC_AK_*, MARA" }))?.trim();
      if (!query) return;
      const results = await ctx.adt.searchObjects(query, 80);
      if (!results.length) {
        vscode.window.showInformationMessage(`No ABAP objects found matching "${query}".`);
        return;
      }
      const picked = await vscode.window.showQuickPick(
        results.map((r) => ({ label: r.name, description: `${r.rawType || r.kind} · ${r.packageName}`, detail: r.description, item: r })),
        { placeHolder: `Select object (${results.length} found)` },
      );
      if (picked) {
        if (picked.item.kind === "SRVB") {
          await openServiceBindingEditor(ctx.adt, picked.item.name);
        } else {
          await vscode.commands.executeCommand("vscode.open", makeObjectEditorUri(ctx.projectId, picked.item.kind, picked.item.name, picked.item.packageName, picked.item.uri));
        }
      }
    }),
    vscode.commands.registerCommand("abapkitAdt.openObject", async (node?: AdtTreeNode) => {
      const resolved = resolveObject(node);
      if (!resolved) return;
      if (resolved.item.kind === "SRVB") {
        const ctx = requireService(node);
        if (!ctx) return;
        await openServiceBindingEditor(ctx.adt, resolved.item.name);
        return;
      }
      await vscode.commands.executeCommand("vscode.open", makeObjectEditorUri(resolved.projectId, resolved.item.kind, resolved.item.name, resolved.item.packageName, resolved.item.uri));
    }),
    vscode.commands.registerCommand("abapkitAdt.openServiceBindingEditor", async (node?: AdtTreeNode) => {
      const resolved = resolveObject(node);
      if (!resolved || resolved.item.kind !== "SRVB") return;
      const ctx = requireService(node);
      if (!ctx) return;
      await openServiceBindingEditor(ctx.adt, resolved.item.name);
    }),

    registerNew("abapkitAdt.newClass", "CLAS"),
    registerNew("abapkitAdt.newInterface", "INTF"),
    registerNew("abapkitAdt.newProgram", "PROG"),
    registerNew("abapkitAdt.newInclude", "INCL"),
    registerNew("abapkitAdt.newCds", "DDLS"),
    registerNew("abapkitAdt.newBdef", "BDEF"),
    registerNew("abapkitAdt.newDdlx", "DDLX"),
    registerNew("abapkitAdt.newDcl", "DCLS"),
    registerNew("abapkitAdt.newSrvd", "SRVD"),
    registerNew("abapkitAdt.newSrvb", "SRVB"),
    registerNew("abapkitAdt.newTable", "TABL"),
    registerNew("abapkitAdt.newStructure", "STRU"),
    registerNew("abapkitAdt.newDataElement", "DTEL"),
    registerNew("abapkitAdt.newDomain", "DOMA"),
    registerNew("abapkitAdt.newMessageClass", "MSAG"),

    // Phase A quick fix command: one-click ZBP_* creation directly from BDEF
    vscode.commands.registerCommand("abapkitAdt.quickCreateBehaviorPool", async (bdefUri: vscode.Uri, className: string, rootView: string) => {
      const ctx = requireService(bdefUri);
      if (!ctx) return;
      const info = parseObjectEditorUri(bdefUri);
      try {
        await ctx.adt.createObject({
          kind: "CLAS",
          name: className,
          description: `Behavior pool for ${rootView}`,
          packageName: info.packageName,
          source: `CLASS ${className.toLowerCase()} DEFINITION PUBLIC ABSTRACT FINAL FOR BEHAVIOR OF ${rootView.toLowerCase()}.\nENDCLASS.\n\nCLASS ${className.toLowerCase()} IMPLEMENTATION.\nENDCLASS.\n`,
        });
        refreshAll();
        await vscode.commands.executeCommand("vscode.open", makeObjectEditorUri(ctx.projectId, "CLAS", className, info.packageName));
        vscode.window.showInformationMessage(`Created Behavior Pool Class ${className}.`);
      } catch (err) {
        vscode.window.showErrorMessage(`Failed to create ${className}: ${(err as Error).message}`);
      }
    }),

    vscode.commands.registerCommand("abapkitAdt.generateArtifacts", async (node?: AdtTreeNode) => {
      const ctx = requireService(node);
      if (!ctx) return;
      const obj = node && node.nodeType === "object" ? node.item : undefined;
      const pkg = obj ? obj.packageName : resolvePackage(node);
      await openObjectGeneratorWizard(ctx.adt, { packageName: pkg, sourceObject: obj?.name }, refreshAll);
    }),

    vscode.commands.registerCommand("abapkitAdt.switchClassInclude", async (arg?: AdtTreeNode | vscode.Uri) => {
      const resolved = resolveObject(arg);
      if (!resolved || resolved.item.kind !== "CLAS") return;
      const picks: Array<{ label: string; description: string; includeKind: ClassIncludeKind }> = [
        { label: "Global Class", description: "Main class definition & implementation", includeKind: "main" },
        { label: "Class-Relevant Local Types", description: "definitions", includeKind: "definitions" },
        { label: "Local Types", description: "implementations (lcl_*)", includeKind: "implementations" },
        { label: "Test Classes", description: "testclasses (ABAP Unit)", includeKind: "testclasses" },
        { label: "Macros", description: "macros", includeKind: "macros" },
        { label: "Text Elements", description: "text symbols / texts", includeKind: "textelements" },
      ];
      const chosen = await vscode.window.showQuickPick(picks, { placeHolder: `Switch include for ${resolved.item.name}` });
      if (!chosen) return;
      await vscode.commands.executeCommand(
        "vscode.open",
        makeObjectEditorUri(resolved.projectId, "CLAS", resolved.item.name, resolved.item.packageName, resolved.item.uri, chosen.includeKind),
      );
    }),

    vscode.commands.registerCommand("abapkitAdt.runClass", async (arg?: AdtTreeNode | vscode.Uri) => {
      const resolved = resolveObject(arg);
      if (!resolved || resolved.item.kind !== "CLAS") return;
      const ctx = requireService(arg);
      if (!ctx) return;
      try {
        const out = await ctx.adt.runClass(resolved.item.name);
        const doc = await vscode.workspace.openTextDocument({ language: "text", content: `=== Console Output: ${resolved.item.name} ===\n\n${out}` });
        await vscode.window.showTextDocument(doc, { viewColumn: vscode.ViewColumn.Beside, preview: true });
      } catch (err) {
        vscode.window.showErrorMessage(`RunClass failed (${resolved.item.name}): ${(err as Error).message}`);
      }
    }),

    // Phase B: F1 ABAP Language Help
    vscode.commands.registerCommand("abapkitAdt.abapHelp", async () => {
      const ed = vscode.window.activeTextEditor;
      const word = ed ? ed.document.getText(ed.document.getWordRangeAtPosition(ed.selection.active) || ed.selection) : "";
      const kw = word.trim() || (await vscode.window.showInputBox({ prompt: "ABAP Language Help (F1)", placeHolder: "e.g. SELECT, LOOP, VALUE" }))?.trim();
      if (!kw) return;
      const ctx = requireService(ed?.document.uri);
      if (!ctx) return;
      try {
        const rawHtml = await ctx.adt.getAbapHelp(kw);
        const sanitized = rawHtml.replace(/<script[\s\S]*?<\/script>/gi, "");
        const nonce = makeNonce();
        const panel = vscode.window.createWebviewPanel("abapkitAdt.help", `ABAP Help: ${kw}`, vscode.ViewColumn.Beside, { enableScripts: false });
        panel.webview.html = /<head[^>]*>/i.test(sanitized)
          ? sanitized.replace(/<head[^>]*>/i, (m) => `${m}${cspMeta(nonce)}`)
          : `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8" />${cspMeta(nonce)}</head><body>${sanitized}</body></html>`;
      } catch (err) {
        vscode.window.showErrorMessage(`ABAP Help unavailable for '${kw}': ${(err as Error).message}`);
      }
    }),

    // Phase C: Data Preview (F8), ST22 Dumps, Breakpoints / Call Stack
    vscode.commands.registerCommand("abapkitAdt.dataPreview", async (arg?: AdtTreeNode | vscode.Uri) => {
      const resolved = resolveObject(arg);
      if (!resolved) return;
      const ctx = requireService(arg);
      if (!ctx) return;
      await openDataPreviewPanel(ctx.adt, resolved.item.name, resolved.item.kind === "DDLS");
    }),
    vscode.commands.registerCommand("abapkitAdt.showDumps", async (node?: AdtTreeNode) => {
      const ctx = requireService(node);
      if (!ctx) return;
      const out = await ctx.adt.getDumps(10);
      const doc = await vscode.workspace.openTextDocument({ language: "markdown", content: `# ST22 Short Dumps\n\n${out}\n` });
      await vscode.window.showTextDocument(doc, { preview: true });
    }),
    vscode.commands.registerCommand("abapkitAdt.setBreakpoint", async () => {
      const ed = vscode.window.activeTextEditor;
      if (!ed || ed.document.uri.scheme !== ADT_SCHEME) return;
      const ctx = requireService(ed.document.uri);
      if (!ctx) return;
      const info = parseObjectEditorUri(ed.document.uri);
      const line = ed.selection.active.line + 1;
      const out = await ctx.adt.setBreakpoint(`${info.adtUri}/source/main`, line);
      vscode.window.showInformationMessage(`Breakpoint set (${info.name}:${line}): ${out.split("\n")[0].slice(0, 100)}`);
    }),
    vscode.commands.registerCommand("abapkitAdt.listBreakpoints", async () => {
      const ctx = requireService();
      if (!ctx) return;
      const out = await ctx.adt.listBreakpoints();
      const doc = await vscode.workspace.openTextDocument({ language: "text", content: out });
      await vscode.window.showTextDocument(doc, { preview: true });
    }),
    vscode.commands.registerCommand("abapkitAdt.getCallStack", async () => {
      const ctx = requireService();
      if (!ctx) return;
      const out = await ctx.adt.getCallStack();
      const doc = await vscode.workspace.openTextDocument({ language: "text", content: out });
      await vscode.window.showTextDocument(doc, { preview: true });
    }),

    // Phase D: Activate All Inactive, Active vs Inactive Diff, Revision History, Dependencies
    vscode.commands.registerCommand("abapkitAdt.activateAll", async () => {
      const ctx = requireService();
      if (!ctx) return;
      const items = inactive.getCachedItems();
      if (!items.length) {
        vscode.window.showInformationMessage("No inactive objects to activate.");
        return;
      }
      const out = await ctx.adt.activateMany(items.map((i) => i.uri));
      vscode.window.showInformationMessage(`Activated ${items.length} object(s). ${out.split("\n")[0].slice(0, 80)}`);
      refreshAll();
    }),
    vscode.commands.registerCommand("abapkitAdt.compareActive", async (arg?: AdtTreeNode | vscode.Uri) => {
      const resolved = resolveObject(arg);
      if (!resolved) return;
      const ctx = requireService(arg);
      if (!ctx) return;
      const activeSrc = await ctx.adt.getActiveSource(resolved.item.uri);
      const leftDoc = await vscode.workspace.openTextDocument({ language: "abapkit-abap", content: activeSrc });
      const rightUri = makeObjectEditorUri(resolved.projectId, resolved.item.kind, resolved.item.name, resolved.item.packageName, resolved.item.uri);
      await vscode.commands.executeCommand("vscode.diff", leftDoc.uri, rightUri, `${resolved.item.name}: Active ↔ Current`);
    }),
    vscode.commands.registerCommand("abapkitAdt.revisions", async (arg?: AdtTreeNode | vscode.Uri) => {
      const resolved = resolveObject(arg);
      if (!resolved) return;
      const ctx = requireService(arg);
      if (!ctx) return;
      const out = await ctx.adt.getObjectRevisions(resolved.item.uri);
      const doc = await vscode.workspace.openTextDocument({ language: "xml", content: out });
      await vscode.window.showTextDocument(doc, { preview: true });
    }),
    vscode.commands.registerCommand("abapkitAdt.showDependencies", async (arg?: AdtTreeNode | vscode.Uri) => {
      const resolved = resolveObject(arg);
      if (!resolved) return;
      const ctx = requireService(arg);
      if (!ctx) return;
      const out = await ctx.adt.getDependencies(resolved.item.name, resolved.item.kind);
      const doc = await vscode.workspace.openTextDocument({ language: "markdown", content: `# Dependencies: ${resolved.item.name}\n\n\`\`\`\n${out}\n\`\`\`\n` });
      await vscode.window.showTextDocument(doc, { preview: true });
    }),

    vscode.commands.registerCommand("abapkitAdt.checkSyntax", async (arg?: AdtTreeNode | vscode.Uri) => {
      const resolved = resolveObject(arg);
      if (!resolved) return;
      const ctx = requireService(arg);
      if (!ctx) return;
      const out = await ctx.adt.checkSyntax(resolved.item.uri);
      const targetUri = makeObjectEditorUri(resolved.projectId, resolved.item.kind, resolved.item.name, resolved.item.packageName, resolved.item.uri);
      problems.setFindingsForObject(resolved.item.name, "Syntax", out, targetUri);
      const doc = vscode.workspace.textDocuments.find((d) => d.uri.toString() === targetUri.toString());
      if (doc) void diagnostics.checkDocument(doc);
      vscode.window.showInformationMessage(`Syntax Check (${resolved.item.name}): ${out.split("\n")[0].slice(0, 140)}`);
    }),
    vscode.commands.registerCommand("abapkitAdt.activate", async (arg?: AdtTreeNode | vscode.Uri) => {
      const resolved = resolveObject(arg);
      if (!resolved) return;
      const ctx = requireService(arg);
      if (!ctx) return;
      try {
        const out = await ctx.adt.activate(resolved.item.uri);
        vscode.window.showInformationMessage(`Activated ${resolved.item.name}${out ? `: ${out.split("\n")[0].slice(0, 120)}` : ""}`);
        fsProvider.invalidate(makeObjectEditorUri(resolved.projectId, resolved.item.kind, resolved.item.name, resolved.item.packageName, resolved.item.uri));
        inactive.refresh();
      } catch (err) {
        vscode.window.showErrorMessage(`Activation failed (${resolved.item.name}): ${(err as Error).message}`);
      }
    }),
    vscode.commands.registerCommand("abapkitAdt.runAtc", async (arg?: AdtTreeNode | vscode.Uri) => {
      const resolved = resolveObject(arg);
      if (!resolved) return;
      const ctx = requireService(arg);
      if (!ctx) return;
      const variant = pm.getProject(resolved.projectId)?.atcVariant || "DEFAULT";
      const out = await ctx.adt.runAtc(resolved.item.uri, variant);
      problems.setFindingsForObject(resolved.item.name, "ATC", out, makeObjectEditorUri(resolved.projectId, resolved.item.kind, resolved.item.name, resolved.item.packageName, resolved.item.uri));
      vscode.window.showInformationMessage(`ATC Check (${resolved.item.name}): results updated in ABAP Problems & ATC view.`);
    }),
    vscode.commands.registerCommand("abapkitAdt.runUnitTests", async (arg?: AdtTreeNode | vscode.Uri) => {
      const resolved = resolveObject(arg);
      if (!resolved) return;
      const ctx = requireService(arg);
      if (!ctx) return;
      const out = await ctx.adt.runUnitTests(resolved.item.uri);
      problems.setFindingsForObject(resolved.item.name, "UnitTest", out, makeObjectEditorUri(resolved.projectId, resolved.item.kind, resolved.item.name, resolved.item.packageName, resolved.item.uri));
      vscode.window.showInformationMessage(`Unit Tests (${resolved.item.name}): results updated in ABAP Problems & ATC view.`);
    }),
    vscode.commands.registerCommand("abapkitAdt.whereUsed", async (arg?: AdtTreeNode | vscode.Uri) => {
      const resolved = resolveObject(arg);
      if (!resolved) return;
      const ctx = requireService(arg);
      if (!ctx) return;
      try {
        const out = await ctx.adt.whereUsed(resolved.item.name, resolved.item.kind);
        const doc = await vscode.workspace.openTextDocument({ language: "markdown", content: `# Where-Used: ${resolved.item.name}\n\n\`\`\`\n${out}\n\`\`\`\n` });
        await vscode.window.showTextDocument(doc, { preview: true });
      } catch (err) {
        vscode.window.showErrorMessage(`Where-Used failed (${resolved.item.name}): ${(err as Error).message}`);
      }
    }),
    vscode.commands.registerCommand("abapkitAdt.publishSrvb", async (node?: AdtTreeNode) => {
      const resolved = resolveObject(node);
      if (!resolved) return;
      const ctx = requireService(node);
      if (!ctx) return;
      try {
        const out = await ctx.adt.publishServiceBinding(resolved.item.name);
        vscode.window.showInformationMessage(`Published ${resolved.item.name}: ${out.split("\n")[0].slice(0, 120)}`);
      } catch (err) {
        vscode.window.showErrorMessage(`Publish failed (${resolved.item.name}): ${(err as Error).message}`);
      }
    }),
    vscode.commands.registerCommand("abapkitAdt.unpublishSrvb", async (node?: AdtTreeNode) => {
      const resolved = resolveObject(node);
      if (!resolved) return;
      const ctx = requireService(node);
      if (!ctx) return;
      try {
        const out = await ctx.adt.unpublishServiceBinding(resolved.item.name);
        vscode.window.showInformationMessage(`Unpublished ${resolved.item.name}: ${out.split("\n")[0].slice(0, 120)}`);
      } catch (err) {
        vscode.window.showErrorMessage(`Unpublish failed (${resolved.item.name}): ${(err as Error).message}`);
      }
    }),
    vscode.commands.registerCommand("abapkitAdt.testSrvb", async (node?: AdtTreeNode) => {
      const resolved = resolveObject(node);
      if (!resolved) return;
      const ctx = requireService(node);
      if (!ctx) return;
      try {
        const out = await ctx.adt.testServiceBinding(resolved.item.name);
        const doc = await vscode.workspace.openTextDocument({ language: "json", content: out });
        await vscode.window.showTextDocument(doc, { preview: true });
      } catch (err) {
        vscode.window.showErrorMessage(`Test Service Binding failed (${resolved.item.name}): ${(err as Error).message}`);
      }
    }),
    vscode.commands.registerCommand("abapkitAdt.deleteObject", async (node?: AdtTreeNode) => {
      const resolved = resolveObject(node);
      if (!resolved) return;
      const ctx = requireService(node);
      if (!ctx) return;
      const ok = await vscode.window.showWarningMessage(
        `Delete ${resolved.item.kind} ${resolved.item.name} from SAP (${resolved.item.packageName})?`,
        { modal: true },
        "Delete",
      );
      if (ok !== "Delete") return;
      try {
        await ctx.adt.deleteObject(resolved.item);
        vscode.window.showInformationMessage(`Deleted ${resolved.item.name}.`);
        refreshAll();
      } catch (err) {
        vscode.window.showErrorMessage(`Delete failed (${resolved.item.name}): ${(err as Error).message}`);
      }
    }),
    vscode.commands.registerCommand("abapkitAdt.otherAbapObject", async (node?: AdtTreeNode) => {
      const ctx = requireService(node);
      if (!ctx) return;
      const proj = pm.getProject(ctx.projectId);
      const refObj = node && node.nodeType === "object" ? node.item.name : undefined;
      const pkg = node && node.nodeType === "object" ? node.item.packageName : resolvePackage(node);
      await openOtherAbapObjectWizard(proj?.name || ctx.projectId, ctx.adt, async (action) => {
        if (action.type === "kind") {
          await openNewObjectWizard(ctx.projectId, ctx.adt, { kind: action.kind, packageName: pkg, referencedObject: refObj }, refreshAll);
        } else if (action.type === "package") {
          const superPkg = pkg && pkg !== "$TMP" ? pkg : undefined;
          await openNewPackageWizard(ctx.adt, { superPackage: superPkg }, refreshAll);
        } else if (action.type === "transport") {
          await vscode.commands.executeCommand("abapkitAdt.createTransport");
        } else if (action.type === "generator") {
          await openObjectGeneratorWizard(ctx.adt, { packageName: pkg, sourceObject: refObj }, refreshAll);
        }
      });
    }),
    vscode.commands.registerCommand("abapkitAdt.newPackage", async (node?: AdtTreeNode) => {
      const ctx = requireService(node);
      if (!ctx) return;
      const superPackage = node && "packageName" in node && node.packageName !== "$TMP" ? node.packageName : undefined;
      await openNewPackageWizard(ctx.adt, { superPackage }, refreshAll);
    }),
    vscode.commands.registerCommand("abapkitAdt.showPackageInfo", async (node?: AdtTreeNode) => {
      const ctx = requireService(node);
      if (!ctx) return;
      let pkg = node && "packageName" in node ? node.packageName : undefined;
      if (!pkg) {
        pkg = (await vscode.window.showInputBox({ prompt: "Display Package Info", placeHolder: "e.g. $TMP or ZMY_PKG" }))?.trim().toUpperCase();
      }
      if (!pkg) return;
      await openPropertiesPanel(ctx.adt, `Package: ${pkg}`, { packageName: pkg });
    }),
    vscode.commands.registerCommand("abapkitAdt.showProperties", async (arg?: AdtTreeNode | vscode.Uri) => {
      if (arg && "nodeType" in arg && arg.nodeType === "package") {
        const ctx = requireService(arg);
        if (!ctx) return;
        await openPropertiesPanel(ctx.adt, `Package: ${arg.packageName}`, { packageName: arg.packageName });
        return;
      }
      const resolved = resolveObject(arg);
      if (!resolved) return;
      const ctx = requireService(arg);
      if (!ctx) return;
      await openPropertiesPanel(ctx.adt, `Properties: ${resolved.item.name}`, {
        uri: resolved.item.uri,
        kind: resolved.item.kind,
        name: resolved.item.name,
      });
    }),
    vscode.commands.registerCommand("abapkitAdt.addThisFavoritePackage", async (node?: AdtTreeNode) => {
      if (!node || !("packageName" in node) || !node.packageName) return;
      const pkg = node.packageName.toUpperCase();
      const ctx = requireService(node);
      if (!ctx) return;
      await pm.updateProject(ctx.projectId, (p) => ({
        ...p,
        favoritePackages: p.favoritePackages.includes(pkg) ? p.favoritePackages : [...p.favoritePackages, pkg],
      }));
      explorer.refresh();
      vscode.window.showInformationMessage(`Added ${pkg} to Favorite Packages.`);
    }),
    vscode.commands.registerCommand("abapkitAdt.createTransport", async () => {
      const ctx = requireService();
      if (!ctx) return;
      const desc = (await vscode.window.showInputBox({
        prompt: "New Transport Request — Description",
        placeHolder: "e.g. RAP Sales Order Report changes",
      }))?.trim();
      if (!desc) return;
      const reqPick = await vscode.window.showQuickPick(
        [
          { label: "Workbench Request (K)", value: "K" as const },
          { label: "Customizing Request (W)", value: "W" as const },
        ],
        { placeHolder: "Select request type" },
      );
      if (!reqPick) return;
      const pkg = (await vscode.window.showInputBox({
        prompt: "Package (optional)",
        value: "$TMP",
      }))?.trim().toUpperCase() || "$TMP";
      try {
        const res = await ctx.adt.createTransport(desc, pkg, reqPick.value);
        vscode.window.showInformationMessage(res);
        transports.refresh();
      } catch (err) {
        vscode.window.showErrorMessage(`Create Transport failed: ${(err as Error).message}`);
      }
    }),
    vscode.commands.registerCommand("abapkitAdt.releaseTransport", async (tr?: TransportNode) => {
      if (!tr?.number || !tr.projectId) return;
      const svc = pm.getService(tr.projectId);
      if (!svc) return;
      const ok = await vscode.window.showWarningMessage(
        `Release transport ${tr.number} (${tr.description || "no description"})?`,
        { modal: true },
        "Release",
      );
      if (ok !== "Release") return;
      try {
        const res = await svc.releaseTransport(tr.number);
        vscode.window.showInformationMessage(res);
        transports.refresh();
      } catch (err) {
        vscode.window.showErrorMessage(`Release Transport failed (${tr.number}): ${(err as Error).message}`);
      }
    }),
    vscode.commands.registerCommand("abapkitAdt.deleteTransport", async (tr?: TransportNode) => {
      if (!tr?.number || !tr.projectId) return;
      const svc = pm.getService(tr.projectId);
      if (!svc) return;
      const ok = await vscode.window.showWarningMessage(
        `Delete transport ${tr.number}? This cannot be undone.`,
        { modal: true },
        "Delete",
      );
      if (ok !== "Delete") return;
      try {
        const res = await svc.deleteTransport(tr.number);
        if (svc.defaultTransport === tr.number) svc.defaultTransport = "";
        vscode.window.showInformationMessage(res);
        transports.refresh();
      } catch (err) {
        vscode.window.showErrorMessage(`Delete Transport failed (${tr.number}): ${(err as Error).message}`);
      }
    }),
    vscode.commands.registerCommand("abapkitAdt.copyTransportNumber", async (tr?: TransportNode) => {
      if (!tr?.number) return;
      await vscode.env.clipboard.writeText(tr.number);
      vscode.window.showInformationMessage(`Copied ${tr.number} to clipboard.`);
    }),
    vscode.commands.registerCommand("abapkitAdt.clearDefaultTransport", (tr?: TransportNode) => {
      if (!tr?.projectId) return;
      const svc = pm.getService(tr.projectId);
      if (!svc) return;
      svc.defaultTransport = "";
      refreshAll();
      vscode.window.showInformationMessage("Cleared default transport.");
    }),
    vscode.commands.registerCommand("abapkitAdt.setDefaultTransport", (tr?: TransportNode) => {
      if (!tr?.number || !tr.projectId) return;
      const svc = pm.getService(tr.projectId);
      if (!svc) return;
      svc.defaultTransport = tr.number;
      refreshAll();
      vscode.window.showInformationMessage(`Default transport set to ${tr.number}.`);
    }),
    vscode.commands.registerCommand("abapkitAdt.sendToAi", async (node?: AdtTreeNode) => {
      const resolved = resolveObject(node);
      if (!resolved) return;
      await vscode.env.clipboard.writeText(`${resolved.item.kind} ${resolved.item.name} (${resolved.item.packageName}, ${resolved.item.uri})`);
      const cmds = await vscode.commands.getCommands(true);
      if (cmds.includes("abapkit.openChat")) {
        await vscode.commands.executeCommand("abapkit.openChat");
        vscode.window.showInformationMessage(`Copied ${resolved.item.name} context to clipboard and opened ABAPKIT AI.`);
      } else {
        vscode.window.showInformationMessage(`Copied ${resolved.item.name} context to clipboard.`);
      }
    }),
  );
}

export function deactivate(): void {
  projectManager?.dispose();
  projectManager = undefined;
}
