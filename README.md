# ABAPKIT ADT

Eclipse ADT-style **ABAP Project Explorer**, **`adt://` virtual editors**, **right-click creation wizards**, **Transport Organizer**, and **ATC / Syntax** checks for VS Code — powered by the local **`abapkit-mcp`** server.

## Highlights

- **Eclipse ADT Project Explorer** (Left Activity Bar):
  - SAP System → **Favorite Packages** → **Local Objects (`$TMP`)** → typed folders:
    - **Source Code Library** (`Classes`, `Interfaces`, `Programs`, `Includes`)
    - **Core Data Services** (`Data Definitions`, `Behavior Definitions`, `Metadata Extensions`, `Access Controls`)
    - **Business Services** (`Service Definitions`, `Service Bindings`)
    - **Dictionary** (`Database Tables`, `Structures`, `Data Elements`)
- **Right-Click Workflows (No Command Palette Needed):**
  - Right-click any **Package** or **Folder** → **`New ▸`** opens a visual Eclipse-style creation dialog.
  - Right-click a **CDS Data Definition** → **`Behavior Definition`** (pre-filled with that root view).
  - Right-click a **Service Definition** → **`Service Binding`** (pre-filled with that SRVD).
  - Right-click a **Service Binding** → **`Publish`**, **`Unpublish`**, **`Test OData Service`**, **`Delete`**.
  - Right-click any object → **`Open`**, **`Check Syntax`**, **`Activate`**, **`Run ATC Check`**, **`Run ABAP Unit Tests`**, **`Where-Used List`**, **`Ask ABAPKIT AI`**, **`Delete`**.
- **Native `abapkit-adt://` Editor Tabs:** Open any ABAP/CDS/RAP artifact in VS Code with bundled syntax highlighting. Press `Ctrl+S` to Lock → Save → Unlock cleanly on the SAP system.
- **Transport Organizer & ABAP Problems/ATC Views:** View modifiable/released transports, set your default TR visually, and jump directly to syntax or ATC findings.

## Getting Started

1. Click the **ABAPKIT ADT** icon in the Activity Bar.
2. Click the **Connect** (plug) icon in the Project Explorer header to enter your SAP URL, Client, User, and Password (stored securely in VS Code `SecretStorage`).
3. Browse **Local Objects (`$TMP`)**, add favorite packages, and right-click to create or inspect artifacts.
