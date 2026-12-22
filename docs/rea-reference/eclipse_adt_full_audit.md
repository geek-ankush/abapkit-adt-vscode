# Full Eclipse ADT 3.62.1 Parity Audit

Based on inspecting the installed `com.sap.adt.*.ui_3.62.1.jar` bundles in `C:\Users\adars\.p2\pool\plugins`.

## Implemented in `abapkit-adt-vscode` `1.3.0`
| Eclipse ADT Bundle | Feature | Status |
| --- | --- | --- |
| `com.sap.adt.project.ui` | Empty Explorer welcome state, **`New ABAP Project...`**, **`New ABAP Cloud Project...`**, multiple systems & multiple clients per system, Log On / Log Off / Edit / Remove | Done |
| `com.sap.adt.projectexplorer.ui` | `Local Objects ($TMP)` grouped **by User** (`Add Local Objects of User...`), `Favorite Packages`, `Favorite Objects`, `System Library`, typed folders (`Source Code Library`, `Core Data Services`, `Business Services`, `Dictionary`) | Done |
| `com.sap.adt.oo.ui` | **Expandable Class nodes** revealing `Global Class`, `Class-Relevant Local Types`, `Local Types`, `Test Classes`, `Macros`, `Text Elements`; **Switch Class Include** editor title/context action; 5 class creation templates | Done |
| `com.sap.adt.programs.ui` | Programs & Includes explorer + editors + templates (`Executable`, `ALV`, `TOP`, `SEL`, `F01`) | Done |
| `com.sap.adt.cds.ddl.ui` | All **17 official ADT DDL templates** + live preview | Done |
| `com.sap.adt.cds.behaviordefinition.ui` | BDEF creation (5 templates) + context action on CDS View | Done |
| `com.sap.adt.cds.ddlx.ui` | All **4 official ADT DDLX templates** | Done |
| `com.sap.adt.cds.dcl.ui` | All **7 official ADT DCL templates** | Done |
| `com.sap.adt.cds.srvd.ui` | Both **official ADT SRVD templates** | Done |
| `com.sap.adt.cds.servicebinding.ui` | SRVB creation (UI vs Web API) + Publish / Unpublish / Test OData / Delete + context action on SRVD | Done |
| `com.sap.adt.objectgenerator.ui` | **`Generate ABAP Repository Objects...`** 9-artifact RAP stack generator | Done |
| `com.sap.adt.ddic.*.ui` | Database Table, Structure, Data Element, Domain folders & wizards | Done |
| `com.sap.adt.transport.ui` | **Transport Organizer** view + Set as Default Transport | Done |
| `com.sap.adt.atc.ui` / `abapunit.ui` / `activation.ui` | Check Syntax, Activate, Run ATC, Run ABAP Unit Tests, **ABAP Problems & ATC** view | Done |
| `com.sap.adt.tools.classrun.ui` | **`Run as ABAP Application (Console)`** on Classes | Done |
| `com.sap.adt.ris.search.ui` / `whereused.ui` | Open ABAP Development Object (`Ctrl+Alt+O`) & Where-Used List | Done |

## Remaining Eclipse ADT Gaps (Next Batches)
| Priority | Eclipse ADT Bundle | Feature | Backend Needed |
| --- | --- | --- | --- |
| High | `com.sap.adt.oo.ui` / `programs.ui` | **Outline View** (`DocumentSymbolProvider` for methods, attributes, forms, sections) | Pure parser in extension |
| High | `com.sap.adt.textelements.ui` | Live **Text Elements** editor (Selection Texts / Text Symbols read & save) | Add ADT textelements endpoint to `abapkit-mcp` |
| High | `com.sap.adt.tools.abapsource.ui` | **`F2` Element Info** hover & **`F3` Go to Definition** + Auto-complete | Wire ADT code completion / navigation endpoints |
| Medium | `com.sap.adt.objectrelations.ui` | **Relation Explorer** (dependency tree / CDS hierarchy) | `GetDependencies` already in `abapkit-mcp` |
| Medium | `com.sap.adt.activation.ui` | **Inactive Objects** list & **Activate All** button | Add inactive objects list endpoint to `abapkit-mcp` |
| Medium | `com.sap.adt.debugger.*` | Breakpoints gutter, Call Stack, Variables & Step toolbar | Tools already exist in `abapkit-mcp` (`SetBreakpoint`, `GetCallStack`, `InspectVariables`, `StepDebugger`) |
| Medium | `com.sap.adt.messageclass.ui` | Message Class (`MSAG`) folder & editor | Add MSAG tool to `abapkit-mcp` |
| Medium | `com.sap.adt.refactoring.ui` | Quick Fix (`Ctrl+1`), Rename, Extract Method | Local AST + ADT refactoring API |
| Low | `com.sap.adt.cds.ddl.ui` | CDS **Data Preview** table viewer | `PreviewCdsData` / `QueryTable` already in `abapkit-mcp` |
| Low | `com.sap.adt.tools.core.ui` | Revision History / Compare Active vs Inactive diff | Add ADT revisions endpoint |
