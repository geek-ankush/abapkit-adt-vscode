# CLAUDE.md — ABAPKIT ADT for VS Code (`abapkit-adt-vscode`)

Eclipse ADT-style ABAP Project Explorer, `adt://` virtual editors, creation wizards, Service Binding editor, Transport Organizer, Inactive Objects, Data Preview, and language intelligence for VS Code. Connects to SAP via the local **`abapkit-mcp`** stdio MCP server.

## Quick Commands

```bash
npm install
npm run build      # compiles TypeScript -> dist/
npm test           # runs node:test suite (dist/test/unit.test.js)
npx --yes @vscode/vsce package --skip-license --allow-missing-repository
```

## Architecture
- `src/extension.ts` — command registration, providers, webview panels, Explorer/Transport/Inactive wiring
- `src/core/mcpClient.ts` — stdio JSON-RPC client spawning `abapkit-mcp`
- `src/core/adtService.ts` — high-level ADT wrapper (`parsePackageRows`, `parseTadirRows`, `parseSearchObjects`, CRUD, transports, packages, properties, `discoverObjectTypes`)
- `src/core/adtTaxonomy.ts` — Eclipse ADT object kind & category taxonomy
- `src/core/adtFileSystemProvider.ts` — virtual `abapkit-adt://` filesystem for ABAP/CDS/RAP editing
- `src/core/projectManager.ts`, `projectIdentity.ts` — multi-project manager (on-prem + Cloud, multiple clients per host, `SecretStorage` passwords)
- `src/core/serviceBindingUtil.ts` — `buildFeapPreviewUrl()` (exact Eclipse ADT `+20` cipher 7-field format) & `parseCdsAssociations()`
- `src/core/rapGeneratorPlan.ts` — RAP stack plan + `validateRapPlanOptions()`
- `src/core/webviewUtil.ts` — `cspMeta(nonce)`, `makeNonce()`, `escHtml()`
- `src/views/` — `projectExplorer.ts`, `transportsView.ts`, `inactiveObjectsView.ts`, `problemsView.ts`, `dataPreviewPanel.ts`, `serviceBindingEditor.ts`, `propertiesPanel.ts`
- `src/wizards/` — `adtTemplates.ts`, `connectionDialog.ts`, `newObjectWizard.ts`, `newPackageWizard.ts`, `objectGeneratorWizard.ts`, `otherObjectWizard.ts` (30+ categories / 100+ object types from Eclipse ADT 3.62.1)
- `src/providers/` — `diagnostics.ts`, `languageFeatures.ts`, `outlineProvider.ts`

## Rules
- Every `createWebviewPanel` **must** use `cspMeta(nonce)`, `<script nonce="...">`, `escHtml()`, `disposed` guards, and `onDidDispose(() => sub.dispose())`.
- Pure logic tested by `node --test` must live in `src/core/` without importing `vscode`.
- Keep `docs/**` excluded from `.vsix` via `.vscodeignore`.
- Never commit real SAP hostnames, usernames, passwords, or `.vsix` artifacts.
- See `AGENTS.md` and `docs/rea-reference/README.md` for deep Eclipse ADT protocol memory.
