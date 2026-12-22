# Plan: Eclipse ADT-Style ABAP Explorer for VS Code

> **Status:** Draft for review — no code changes yet.

## Goal
Bring the **Eclipse ADT experience** into **VS Code**:
- Hierarchical **SAP System → Packages → Typed Folders → Objects** tree in the Explorer
- **Right-click → New ...** wizards for ABAP, DDIC, CDS, and RAP artifacts (package + transport request aware)
- **Open, edit, lock, save, syntax-check, activate, and delete** SAP objects directly inside VS Code tabs
- Powered by the existing local **`abapkit-mcp`** server (106 SAP ADT tools) and shared `~/.abapkit/memory.json`

---

## Phase 1: Understand Eclipse ADT (Read-Only Analysis with REA)
Before writing UI code, inspect the installed Eclipse ADT bundles in `C:\Users\adars\.p2\pool\plugins` (`com.sap.adt.*`) using **REA** to capture exact conventions rather than guessing:
1. **Folder / Node Taxonomy** — how ADT groups objects under `$TMP` and transportable packages (e.g., *Source Code Library*, *Dictionary*, *Core Data Services*, *Business Services*, *Enhancements*, *Message Classes*).
2. **Right-Click Context Menus** — exact actions shown on each node type (System, Package, Folder, Class, Program, CDS View, BDEF, Service Definition, Service Binding).
3. **Creation Wizard Fields & Order** — required inputs, defaults, naming validations, and Transport Request step for each artifact type.
4. **ADT URIs & Activation Flow** — how ADT fetches node contents, handles `$TMP` vs transportable packages, lock handles, and inactive/active versions.

---

## Phase 2: Architecture in VS Code

```mermaid
flowchart LR
    VS["VS Code UI\n(TreeView + Context Menus + Editors)"] --> FSP["adt:// FileSystemProvider\n(Read / Lock / Save / Diff)"]
    VS --> WIZ["Right-Click 'New ...' Wizards\n(QuickPick / Multi-step Input)"]
    VS --> CMD["Actions\n(Check Syntax / Activate / ATC / Test / Where-Used)"]
    FSP --> MCP["abapkit-mcp (stdio)\n106 SAP ADT Tools"]
    WIZ --> MCP
    CMD --> MCP
    MCP --> SAP["SAP S/4HANA / ABAP System\n(ADT HTTP/RFC)"]
```

### Core Components
| Component | VS Code API | Purpose |
| --- | --- | --- |
| **ABAP Explorer Tree** | `TreeDataProvider` | Shows SAP System → Favorite Packages / Local Objects (`$TMP`) → Typed Folders → Objects with active/inactive & lock badges |
| **Virtual File System (`adt://`)** | `FileSystemProvider` | Opens any ABAP class, program, include, CDS view, BDEF, SRVD, or DCL in a normal VS Code editor tab with Save → Lock/PUT/Unlock |
| **Context Menu Actions** | `menus.view/item/context` | Right-click **New ...**, **Open**, **Check Syntax**, **Activate**, **Run ATC**, **Run Unit Tests**, **Where-Used**, **Delete**, **Publish/Unpublish** (SRVB) |
| **Artifact Creation Wizards** | `window.createQuickPick` / `showInputBox` | Guided multi-step creation (Name, Description, Package, Superclass/Interface or Referenced Table/CDS, Transport Request) |
| **Transport Picker** | `abapkit-mcp` + QuickPick | Remembers last TR per package, automatically skips TR prompt for `$TMP` |
| **Shared Auth & Config** | `SecretStorage` + Settings | Reuses the same SAP system connection, TLS/CA settings, and `~/.abapkit/memory.json` as **ABAPKIT AI** |

### Folder Structure (Mirroring Eclipse ADT)
```text
A4H [100]  ● Connected
├── Favorite Packages
│   └── Z_MY_PKG
│       ├── Source Code Library
│       │   ├── Classes
│       │   ├── Interfaces
│       │   ├── Programs
│       │   ├── Includes
│       │   └── Function Groups
│       ├── Core Data Services
│       │   ├── Data Definitions
│       │   ├── Behavior Definitions
│       │   ├── Metadata Extensions
│       │   └── Access Controls
│       ├── Business Services
│       │   ├── Service Definitions
│       │   └── Service Bindings
│       └── Dictionary
│           ├── Database Tables
│           ├── Structures
│           └── Data Elements
├── Local Objects ($TMP)
│   └── (same typed folders)
└── System Library (search / filter)
```

---

## Phase 3: MVP → Full Feature Roadmap

### Milestone 1 — Core Explorer & Reading (Personal Daily Use)
- Connect to SAP system (reusing `abapkit-mcp` + `SecretStorage`)
- Tree view: **Local Objects ($TMP)** + **Favorite Packages** + typed folders
- Click any Class / Interface / Program / Include / CDS / BDEF / SRVD / DCL to open in a VS Code tab (`adt://`)
- Search/Filter objects (`Ctrl+Alt+O` — quick open ABAP object, avoiding ADT/VS Code shortcut clashes)

### Milestone 2 — Right-Click Creation Wizards & Editing
- Save (`Ctrl+S`) in `adt://` tabs performs Lock → PUT → Syntax Check → Unlock
- Right-click **New ...** on Package or Folder:
  - ABAP Class, Interface, Program, Include
  - CDS View Entity, Behavior Definition, Metadata Extension, Access Control
  - Service Definition, Service Binding (UI vs Web API choice)
- Auto-activate toggle & **Activate** (`Ctrl+F3` / context menu)
- **Delete** with confirmation dialog (auto-unpublishes Service Bindings first)

### Milestone 3 — Quality, Safety & AI Integration
- Right-click **Check Syntax**, **Run ATC Check**, **Run ABAP Unit Tests**, **Where-Used**
- **Publish / Unpublish** directly on Service Binding nodes
- **"Ask ABAPKIT AI"** right-click action on any tree node (sends object context straight to the chat sidebar)
- Package / QAS / PRD safety warnings (reusing existing `PermissionPolicy` & `SystemSafetyPolicy` logic)

### Milestone 4 — Polish & Sharing
- Monochrome Activity Bar icon + crisp tree node icons (class, interface, program, CDS, BDEF, table, locked, inactive)
- Clean `README.md`, `DEVELOPMENT.md`, `.vscodeignore`, and shareable `.vsix` package

---

## Open Decisions to Confirm Before Starting

1. **Same extension or separate extension?**
   - **Option A (Recommended):** Add this directly inside **`abapkit-vscode`** so the Explorer, `adt://` editor, credentials, MCP server, and AI Chat share one `.vsix`, one `SecretStorage`, and one SAP connection.
   - **Option B:** Build a standalone **`abapkit-adt-vscode`** extension separate from the AI chat extension.
2. **Which folder position?**
   - Explorer tree on the **Left** (like Eclipse Project Explorer & VS Code Explorer) and **ABAPKIT AI Chat** on the **Right** (Secondary Side Bar).
3. **First milestone scope:**
   - Start with **Phase 1 (REA analysis of Eclipse ADT)** + **Milestone 1 & 2** (Source Code Library + Core Data Services + Business Services first, Dictionary tables/structures in the next pass)?
4. **ABAP syntax highlighting in VS Code:**
   - Bundle a lightweight ABAP/CDS TextMate grammar (`.abap`, `.ddls`, `.bdef`, `.srvd`, `.dcls`) or recommend an existing marketplace grammar?
