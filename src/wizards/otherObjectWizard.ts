import * as vscode from "vscode";
import type { AdtObjectKind } from "../core/adtTaxonomy";
import type { AdtService } from "../core/adtService";
import { cspMeta, escHtml, makeNonce } from "../core/webviewUtil";

export type RepoObjectAction =
  | { type: "kind"; kind: AdtObjectKind }
  | { type: "package" }
  | { type: "transport" }
  | { type: "generator" }
  | { type: "generic"; code: string; filterHint?: string };

export interface RepoObjectEntry {
  label: string;
  code: string;
  description: string;
  action: RepoObjectAction;
}

export interface RepoObjectCategory {
  id: string;
  label: string;
  items: RepoObjectEntry[];
}

const g = (code: string, filterHint?: string): RepoObjectAction => ({ type: "generic", code, filterHint });

/**
 * Complete Eclipse ADT 3.62.1 "New ABAP Repository Object" catalog
 * extracted directly from installed com.sap.adt.*.jar plugins (30+ categories, 100+ object types).
 */
export const REPO_OBJECT_CATALOG: RepoObjectCategory[] = [
  {
    id: "atc",
    label: "ABAP Test Cockpit",
    items: [
      { label: "ATC Check", code: "CHKO", description: "ATC check object", action: g("CHKO", "atc") },
      { label: "ATC Check Category", code: "CHKC", description: "ATC check category", action: g("CHKC", "atc") },
      { label: "ATC Check Variant", code: "CHKV", description: "ATC check variant", action: g("CHKV", "atc") },
    ],
  },
  {
    id: "apim",
    label: "API Management",
    items: [
      { label: "API Package", code: "SOD1", description: "API management package", action: g("SOD1", "api") },
      { label: "API Package Assignment", code: "SOD2", description: "API package assignment", action: g("SOD2", "api") },
    ],
  },
  {
    id: "aif",
    label: "Application Interface Framework",
    items: [
      { label: "Application Interface", code: "AIFI", description: "AIF application interface", action: g("AIFI", "aif") },
      { label: "Deployment Scenario", code: "AIFD", description: "AIF deployment scenario", action: g("AIFD", "aif") },
      { label: "Namespace", code: "AIFN", description: "AIF namespace", action: g("AIFN", "aif") },
      { label: "Recipient", code: "AIFR", description: "AIF recipient", action: g("AIFR", "aif") },
    ],
  },
  {
    id: "jobs",
    label: "Application Jobs",
    items: [
      { label: "Application Job Catalog Entry", code: "SAJC", description: "Job catalog entry", action: g("SAJC", "job") },
      { label: "Application Job Template", code: "SAJT", description: "Job template", action: g("SAJT", "job") },
    ],
  },
  {
    id: "auth",
    label: "Authorizations & IAM",
    items: [
      { label: "Authorization Default Variant", code: "SUSH", description: "Authorization default values", action: g("SUSH", "auth") },
      { label: "Authorization Field", code: "AUTH", description: "Authorization field", action: g("AUTH", "auth") },
      { label: "Authorization Object", code: "SUSO", description: "Authorization object", action: g("SUSO", "auth") },
      { label: "Transaction", code: "TRAN", description: "Transaction code (SE93)", action: g("TRAN", "tran") },
    ],
  },
  {
    id: "bopf",
    label: "BOPF Business Objects",
    items: [
      { label: "Business Object", code: "BOPF", description: "BOPF business object", action: g("BOPF", "bopf") },
      { label: "Extensible Business Object", code: "BOPX", description: "Extensible BOPF business object", action: g("BOPX", "bopf") },
    ],
  },
  {
    id: "bcm",
    label: "Business Configuration Management",
    items: [
      { label: "Business Configuration Maintenance Object", code: "SMBC", description: "MBC maintenance object", action: g("SMBC", "bc") },
      { label: "Business Configuration Set", code: "SCP1", description: "BC set", action: g("SCP1", "bc") },
    ],
  },
  {
    id: "bsrv",
    label: "Business Services",
    items: [
      { label: "Event Binding", code: "EVTB", description: "SAP Event Binding", action: g("EVTB", "event") },
      { label: "Event Consumption Model", code: "EVCM", description: "Event consumption model", action: g("EVCM", "event") },
      { label: "Event Object", code: "EVTO", description: "Event object", action: g("EVTO", "event") },
      { label: "Service Binding", code: "SRVB/SVB", description: "Bind a service definition to OData V4 UI / Web API", action: { type: "kind", kind: "SRVB" } },
      { label: "Service Consumption Model", code: "SRVC", description: "Consume external OData/SOAP/RFC service", action: g("SRVC", "service") },
      { label: "Service Definition", code: "SRVD/SRV", description: "Define exposed CDS entities for a service", action: { type: "kind", kind: "SRVD" } },
      { label: "SOAP Provider Model", code: "SOAP", description: "SOAP provider model", action: g("SOAP", "soap") },
    ],
  },
  {
    id: "chdo",
    label: "Change Document Management",
    items: [
      { label: "Change Document Object", code: "CHDO", description: "Change document object (SCDO)", action: g("CHDO", "chdo") },
    ],
  },
  {
    id: "ccom",
    label: "Cloud Communication Management",
    items: [
      { label: "Communication Scenario", code: "SCO1", description: "Cloud communication scenario", action: g("SCO1", "comm") },
      { label: "Outbound Service", code: "SCO3", description: "Outbound communication service", action: g("SCO3", "comm") },
    ],
  },
  {
    id: "ciam",
    label: "Cloud Identity and Access Management",
    items: [
      { label: "Business Catalog", code: "SIA1", description: "IAM business catalog", action: g("SIA1", "iam") },
      { label: "Business Catalog IAM App Assignment", code: "SIA7", description: "Assign IAM app to business catalog", action: g("SIA7", "iam") },
      { label: "Business Role Template", code: "SIA8", description: "IAM business role template", action: g("SIA8", "iam") },
      { label: "Business Role Template Catalog Assignment", code: "SIA9", description: "Assign catalog to role template", action: g("SIA9", "iam") },
      { label: "IAM App", code: "SIA6", description: "IAM app", action: g("SIA6", "iam") },
      { label: "Restriction Field", code: "SIA5", description: "IAM restriction field", action: g("SIA5", "iam") },
      { label: "Restriction Type", code: "SIA2", description: "IAM restriction type", action: g("SIA2", "iam") },
    ],
  },
  {
    id: "cc",
    label: "Code Composer",
    items: [
      { label: "Code Composer Template", code: "CMPT", description: "Code composer template", action: g("CMPT", "composer") },
    ],
  },
  {
    id: "conn",
    label: "Connectivity",
    items: [
      { label: "ABAP Messaging Channel Application", code: "SAMC", description: "AMC application", action: g("SAMC", "amc") },
      { label: "ABAP Push Channel Application", code: "SAPC", description: "APC WebSocket application", action: g("SAPC", "apc") },
      { label: "HTTP Service", code: "UCON/HTTP", description: "ICF / ABAP HTTP service", action: g("UCON", "http") },
    ],
  },
  {
    id: "cds",
    label: "Core Data Services",
    items: [
      { label: "Access Control", code: "DCLS/DL", description: "CDS Data Control Language (DCL) role", action: { type: "kind", kind: "DCLS" } },
      { label: "Annotation Definition", code: "DDLA/DA", description: "CDS custom annotation definition", action: g("DDLA", "ddla") },
      { label: "Aspect", code: "DDSA", description: "CDS aspect", action: g("DDSA", "aspect") },
      { label: "Behavior Definition", code: "BDEF/BDO", description: "RAP behavior definition (managed / unmanaged / projection)", action: { type: "kind", kind: "BDEF" } },
      { label: "Data Definition", code: "DDLS/DF", description: "ABAP CDS view entity / projection / abstract entity", action: { type: "kind", kind: "DDLS" } },
      { label: "Dynamic Cache", code: "DCHC", description: "CDS dynamic cache", action: g("DCHC", "cache") },
      { label: "Entity Buffer", code: "DBUF", description: "CDS entity buffer", action: g("DBUF", "buffer") },
      { label: "Entity Index", code: "DIND", description: "CDS entity index", action: g("DIND", "index") },
      { label: "Logical External Schema", code: "LES", description: "CDS logical external schema", action: g("LES", "schema") },
      { label: "Metadata Extension", code: "DDLX/EX", description: "CDS metadata extension for UI annotations", action: { type: "kind", kind: "DDLX" } },
      { label: "Scalar Function Definition", code: "DSFD", description: "CDS scalar function definition", action: g("DSFD", "scalar") },
      { label: "Scalar Function Implementation Ref.", code: "DSFI", description: "CDS scalar function implementation reference", action: g("DSFI", "scalar") },
      { label: "Static Cache", code: "SCHC", description: "CDS static cache", action: g("SCHC", "cache") },
      { label: "CDS Type", code: "DTYP", description: "CDS simple/enumerated type", action: g("DTYP", "type") },
    ],
  },
  {
    id: "ddic",
    label: "Dictionary",
    items: [
      { label: "ABAP Type Group", code: "TYPE", description: "ABAP type pool", action: g("TYPE", "typegroup") },
      { label: "Data Element", code: "DTEL/DE", description: "Semantic dictionary data element", action: { type: "kind", kind: "DTEL" } },
      { label: "Database Procedure Proxy", code: "AMDP", description: "Database procedure proxy", action: g("AMDP", "proc") },
      { label: "Database Table", code: "TABL/DT", description: "Transparent database table", action: { type: "kind", kind: "TABL" } },
      { label: "Dependency Rule", code: "DRUL", description: "DDIC dependency rule", action: g("DRUL", "rule") },
      { label: "Dictionary View", code: "VIEW", description: "Classic DDIC view", action: g("VIEW", "view") },
      { label: "Domain", code: "DOMA/DD", description: "Technical dictionary domain", action: { type: "kind", kind: "DOMA" } },
      { label: "Extension Index", code: "XINX", description: "Database extension index", action: g("XINX", "index") },
      { label: "Lock Object", code: "ENQU", description: "Enqueue lock object", action: g("ENQU", "lock") },
      { label: "Structure", code: "TABL/DS", description: "Dictionary structure definition", action: { type: "kind", kind: "STRU" } },
      { label: "Table Index", code: "INDX", description: "Secondary database table index", action: g("INDX", "index") },
      { label: "Table Type", code: "TTYP/DA", description: "Dictionary table type", action: g("TTYP", "tabletype") },
    ],
  },
  {
    id: "enh",
    label: "Enhancement",
    items: [
      { label: "ABAP Enhancement Implementation", code: "ENHO", description: "Source code enhancement implementation", action: g("ENHO", "enho") },
      { label: "BAdI Enhancement Implementation", code: "ENHO/B", description: "BAdI enhancement implementation", action: g("ENHO/B", "badi") },
      { label: "BAdI Enhancement Spot", code: "ENHS", description: "BAdI enhancement spot", action: g("ENHS", "badi") },
    ],
  },
  {
    id: "ext",
    label: "Extensibility",
    items: [
      { label: "Predefined Field Enabling", code: "PCFN", description: "Extensibility predefined field enabling", action: g("PCFN", "extens") },
    ],
  },
  {
    id: "fiori",
    label: "Fiori User Interface",
    items: [
      { label: "Launchpad App Descriptor Item", code: "UIAD", description: "Fiori launchpad app descriptor item", action: g("UIAD", "launchpad") },
      { label: "Launchpad Page Template", code: "UIPG", description: "Fiori launchpad page template", action: g("UIPG", "launchpad") },
      { label: "Launchpad Space Template", code: "UIST", description: "Fiori launchpad space template", action: g("UIST", "launchpad") },
    ],
  },
  {
    id: "forms",
    label: "Form Objects",
    items: [
      { label: "Form", code: "SFPF", description: "Adobe / SAP form object", action: g("SFPF", "form") },
    ],
  },
  {
    id: "hdi",
    label: "HDI Namespace",
    items: [
      { label: "HDI Namespace", code: "NHIN", description: "HANA Deployment Infrastructure namespace", action: g("NHIN", "hdi") },
    ],
  },
  {
    id: "islm",
    label: "Intelligent Scenario Lifecycle Management",
    items: [
      { label: "Intelligent Scenario", code: "INTS", description: "ISLM scenario", action: g("INTS", "islm") },
      { label: "Intelligent Scenario Model", code: "INTM", description: "ISLM scenario model", action: g("INTM", "islm") },
    ],
  },
  {
    id: "notes",
    label: "Notes For Application Object",
    items: [
      { label: "Note Type", code: "NTTY", description: "Application object note type", action: g("NTTY", "note") },
      { label: "Note Type Assignment", code: "NTTA", description: "Note type assignment", action: g("NTTA", "note") },
    ],
  },
  {
    id: "nrob",
    label: "Number Range Management",
    items: [
      { label: "Number Range Object", code: "NROB", description: "Number range object (SNRO)", action: g("NROB", "numberrange") },
    ],
  },
  {
    id: "package",
    label: "Package",
    items: [
      { label: "ABAP Package", code: "DEVC/K", description: "Local ($*) or transportable ABAP package", action: { type: "package" } },
      { label: "Package Interface", code: "PINF", description: "Package interface", action: g("PINF", "package") },
    ],
  },
  {
    id: "rap",
    label: "RAP Generator",
    items: [
      { label: "Generate ABAP Repository Objects...", code: "GEN", description: "Full RAP stack generator (CDS, BDEF, Pool, SRVD, SRVB)", action: { type: "generator" } },
    ],
  },
  {
    id: "sot",
    label: "SAP Object Type Management",
    items: [
      { label: "SAP Object Node Type", code: "RONT", description: "SAP object node type", action: g("RONT", "objecttype") },
      { label: "SAP Object Type", code: "ROBJ", description: "SAP object type", action: g("ROBJ", "objecttype") },
    ],
  },
  {
    id: "schema",
    label: "Schema Definition",
    items: [
      { label: "Logical Database Schema", code: "AMSD", description: "Logical database schema", action: g("AMSD", "schema") },
    ],
  },
  {
    id: "param",
    label: "SET/GET Parameters",
    items: [
      { label: "SET/GET Parameter", code: "PARA", description: "SAP memory SET/GET parameter ID", action: g("PARA", "parameter") },
    ],
  },
  {
    id: "sit",
    label: "Situation Handling",
    items: [
      { label: "Situation Object", code: "SITO", description: "Situation handling object", action: g("SITO", "situation") },
    ],
  },
  {
    id: "scl",
    label: "Source Code Library",
    items: [
      { label: "ABAP Class", code: "CLAS/OC", description: "ABAP global class (standard / test / behavior pool)", action: { type: "kind", kind: "CLAS" } },
      { label: "ABAP Enum Class", code: "CLAS/ENUM", description: "ABAP enumeration class", action: { type: "kind", kind: "CLAS" } },
      { label: "ABAP Function Group", code: "FUGR/F", description: "Function group container", action: { type: "kind", kind: "FUGR" } },
      { label: "ABAP Function Group Include", code: "FUGR/I", description: "Function group include", action: g("FUGR/I", "function") },
      { label: "ABAP Function Module", code: "FUGR/FF", description: "Function module", action: g("FUGR/FF", "function") },
      { label: "ABAP Include", code: "PROG/I", description: "ABAP include program", action: { type: "kind", kind: "INCL" } },
      { label: "ABAP Interface", code: "INTF/OI", description: "ABAP global interface", action: { type: "kind", kind: "INTF" } },
      { label: "ABAP Program", code: "PROG/P", description: "ABAP executable report program", action: { type: "kind", kind: "PROG" } },
    ],
  },
  {
    id: "sfw",
    label: "Switch Framework",
    items: [
      { label: "Feature Toggle", code: "FTGL", description: "Switch framework feature toggle", action: g("FTGL", "featuretoggle") },
    ],
  },
  {
    id: "texts",
    label: "Texts",
    items: [
      { label: "Knowledge Transfer Document", code: "SKTD", description: "KTD documentation object", action: g("SKTD", "ktd") },
      { label: "Message Class", code: "MSAG/N", description: "ABAP message class (T100)", action: { type: "kind", kind: "MSAG" } },
    ],
  },
  {
    id: "xslt",
    label: "Transformation",
    items: [
      { label: "Transformation", code: "XSLT", description: "XSLT / Simple Transformation", action: g("XSLT", "transformation") },
    ],
  },
  {
    id: "tm",
    label: "Transport Management",
    items: [
      { label: "Transport Request", code: "TR", description: "Create a Workbench (K) or Customizing (W) transport request", action: { type: "transport" } },
    ],
  },
  {
    id: "others",
    label: "Others",
    items: [
      { label: "ABAP Daemon", code: "ABDA", description: "ABAP Daemon class/application", action: g("ABDA", "daemon") },
      { label: "API Catalog", code: "APIC", description: "API catalog", action: g("APIC", "api") },
      { label: "Application Log Object", code: "APLO", description: "Application log object (SLG0)", action: g("APLO", "log") },
      { label: "Application Object", code: "APOB", description: "Application object", action: g("APOB", "app") },
      { label: "Archiving Object", code: "AOBJ", description: "Data archiving object", action: g("AOBJ", "archiv") },
      { label: "Background Processing Context", code: "BGQC", description: "Background processing context", action: g("BGQC", "bgpf") },
      { label: "Communication Target", code: "COTA", description: "Communication target", action: g("COTA", "comm") },
      { label: "Consistency Check", code: "EDCC", description: "Consistency check", action: g("EDCC", "check") },
      { label: "Core Schema Notation Model", code: "CSNM", description: "CSN model", action: g("CSNM", "csn") },
      { label: "Customer Data Browser Object", code: "CDBO", description: "Customer data browser object", action: g("CDBO", "browser") },
      { label: "Data Destruction Object", code: "DOBJ", description: "Data destruction object", action: g("DOBJ", "destroy") },
      { label: "Email Template", code: "SMTG", description: "Email template", action: g("SMTG", "email") },
      { label: "IDE Action", code: "SAIA", description: "ADT IDE action", action: g("SAIA", "ide") },
      { label: "ILM Object", code: "ILMB", description: "Information Lifecycle Management object", action: g("ILMB", "ilm") },
      { label: "Metric Provider", code: "DMON", description: "Metric provider", action: g("DMON", "metric") },
      { label: "Review Booklet", code: "RVBC", description: "Review booklet", action: g("RVBC", "review") },
      { label: "Software Component Relations", code: "SWCR", description: "Software component relations", action: g("SWCR", "swcr") },
    ],
  },
];

export async function openOtherAbapObjectWizard(
  projectName: string,
  adt: AdtService,
  onSelect: (action: RepoObjectAction) => Promise<void> | void,
): Promise<void> {
  if (!adt.mcp.isConnected) {
    vscode.window.showWarningMessage("Connect to a SAP system first.");
    return;
  }

  const panel = vscode.window.createWebviewPanel(
    "abapkitAdt.otherAbapObject",
    "New ABAP Repository Object",
    vscode.ViewColumn.Active,
    { enableScripts: true },
  );

  let disposed = false;
  panel.onDidDispose(() => { disposed = true; });

  const nonce = makeNonce();
  const catalogJson = JSON.stringify(REPO_OBJECT_CATALOG).replace(/</g, "\\u003c");
  const totalCount = REPO_OBJECT_CATALOG.reduce((n, c) => n + c.items.length, 0);

  panel.webview.html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
${cspMeta(nonce)}
<style>
  body { font-family: var(--vscode-font-family); color: var(--vscode-foreground); background: var(--vscode-editor-background); padding: 18px 24px; max-width: 780px; font-size: 12px; }
  h2 { margin: 0 0 2px; font-size: 16px; font-weight: 600; }
  .sub { color: var(--vscode-descriptionForeground); margin-bottom: 12px; }
  .proj { display: grid; grid-template-columns: 70px 1fr auto; gap: 8px; align-items: center; margin-bottom: 10px; }
  .proj-val { background: var(--vscode-input-background); border: 1px solid var(--vscode-input-border, #444); padding: 5px 8px; border-radius: 2px; }
  .toolbar { display: flex; gap: 10px; align-items: center; margin-bottom: 8px; }
  input#filter { flex: 1; box-sizing: border-box; padding: 6px 8px; background: var(--vscode-input-background); color: var(--vscode-input-foreground); border: 1px solid var(--vscode-input-border, #444); border-radius: 2px; font-size: 12px; }
  .tree { border: 1px solid var(--vscode-panel-border, #383838); border-radius: 2px; height: 370px; overflow-y: auto; padding: 4px; background: var(--vscode-sideBar-background, transparent); }
  .cat-hdr { display: flex; align-items: center; justify-content: space-between; gap: 6px; padding: 5px 8px; cursor: pointer; font-weight: 600; border-radius: 2px; user-select: none; }
  .cat-hdr:hover { background: var(--vscode-list-hoverBackground); }
  .cat-cnt { font-weight: 400; opacity: .55; font-size: 10px; }
  .twisty { width: 12px; display: inline-block; text-align: center; opacity: .8; }
  .cat-items { padding-left: 20px; }
  .item { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 3px 8px; cursor: pointer; border-radius: 2px; user-select: none; }
  .item:hover { background: var(--vscode-list-hoverBackground); }
  .item.sel { background: var(--vscode-list-activeSelectionBackground); color: var(--vscode-list-activeSelectionForeground); }
  .dot { display: inline-block; width: 7px; height: 7px; border-radius: 50%; margin-right: 6px; }
  .dot.native { background: #3fb950; }
  .dot.generic { background: #6e7681; }
  .code { font-size: 10px; opacity: .65; font-family: var(--vscode-editor-font-family); }
  .desc { margin-top: 8px; min-height: 18px; color: var(--vscode-descriptionForeground); font-size: 11px; }
  .actions { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-top: 12px; }
  .right-btns { display: flex; gap: 8px; }
  button { padding: 5px 14px; border-radius: 3px; border: 1px solid transparent; cursor: pointer; font-size: 12px; }
  button:disabled { opacity: 0.45; cursor: not-allowed; }
  .primary { background: var(--vscode-button-background); color: var(--vscode-button-foreground); }
  .secondary { background: var(--vscode-button-secondaryBackground); color: var(--vscode-button-secondaryForeground); }
  .chk { display: flex; align-items: center; gap: 5px; font-size: 11px; white-space: nowrap; cursor: pointer; }
  pre#disc { display: none; margin-top: 10px; padding: 8px; background: var(--vscode-textCodeBlock-background, #181a1f); border: 1px solid var(--vscode-panel-border, #333); max-height: 200px; overflow: auto; font-size: 11px; }
</style>
</head>
<body>
  <h2>ABAP Repository Object</h2>
  <div class="sub">${REPO_OBJECT_CATALOG.length} categories · ${totalCount} object types from Eclipse ADT (● native wizard, ● discoverable via ADT/MCP)</div>
  <div class="proj">
    <label>Project:</label>
    <div class="proj-val">${escHtml(projectName)}</div>
    <button class="secondary" id="discover" title="Query live /sap/bc/adt/discovery endpoints">Discover Live...</button>
  </div>
  <div class="toolbar">
    <input id="filter" type="text" placeholder="type filter text (e.g. class, cds, badi, auth, nrob, table, package)" autofocus />
    <label class="chk"><input type="checkbox" id="nativeOnly" /> Native only</label>
    <button class="secondary" id="expAll">Expand</button>
    <button class="secondary" id="colAll">Collapse</button>
  </div>
  <div class="tree" id="tree"></div>
  <div class="desc" id="desc">Select an object type and click Next &gt; (or double-click).</div>
  <pre id="disc"></pre>
  <div class="actions">
    <span style="font-size:11px;opacity:.65;">Generic objects query live SAP ADT Discovery endpoints for MCP creation.</span>
    <div class="right-btns">
      <button class="secondary" id="cancel">Cancel</button>
      <button class="primary" id="next" disabled>Next &gt;</button>
    </div>
  </div>
<script nonce="${nonce}">
  const vscode = acquireVsCodeApi();
  const CATALOG = ${catalogJson};
  const treeEl = document.getElementById("tree");
  const filterEl = document.getElementById("filter");
  const nativeOnlyEl = document.getElementById("nativeOnly");
  const descEl = document.getElementById("desc");
  const nextBtn = document.getElementById("next");
  const discEl = document.getElementById("disc");
  let expanded = new Set(["bsrv", "cds", "ddic", "package", "scl", "texts", "tm"]);
  let selected = null;

  const render = () => {
    const q = (filterEl.value || "").trim().toLowerCase();
    const nativeOnly = nativeOnlyEl.checked;
    treeEl.innerHTML = "";
    CATALOG.forEach((cat) => {
      const matched = cat.items.filter((it) => {
        if (nativeOnly && it.action.type === "generic") return false;
        return !q || cat.label.toLowerCase().includes(q) || it.label.toLowerCase().includes(q) || it.code.toLowerCase().includes(q) || it.description.toLowerCase().includes(q);
      });
      if (matched.length === 0) return;
      const isOpen = q.length > 0 || nativeOnly || expanded.has(cat.id);
      const hdr = document.createElement("div");
      hdr.className = "cat-hdr";
      hdr.innerHTML = '<span><span class="twisty">' + (isOpen ? "▾" : "▸") + '</span> 📁 ' + cat.label + '</span><span class="cat-cnt">' + matched.length + '</span>';
      hdr.onclick = () => {
        if (expanded.has(cat.id)) expanded.delete(cat.id);
        else expanded.add(cat.id);
        render();
      };
      treeEl.appendChild(hdr);
      if (isOpen) {
        const box = document.createElement("div");
        box.className = "cat-items";
        matched.forEach((it) => {
          const isNative = it.action.type !== "generic";
          const row = document.createElement("div");
          const isSel = selected && selected.code === it.code;
          row.className = "item" + (isSel ? " sel" : "");
          row.innerHTML = '<span><span class="dot ' + (isNative ? "native" : "generic") + '"></span>' + it.label + '</span><span class="code">' + it.code + '</span>';
          row.onclick = () => {
            selected = it;
            descEl.textContent = it.description + (isNative ? "" : " (uses live ADT Discovery / CreateGenericAdtObject in MCP)");
            nextBtn.disabled = false;
            render();
          };
          row.ondblclick = () => {
            selected = it;
            vscode.postMessage({ type: "select", action: it.action, label: it.label });
          };
          box.appendChild(row);
        });
        treeEl.appendChild(box);
      }
    });
  };

  filterEl.addEventListener("input", render);
  nativeOnlyEl.addEventListener("change", render);
  document.getElementById("expAll").onclick = () => { CATALOG.forEach((c) => expanded.add(c.id)); render(); };
  document.getElementById("colAll").onclick = () => { expanded.clear(); render(); };
  document.getElementById("discover").onclick = () => {
    discEl.style.display = "block";
    discEl.textContent = "Querying /sap/bc/adt/discovery...";
    vscode.postMessage({ type: "discover", filter: filterEl.value || "" });
  };
  filterEl.addEventListener("keydown", (e) => {
    if (e.key === "Escape") vscode.postMessage({ type: "cancel" });
    if (e.key === "Enter" && selected) vscode.postMessage({ type: "select", action: selected.action, label: selected.label });
  });
  document.getElementById("cancel").onclick = () => vscode.postMessage({ type: "cancel" });
  nextBtn.onclick = () => {
    if (selected) vscode.postMessage({ type: "select", action: selected.action, label: selected.label });
  };
  window.addEventListener("message", (e) => {
    const m = e.data;
    if (m.type === "discovery") {
      discEl.style.display = "block";
      discEl.textContent = m.text;
    }
  });
  render();
</script>
</body>
</html>`;

  const sub = panel.webview.onDidReceiveMessage(async (msg) => {
    if (!msg || typeof msg !== "object") return;
    if (msg.type === "cancel") {
      panel.dispose();
      return;
    }
    if (msg.type === "discover") {
      try {
        const res = await adt.discoverObjectTypes(String(msg.filter || ""));
        if (!disposed) void panel.webview.postMessage({ type: "discovery", text: res });
      } catch (err) {
        if (!disposed) void panel.webview.postMessage({ type: "discovery", text: `Discovery failed: ${(err as Error).message}` });
      }
      return;
    }
    if (msg.type === "select" && msg.action) {
      const action = msg.action as RepoObjectAction;
      if (action.type === "generic") {
        // Live-discover matching ADT collections for this object type so user/MCP gets exact POST URI & media type
        try {
          const res = await adt.discoverObjectTypes(action.filterHint || action.code);
          const doc = await vscode.workspace.openTextDocument({
            language: "json",
            content: `// ADT Discovery endpoints for ${msg.label || action.code} (${action.code})\n// Use MCP CreateGenericAdtObject(collection_uri, content_type, body)\n${res}\n`,
          });
          await vscode.window.showTextDocument(doc, { preview: true });
        } catch (err) {
          vscode.window.showInformationMessage(`${msg.label || action.code} (${action.code}) discovery failed: ${(err as Error).message}`);
        }
        return;
      }
      if (!disposed) panel.dispose();
      await onSelect(action);
    }
  });
  panel.onDidDispose(() => sub.dispose());
}
