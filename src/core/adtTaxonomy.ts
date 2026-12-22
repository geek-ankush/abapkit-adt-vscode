export type AdtObjectKind =
  | "CLAS" | "INTF" | "PROG" | "INCL" | "FUGR"
  | "DDLS" | "BDEF" | "DDLX" | "DCLS"
  | "SRVD" | "SRVB"
  | "TABL" | "STRU" | "DTEL" | "DOMA" | "MSAG";

export interface AdtFolderDef {
  id: string;
  label: string;
  kinds: AdtObjectKind[];
  icon: string;
}

export interface AdtCategoryDef {
  id: string;
  label: string;
  icon: string;
  folders: AdtFolderDef[];
}

/**
 * Mirrors Eclipse ADT 3.62.1 Project Explorer taxonomy
 * (derived from com.sap.adt.projectexplorer.ui & com.sap.adt.cds.*.ui plugin.xml).
 */
export const ADT_CATEGORIES: AdtCategoryDef[] = [
  {
    id: "source_library",
    label: "Source Code Library",
    icon: "library",
    folders: [
      { id: "classes", label: "Classes", kinds: ["CLAS"], icon: "symbol-class" },
      { id: "interfaces", label: "Interfaces", kinds: ["INTF"], icon: "symbol-interface" },
      { id: "programs", label: "Programs", kinds: ["PROG"], icon: "file-code" },
      { id: "includes", label: "Includes", kinds: ["INCL"], icon: "file-text" },
      { id: "function_groups", label: "Function Groups", kinds: ["FUGR"], icon: "symbol-namespace" },
    ],
  },
  {
    id: "core_data_services",
    label: "Core Data Services",
    icon: "database",
    folders: [
      { id: "data_definitions", label: "Data Definitions", kinds: ["DDLS"], icon: "table" },
      { id: "behavior_definitions", label: "Behavior Definitions", kinds: ["BDEF"], icon: "symbol-event" },
      { id: "metadata_extensions", label: "Metadata Extensions", kinds: ["DDLX"], icon: "symbol-property" },
      { id: "access_controls", label: "Access Controls", kinds: ["DCLS"], icon: "shield" },
    ],
  },
  {
    id: "business_services",
    label: "Business Services",
    icon: "globe",
    folders: [
      { id: "service_definitions", label: "Service Definitions", kinds: ["SRVD"], icon: "globe" },
      { id: "service_bindings", label: "Service Bindings", kinds: ["SRVB"], icon: "link" },
    ],
  },
  {
    id: "dictionary",
    label: "Dictionary",
    icon: "symbol-struct",
    folders: [
      { id: "tables", label: "Database Tables", kinds: ["TABL"], icon: "database" },
      { id: "structures", label: "Structures", kinds: ["STRU"], icon: "symbol-struct" },
      { id: "data_elements", label: "Data Elements", kinds: ["DTEL"], icon: "symbol-field" },
      { id: "domains", label: "Domains", kinds: ["DOMA"], icon: "symbol-enum" },
      { id: "message_classes", label: "Message Classes", kinds: ["MSAG"], icon: "mail" },
    ],
  },
];

export interface AdtKindMeta {
  kind: AdtObjectKind;
  label: string;
  extension: string;
  icon: string;
  editableSource: boolean;
  readTool: string;
  saveTool: string;
  adtTypePrefix: string;
}

export const ADT_KIND_META: Record<AdtObjectKind, AdtKindMeta> = {
  CLAS: { kind: "CLAS", label: "Class", extension: ".abap", icon: "symbol-class", editableSource: true, readTool: "GetClass", saveTool: "ModifyClassSource", adtTypePrefix: "CLAS" },
  INTF: { kind: "INTF", label: "Interface", extension: ".abap", icon: "symbol-interface", editableSource: true, readTool: "GetInterface", saveTool: "ModifyInterfaceSource", adtTypePrefix: "INTF" },
  PROG: { kind: "PROG", label: "Program", extension: ".abap", icon: "file-code", editableSource: true, readTool: "GetProgram", saveTool: "ModifyProgramSource", adtTypePrefix: "PROG/P" },
  INCL: { kind: "INCL", label: "Include", extension: ".abap", icon: "file-text", editableSource: true, readTool: "GetInclude", saveTool: "ModifyInclude", adtTypePrefix: "PROG/I" },
  FUGR: { kind: "FUGR", label: "Function Group", extension: ".abap", icon: "symbol-namespace", editableSource: false, readTool: "GetFunctionGroup", saveTool: "", adtTypePrefix: "FUGR" },
  DDLS: { kind: "DDLS", label: "Data Definition", extension: ".asddls", icon: "table", editableSource: true, readTool: "GetCDS", saveTool: "ModifyCdsSource", adtTypePrefix: "DDLS" },
  BDEF: { kind: "BDEF", label: "Behavior Definition", extension: ".asbdef", icon: "symbol-event", editableSource: true, readTool: "GetBehaviorDefinition", saveTool: "ModifyBehaviorDefinition", adtTypePrefix: "BDEF" },
  DDLX: { kind: "DDLX", label: "Metadata Extension", extension: ".asddlx", icon: "symbol-property", editableSource: true, readTool: "GetMetadataExtension", saveTool: "ModifyMetadataExtension", adtTypePrefix: "DDLX" },
  DCLS: { kind: "DCLS", label: "Access Control", extension: ".asdcls", icon: "shield", editableSource: true, readTool: "GetDcl", saveTool: "ModifyDcl", adtTypePrefix: "DCLS" },
  SRVD: { kind: "SRVD", label: "Service Definition", extension: ".assrvd", icon: "globe", editableSource: true, readTool: "GetServiceDefinition", saveTool: "ModifyServiceDefinition", adtTypePrefix: "SRVD" },
  SRVB: { kind: "SRVB", label: "Service Binding", extension: ".srvb", icon: "link", editableSource: false, readTool: "GetServiceBinding", saveTool: "", adtTypePrefix: "SRVB" },
  TABL: { kind: "TABL", label: "Database Table", extension: ".abap", icon: "database", editableSource: false, readTool: "GetTable", saveTool: "", adtTypePrefix: "TABL/DT" },
  STRU: { kind: "STRU", label: "Structure", extension: ".abap", icon: "symbol-struct", editableSource: false, readTool: "GetStructure", saveTool: "", adtTypePrefix: "TABL/DS" },
  DTEL: { kind: "DTEL", label: "Data Element", extension: ".abap", icon: "symbol-field", editableSource: false, readTool: "GetDataElement", saveTool: "", adtTypePrefix: "DTEL" },
  DOMA: { kind: "DOMA", label: "Domain", extension: ".abap", icon: "symbol-enum", editableSource: false, readTool: "GetDomain", saveTool: "", adtTypePrefix: "DOMA" },
  MSAG: { kind: "MSAG", label: "Message Class", extension: ".xml", icon: "mail", editableSource: true, readTool: "GetMessageClass", saveTool: "ModifyMessageClass", adtTypePrefix: "MSAG/N" },
};

export function normalizeAdtKind(rawType: string): AdtObjectKind | null {
  const t = (rawType || "").toUpperCase();
  if (t.startsWith("CLAS")) return "CLAS";
  if (t.startsWith("INTF")) return "INTF";
  if (t === "PROG/I" || t.startsWith("INCL")) return "INCL";
  if (t.startsWith("PROG")) return "PROG";
  if (t.startsWith("FUGR")) return "FUGR";
  if (t.startsWith("DDLS")) return "DDLS";
  if (t.startsWith("BDEF")) return "BDEF";
  if (t.startsWith("DDLX")) return "DDLX";
  if (t.startsWith("DCLS")) return "DCLS";
  if (t.startsWith("SRVD")) return "SRVD";
  if (t.startsWith("SRVB")) return "SRVB";
  if (t === "TABL/DS" || t.startsWith("STRU")) return "STRU";
  if (t.startsWith("TABL")) return "TABL";
  if (t.startsWith("DTEL")) return "DTEL";
  if (t.startsWith("DOMA")) return "DOMA";
  if (t.startsWith("MSAG")) return "MSAG";
  return null;
}
