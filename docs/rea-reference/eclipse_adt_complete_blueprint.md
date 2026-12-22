# Complete Eclipse ADT 3.62.1 Blueprint vs. `abapkit-adt-vscode`

> **Status:** Complete audit & plan for review — **no code changes made yet.**
> Scanned **all 274 `com.sap.adt.*.jar` bundles** in `C:\Users\adars\.p2\pool\plugins` (`86` editor registrations, `75` new wizards, `68` command groups, `32` views, `137` keybindings, `18` launch shortcuts, `8` quick-assist/quick-fix processors).

---

## What's Already Working (`abapkit-adt-vscode` `1.4.0`)
| Subsystem | Implemented |
| --- | --- |
| **Projects & Logon** | Empty Explorer welcome state, `New ABAP Project...`, `New ABAP Cloud Project...`, multiple systems & multiple clients per system, Log On / Log Off / Edit / Remove, per-project `SecretStorage` passwords |
| **Project Explorer** | `Local Objects ($TMP)` **grouped by User** (`Add Local Objects of User...`), `Favorite Packages`, `Favorite Objects`, `System Library` (**all** packages, lazy-loaded in batches of 50), **Link with Editor**, expandable **Class** sub-nodes (`Global Class`, `Class-Relevant Local Types`, `Local Types`, `Test Classes`, `Macros`, `Text Elements`) |
| **Creation Wizards** | All **17 ADT DDL templates**, **5 BDEF**, **7 DCL**, **4 DDLX**, **2 SRVD**, **5 Class**, **2 Program**, **4 Include**, **1 Interface**, **Service Binding** (UI vs Web API), **Database Table**, **Structure**, **Data Element**, **Domain** |
| **RAP Object Generator** | **`Generate ABAP Repository Objects...`** (9-artifact dependency-ordered RAP stack with live progress & auto-activate) |
| **Editors & Quality** | Native `abapkit-adt://` tabs, basic TextMate syntax grammar, Save (`Lock → PUT → Unlock`), Check Syntax, Activate, Run ATC, Run ABAP Unit Tests, Where-Used, Run Class (`IF_OO_ADT_CLASRUN`), Publish/Unpublish/Test OData Service, **Transport Organizer**, **ABAP Problems & ATC** |

---

## Missing Eclipse ADT Subsystems (Prioritized Plan)

### Phase A — Core Editor Intelligence & Quick Fixes (`Ctrl+1`!) ⭐ Highest Impact
What makes Eclipse ADT *feel* like Eclipse ADT while typing:

| Feature | Eclipse ADT Key / Bundle | How We'll Build It in VS Code | Backend Needed |
| --- | --- | --- | --- |
| **Quick Fixes (`Ctrl+.` / `Ctrl+1`)** | `M1+1` (`com.sap.adt.refactoring.ui`, `cds.behaviordefinition.ui`, `cds.ddl.ui`, `atc.ui`) | VS Code **`CodeActionProvider`**! Includes: **Create Behavior Pool Class (`ZBP_*`) from BDEF** (one-click!), **Add missing method implementation**, **Declare local variable/data**, **Generate unit test stub**, **Add missing `EXPOSE` in SRVD**, **Create BDEF from Root CDS View**, **Create `DDLX` from Projection View**, **Add ATC pragma / pseudo-comment** | Mix of local parser + existing `CreateClass` / `CreateBehaviorImplementation` in `abapkit-mcp` |
| **Double-Click / `Ctrl+Click` / `F3` Navigation** | `F3` (`tools.abapsource.ui.navigateTo`) | VS Code **`DefinitionProvider`** — jump to referenced classes, interfaces, methods, CDS views, tables, includes, and behavior pools (auto-creating/opening in `abapkit-adt://`!) | Add ADT `/sap/bc/adt/navigation/target` endpoint to `abapkit-mcp` |
| **Live Syntax & Inline Squiggly Diagnostics** | `org.eclipse.core.resources.markers` (`43` marker types) | VS Code **`DiagnosticCollection`** — run `CheckSyntax` on save/pause and underline **exact line & column** errors/warnings right in the editor + Problem Description hover | Upgrade `CheckSyntax` parser in `abapkit-mcp` to return line/column/severity JSON |
| **`F2` Element Info Hover** | `F2` (`elementinfoHtmlRenderer`) | VS Code **`HoverProvider`** — show method signatures, parameter types, table fields, CDS annotations on hover | Add ADT `/elementinfo` endpoint to `abapkit-mcp` |
| **Code Completion (`Ctrl+Space`)** | `clientProposalProvider` | VS Code **`CompletionItemProvider`** — keywords, snippets, plus live SAP object/field/method proposals | Add ADT `/codecompletion/proposal` endpoint to `abapkit-mcp` |
| **Pretty Printer / Formatter (`Shift+F1`)** | `tools.abapsource.ui` | VS Code **`DocumentFormattingEditProvider`** — uppercase/lowercase keywords & indentation (calls SAP ADT `/prettyprinter/formatting`!) | Add `/prettyprinter/formatting` endpoint to `abapkit-mcp` |
| **Richer Syntax Highlighting & Language Config** | `28` `documentSetup` + `17` themes | Upgrade TextMate grammar for full **ABAP 7.58+, ABAP SQL, CDS DDL, BDEF, DDLX, DCL, SRVD** (strings, operators, pragmas `##...`, pseudo-comments, annotations, types, comments, folding, bracket matching, comment toggling) | Pure VS Code extension (zero backend) |

---

### Phase B — Class/Program Structure, Text Elements & Localization
| Feature | Eclipse ADT Bundle | Implementation | Backend Needed |
| --- | --- | --- | --- |
| **Save Local / Test / Macro Class Includes** | `com.sap.adt.oo.ui` | Wire `writeFile` for `definitions`, `implementations`, `testclasses`, `macros` | `ModifyClassWithLocals` already in `abapkit-mcp` |
| **Outline View (Methods, Attributes, Types, Sections, Forms)** | `ABAP Class outline`, `ABAP Interface outline`, `Include Outline` | VS Code **`DocumentSymbolProvider`** (populates Outline panel + Breadcrumbs + `Ctrl+Shift+O`!) | Pure local parser |
| **Type Hierarchy (`F4`)** | `F4` (`showAbapTypeHierarchy`) | TreeView / QuickPick showing superclass → subclasses → interfaces | `GetDependencies` / `WhereUsed` + ADT hierarchy |
| **Live Text Elements Editor** | `com.sap.adt.textelements.ui` | Editable Webview grid for **Text Symbols** & **Selection Texts** on Classes & Programs | Add ADT `/textelements` GET/PUT to `abapkit-mcp` |
| **Message Class (`MSAG`) Folder & Editor** | `com.sap.adt.messageclass.ui` | Add `Message Classes` folder + visual message table editor (Msg No, Text, Self-explanatory) | Add ADT `/messageclass` GET/PUT to `abapkit-mcp` |
| **ABAP Language Help (`F1`)** | `F1` (`com.sap.adt.docu.ui`) | Fetch keyword doc / open SAP help in side pane | Add ADT `/docu/abap/langu` endpoint |

---

### Phase C — Execution, Debugging, Data Preview & Traces
| Feature | Eclipse ADT Bundle | Implementation | Backend Needed |
| --- | --- | --- | --- |
| **Data Preview** | `com.sap.adt.datapreview.*` | Right-click **Table / CDS View** → visual sortable/filterable Webview data grid (`Open Data Preview` / `F8`) | `QueryTable` & `PreviewCdsData` already in `abapkit-mcp` |
| **Full Debugger UI** | `com.sap.adt.debugger.ui` | VS Code **`DebugAdapterDescriptorFactory`**: breakpoints gutter, Call Stack, Variables, Internal Table viewer, Step Over/Into/Return | `SetBreakpoint`, `DeleteBreakpoint`, `GetCallStack`, `InspectVariables`, `GetDebugSession`, `StepDebugger` **already in `abapkit-mcp`!** |
| **ABAP Unit Test Runner & Coverage** | `com.sap.adt.abapunit.ui` | Native VS Code **`TestController`** (green/red gutter icons & Test Explorer tree!) | `RunUnitTests` already in `abapkit-mcp` |
| **ABAP Feeds / ST22 Short Dumps** | `com.sap.adt.feedreader.ui` | Live **ABAP Feeds** panel (ST22 runtime errors with clickable stack & AI analysis) | `GetDumpDetail` / `GetDumpFullDetail` already in `abapkit-mcp` |
| **ABAP Traces / Profiler & SQL Monitor** | `com.sap.adt.profiler.ui`, `sqlm` | Side panel to trigger/view traces & SQL hotspots | New ADT profiler endpoints (later) |

---

### Phase D — Advanced ADT Workflows
| Feature | Eclipse ADT Bundle | Implementation |
| --- | --- | --- |
| **Inactive Objects & Activate All** | `com.sap.adt.activation.ui` | Dedicated **Inactive Objects** section + toolbar **`Activate All`** button |
| **Relation Explorer / CDS Navigator** | `com.sap.adt.objectrelations.ui`, `cds.ddl.ui` | Tree showing parent/child/used-by graph (`GetDependencies` already in `abapkit-mcp`) |
| **Active Annotations View** | `com.sap.adt.cds.common.ui` | Shows resolved/propagated CDS annotations for the active CDS view |
| **Compare / Revision History** | `compare.contentMergeViewers` (`28` viewers) | Side-by-side VS Code `vscode.diff` comparing **Active vs Inactive** or past revisions |
| **Duplicate / Rename / Refactor** | `com.sap.adt.refactoring.ui` | Right-click Duplicate & Rename with Where-Used preview |
| **Function Groups / Function Modules / Transactions** | `com.sap.adt.functions.*` | Add folders & source editors (`GetFunction`, `GetFunctionGroup`, `GetTransaction` already in `abapkit-mcp`!) |

---

## Key Decisions for You
1. **Execution order:** Do you want to build **Phase A first** (Quick Fixes `Ctrl+1` incl. **one-click `ZBP_*` creation from BDEF**, rich syntax highlighting + language config, live inline line/column error squigglies, `F3` navigation, `F2` hover, Pretty Printer)?
2. **Backend enhancements in `abapkit-mcp`:** Approve adding the missing ADT HTTP endpoints (`/navigation/target`, `/elementinfo`, `/codecompletion/proposal`, `/prettyprinter/formatting`, `/textelements`, `/messageclass`, structured line/column `CheckSyntax`) into **`C:\Development\abapkit-mcp`** so VS Code gets **real SAP-powered** `F2`/`F3`/`Ctrl+1`/`Ctrl+Space`?
3. **Phase B/C priority after Phase A:** Which comes second — **Outline + Local Class Save + Text Elements + Message Classes** (Phase B) or **Data Preview + Unit Test Runner + ST22 Feeds + Debugger** (Phase C)?
