# Master Plan: Full Eclipse ADT 3.62.1 Parity in `abapkit-adt-vscode`

Derived directly from inspecting **40 installed Eclipse ADT 3.62.1 UI bundles** (`C:\Users\adars\.p2\pool\plugins\com.sap.adt.*.ui_3.62.1.jar`).

---

## 1. Project Explorer Hierarchy (from `com.sap.adt.projectexplorer.ui`)
- **SAP System Node** (`host (client) · Connected · user`)
  - **`Local Objects ($TMP)`** → grouped by **User** (auto-includes logged-on user + right-click **`Add Local Objects of User...`** / **`Remove User`**)
  - **`Favorite Packages`** → right-click **`Add a Package...`** / **`Remove from Favorites`**
  - **`Favorite Objects`** → right-click any object **`Add to Favorite Objects`** / **`Remove from Favorite Objects`**
  - **`System Library`** → quick search across all packages & objects
- **Package / User Folders:**
  - `Source Code Library`: `Classes`, `Interfaces`, `Programs`, `Includes`
  - `Core Data Services`: `Data Definitions`, `Behavior Definitions`, `Metadata Extensions`, `Access Controls`
  - `Business Services`: `Service Definitions`, `Service Bindings`
  - `Dictionary`: `Database Tables`, `Structures`, `Data Elements`

## 2. Exact Context Menu Wizards (from `org.eclipse.ui.newWizards`)
Right-click any **Package**, **User**, **Category**, or **Folder** → **`New ▸`**:
- **Source Code Library** (`com.sap.adt.oo.ui`, `com.sap.adt.programs.ui`):
  - ABAP Class *(5 templates incl. Runnable, Exception, Unit Test, Behavior Pool)*
  - ABAP Interface
  - ABAP Program *(Executable, ALV Report)*
  - ABAP Include *(Generic, TOP, SEL, F01)*
- **Core Data Services** (`com.sap.adt.cds.*.ui`):
  - Data Definition *(all 17 official ADT templates)*
  - Behavior Definition *(Managed, Unmanaged, Projection, Interface, Abstract)*
  - Metadata Extension *(all 4 official ADT templates)*
  - Access Control *(all 7 official ADT templates)*
- **Business Services** (`com.sap.adt.cds.srvd.ui`, `com.sap.adt.cds.servicebinding.ui`):
  - Service Definition *(Define Service, Extend Service)*
  - Service Binding *(OData V4 Web API / OData V4 UI)*
- **Dictionary** (`com.sap.adt.ddic.*.ui`) — **NEW in `1.1.0`**:
  - Database Table (`TABL`)
  - Structure (`STRU`)
  - Data Element (`DTEL`)
  - Domain (`DOMA`)

## 3. **`Generate ABAP Repository Objects...`** (from `com.sap.adt.objectgenerator.ui`)
Right-click **`Database Table`**, **`CDS Data Definition`**, **`Behavior Definition`**, **`Service Binding`**, or any **`Package` / `Folder`** → **`Generate ABAP Repository Objects...`**:
- Opens an Eclipse-style **multi-artifact RAP Generator Wizard** WebviewPanel:
  - Choose **Source Table / Root Entity**, **Prefix** (e.g. `ZAK_`), **Package**, **Transport Request**
  - Checkboxes for every artifact in the stack (toggle any on/off):
    1. **Root Interface CDS View Entity** (`ZI_<NAME>`)
    2. **Projection CDS View Entity** (`ZC_<NAME>`)
    3. **Metadata Extension** (`ZC_<NAME>` `DDLX`)
    4. **Access Control** (`ZI_<NAME>` `DCLS`)
    5. **Root Behavior Definition** (`ZI_<NAME>` `BDEF` — Managed/Unmanaged)
    6. **Projection Behavior Definition** (`ZC_<NAME>` `BDEF`)
    7. **Behavior Pool Class** (`ZBP_<NAME>` `CLAS`)
    8. **Service Definition** (`ZUI_<NAME>_SRV` `SRVD`)
    9. **Service Binding** (`ZUI_<NAME>_O4` / `ZAPI_<NAME>_O4` `SRVB` — UI or Web API)
  - Live **Artifact Preview Table** showing exact generated names & types
  - Clicking **Generate** creates artifacts sequentially in SAP dependency order, shows live step-by-step progress (`✓` / `✗`), **activates** each created object, and refreshes the Project Explorer!

## 4. Object Lifecycle & Editor Actions
- **Run ABAP Class (`IF_OO_ADT_CLASRUN`)** — right-click a class → **`Run as ABAP Application (Console)`** (mirrors `com.sap.adt.tools.classrun.ui`)
- **Open**, **Check Syntax**, **Activate**, **Run ATC Check**, **Run ABAP Unit Tests**, **Where-Used List**, **Publish / Unpublish / Test OData Service** (`SRVB`), **Ask ABAPKIT AI**, **Delete**
- **Transport Organizer** panel (right-click → `Set as Default Transport`)
- **ABAP Problems & ATC** panel (clickable findings jumping to source)

## 5. Verification Plan
- `tsc -p tsconfig.json` build with zero errors
- `node --test dist/test/unit.test.js` covering taxonomy, `SearchObject` pipe/XML/JSON, `TADIR` rows, **and RAP Generator artifact plan builder**
- Package clean `abapkit-adt-vscode-1.1.0.vsix`
