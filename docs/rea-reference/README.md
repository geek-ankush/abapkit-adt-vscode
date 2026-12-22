# Eclipse ADT 3.62.1 REA Reference Files

Extracted reference specs, audits, and decompiled/disassembled protocol notes used for building **ABAPKIT ADT** (`abapkit-adt-vscode`) and **`abapkit-mcp`**.

> Excluded from `.vsix` builds via `.vscodeignore`. Contains no credentials, hostnames, or proprietary binaries.

## Contents

### Architecture & Parity Audits
- `adt_explorer_plan.md` — Initial Explorer architecture plan
- `eclipse_adt_parity_plan.md` — Phased Eclipse ADT parity roadmap
- `eclipse_adt_full_audit.md` — Full Eclipse ADT bundle audit
- `eclipse_adt_complete_blueprint.md` — End-to-end ADT parity blueprint

### Extracted Eclipse ADT 3.62.1 Specifications
- `eclipse_all_wizards.txt` — All 41 categories and 140 `org.eclipse.ui.newWizards` entries with resolved labels & JAR sources
- `re_ddic_raw.txt` — XSD schemas, media types, and REST URIs for `DOMA`, `DTEL`, `TTYP`, `TABL`, `STRU`, `MSAG`, `DEVC`, `ENQU`, `VIEW`
- `re_cds_rap_oo_raw.txt` — Schemas, media types, and templates for `DDLS`, `BDEF`, `DDLX`, `DCLS`, `SRVD`, `SRVB`, `CLAS`, `INTF`, `FUGR`, `PROG`
- `re_blues_raw.txt` — Disassembled `com.sap.adt.blues.core` / `genericobjecttypes` server-driven generic wizard classes and `getWbObjType()` mappings
- `decode_feap.mjs` — Byte-for-byte verifier for Eclipse ADT OData V4 `feap` preview URL `+20` cipher encoding
- `adt_inspect/*.plugin.xml` — Extracted `plugin.xml` manifests for 11 Eclipse ADT 3.62.1 UI bundles
