# AGENTS.md — AI Memory & Architecture Context (`abapkit-adt-vscode`)

Persistent technical memory for AI coding agents working on **`abapkit-adt-vscode`** (currently **v3.3.0**). Keep free of credentials, real SAP hostnames, and personal usernames.

## Status & Verification
- Last verified: `npm run build && npm test` → **13 / 13 passing**; packaged as `abapkit-adt-vscode-3.3.0.vsix`.
- Full Eclipse ADT 3.62.1 reference docs, extracted XSDs/media types, `plugin.xml` manifests, and `blues.core` disassemblies are committed in `docs/rea-reference/`.

## Critical Eclipse ADT Parity Facts (Verified by Disassembly)
1. **OData V4 Fiori Elements `feap` URL (`ServiceDetailsUtils.getEncodedQueryParametersForODataV4`):**
   - Always joins **7** `##`-separated fields:
     `serviceUrl##primaryEntity##oDataNavigation##secondaryEntity##SERVICE_NAME##serviceVersion##serviceGroupName`
   - Multiple navigations/targets are joined by `@@`.
   - Every character code is shifted by **`+20` (`0x14`)**, then `encodeURIComponent(...)`.
   - Major version `"1.0"` / `"1.0.0"` pads to **`"0001"`** (not `"0010"`).
   - Verified byte-for-byte with `docs/rea-reference/decode_feap.mjs`.
   - **Known nuance:** `buildFeapPreviewUrl()` currently uses the binding name in both `serviceUrl` segments (`srvd/sap/<binding>/<ver>/`); double-check behavior when `SRVD` name differs from `SRVB` name.
2. **Service Binding Editor:** parses `SRVD` `expose` statements (even when `SRVD` shares the same name as `SRVB`) and reads each exposed CDS view in parallel via `parseCdsAssociations()` to build the expandable **Entity Set and Association** tree (`SalesOrders` → `_Items`, `SalesOrderItems` → `_Header`).
3. **Project Explorer:**
   - Starts empty until the user adds an ABAP / ABAP Cloud project.
   - `System Library` loads **root packages only** (`PARENTCL = ''`).
   - Empty `<dataPreview:tableData>` XML must return `[]` immediately (never treat raw XML as a package row).
   - `SearchObject` returns pipe-delimited text (`NAME | TYPE | PKG | URI — DESC`).
4. **RAP Object Generator:**
   - Validates package (`<=30`), transport required for non-`$` packages, valid ABAP identifiers, `<=30`-char generated artifact names, and dependency warnings.
   - **CDS View Entities must NOT expose `key mandt`** (client is implicit in view entities).
5. **Other ABAP Repository Object (`Ctrl+Shift+Alt+N`):**
   - Lists 35+ categories / 95+ object types extracted from Eclipse ADT 3.62.1 (`docs/rea-reference/eclipse_all_wizards.txt`).
   - Green `●` items open native wizards; gray `●` items query `/sap/bc/adt/discovery` via MCP `DiscoverObjectTypes`.
6. **MCP reconnect race:** always guard `exit` handlers with `if (this.proc !== proc) return;` so stale child exits never clear pending requests on a new child.

## Next Priority Features (from Audit + REA)
1. Rich form-based creation/editing wizards backed by upgraded `abapkit-mcp` endpoints:
   - `DOMA` (type, length, decimals, sign, lowercase, conversion exit, value table, fixed values)
   - `DTEL` (domain vs predefined vs ref, field labels S/M/L/H, search help, param ID)
   - `TABL` / `STRU` (field grid with key/type/length/decimals/notNull, delivery class, enhancement category)
   - `TTYP` (row type, access mode, primary/secondary keys)
   - `MSAG` (message rows)
   - `DDLS` (field picker from referenced table/view)
2. Server-driven `blues.core` generic wizard rendering schema + `ICheckNameService` validation (see `docs/rea-reference/re_blues_raw.txt`).
3. Transport Organizer expandable request → task → object tree + `changeOwner` / `addObject`.
4. Compare Active vs Current: preserve `classInclude` and object language instead of hardcoding `abapkit-abap`.
5. `setBreakpoint` / `languageFeatures.ts`: use actual include URI instead of hardcoding `/source/main`.
6. `activateAll`: honor clicked `inactiveObj` node and wrap in `try/catch`.

## Companion Repositories
- `geek-ankush/abapkit-mcp`
- `geek-ankush/abapkit-vscode`
- `geek-ankush/abapkit-eclipse-plugin`
