import { ADT_KIND_META, normalizeAdtKind, type AdtObjectKind } from "./adtTaxonomy";
import { McpClient } from "./mcpClient";

export interface AdtObjectItem {
  name: string;
  kind: AdtObjectKind;
  rawType: string;
  packageName: string;
  uri: string;
  description: string;
  owner?: string;
}

export interface TransportItem {
  number: string;
  description: string;
  status: string;
  owner: string;
}

export interface PackageRow {
  name: string;
  description: string;
  parent: string;
}

export interface CreateObjectInput {
  kind: AdtObjectKind;
  name: string;
  description: string;
  packageName: string;
  transport?: string;
  referencedObject?: string;
  serviceBindingCategory?: "0" | "1";
  source?: string;
}

export function decodeXmlEntities(v: string): string {
  return v
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

function getXmlAttr(attrs: string, key: string): string {
  const m = new RegExp(`(?:^|\\s)(?:\\w+:)?${key}=(?:"([^"]*)"|'([^']*)')`, "i").exec(attrs);
  return decodeXmlEntities(m ? (m[1] ?? m[2] ?? "") : "");
}

function extractDataPreviewColumns(raw: string): Record<string, string[]> {
  const colBlocks = raw.match(/<[^>]*columns\b[\s\S]*?<\/[^>]*columns>/gi) ?? [];
  const cols: Record<string, string[]> = {};
  for (const block of colBlocks) {
    const nm = getXmlAttr(block, "name");
    if (!nm) continue;
    const vals: string[] = [];
    // Handles both <data>value</data> and self-closing <data/> so empty cells never shift rows
    const vr = /<[^>]*\bdata\b[^>]*(?:\/>|>([\s\S]*?)<\/[^>]*\bdata>)/gi;
    let vm: RegExpExecArray | null;
    while ((vm = vr.exec(block)) !== null) {
      vals.push(decodeXmlEntities((vm[1] ?? "").trim()));
    }
    cols[nm.toUpperCase()] = vals;
  }
  return cols;
}

export function buildAdtUri(kind: AdtObjectKind, name: string): string {
  const n = encodeURIComponent(name.trim().toLowerCase());
  switch (kind) {
    case "CLAS": return `/sap/bc/adt/oo/classes/${n}`;
    case "INTF": return `/sap/bc/adt/oo/interfaces/${n}`;
    case "PROG": return `/sap/bc/adt/programs/programs/${n}`;
    case "INCL": return `/sap/bc/adt/programs/includes/${n}`;
    case "FUGR": return `/sap/bc/adt/functions/groups/${n}`;
    case "DDLS": return `/sap/bc/adt/ddic/ddl/sources/${n}`;
    case "BDEF": return `/sap/bc/adt/bo/behaviordefinitions/${n}`;
    case "DDLX": return `/sap/bc/adt/ddic/ddlx/sources/${n}`;
    case "DCLS": return `/sap/bc/adt/acm/dcl/sources/${n}`;
    case "SRVD": return `/sap/bc/adt/ddic/srvd/sources/${n}`;
    case "SRVB": return `/sap/bc/adt/businessservices/bindings/${n}`;
    case "TABL": return `/sap/bc/adt/ddic/tables/${n}`;
    case "STRU": return `/sap/bc/adt/ddic/structures/${n}`;
    case "DTEL": return `/sap/bc/adt/ddic/dataelements/${n}`;
    case "DOMA": return `/sap/bc/adt/ddic/domains/${n}`;
    case "MSAG": return `/sap/bc/adt/messageclass/${n}`;
  }
}

export function parseSearchObjects(raw: string, fallbackPackage = ""): AdtObjectItem[] {
  const items: AdtObjectItem[] = [];
  const seen = new Set<string>();
  const add = (item: AdtObjectItem) => {
    const key = `${item.kind}:${item.name.toUpperCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    items.push({ ...item, name: item.name.toUpperCase() });
  };

  // 1. JSON
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") {
      const list = Array.isArray(parsed) ? parsed : (parsed.results ?? parsed.objects ?? parsed.items ?? []);
      if (Array.isArray(list)) {
        for (const el of list) {
          if (!el || typeof el !== "object") continue;
          const o = el as Record<string, unknown>;
          const name = String(o.name ?? o["adtcore:name"] ?? "").trim();
          const rawType = String(o.type ?? o["adtcore:type"] ?? "").trim();
          const kind = normalizeAdtKind(rawType);
          if (!name || !kind) continue;
          add({
            name,
            kind,
            rawType,
            packageName: String(o.packageName ?? o.package ?? o["adtcore:packageName"] ?? fallbackPackage).trim(),
            uri: String(o.uri ?? o["adtcore:uri"] ?? buildAdtUri(kind, name)).trim(),
            description: String(o.description ?? o["adtcore:description"] ?? "").trim(),
          });
        }
        return items;
      }
    }
  } catch { /* fall through */ }

  // 2. ADT XML <adtcore:objectReference ... />
  const refRe = /<[^>]*objectReference\b([^>]*)\/?>(?:<\/[^>]*objectReference>)?/gi;
  let m: RegExpExecArray | null;
  while ((m = refRe.exec(raw)) !== null) {
    const attrs = m[1];
    const name = getXmlAttr(attrs, "name").trim();
    const rawType = getXmlAttr(attrs, "type").trim();
    const kind = normalizeAdtKind(rawType);
    if (!name || !kind) continue;
    add({
      name,
      kind,
      rawType,
      packageName: getXmlAttr(attrs, "packageName") || fallbackPackage,
      uri: getXmlAttr(attrs, "uri") || buildAdtUri(kind, name),
      description: getXmlAttr(attrs, "description"),
    });
  }
  if (items.length > 0) return items;

  // 3. Pipe-delimited lines from abapkit-mcp client.searchObject()
  for (const rawLine of raw.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || !line.includes("|")) continue;
    const parts = line.split("|").map((p) => p.trim());
    if (parts.length < 2) continue;
    const name = parts[0];
    const rawType = parts[1];
    const kind = normalizeAdtKind(rawType);
    if (!name || !kind) continue;
    const pkg = parts[2] || fallbackPackage;
    let uri = buildAdtUri(kind, name);
    let description = "";
    if (parts[3]) {
      const dashIdx = parts[3].indexOf("—");
      if (dashIdx >= 0) {
        uri = parts[3].slice(0, dashIdx).trim() || uri;
        description = parts[3].slice(dashIdx + 1).trim();
      } else {
        uri = parts[3].trim() || uri;
      }
    }
    add({ name, kind, rawType, packageName: pkg, uri, description });
  }
  return items;
}

export function parseTadirRows(raw: string, fallbackPackage = "$TMP", fallbackOwner = ""): AdtObjectItem[] {
  const items: AdtObjectItem[] = [];
  const seen = new Set<string>();
  const push = (objType: string, objName: string, pkg?: string, author?: string) => {
    const name = objName.trim().toUpperCase();
    const kind = normalizeAdtKind(objType.trim());
    if (!name || !kind) return;
    const key = `${kind}:${name}`;
    if (seen.has(key)) return;
    seen.add(key);
    items.push({
      name,
      kind,
      rawType: objType.trim().toUpperCase(),
      packageName: (pkg || fallbackPackage).trim().toUpperCase(),
      uri: buildAdtUri(kind, name),
      description: author ? `Owner: ${author.trim().toUpperCase()}` : "",
      owner: (author || fallbackOwner).trim().toUpperCase(),
    });
  };

  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") {
      const rows = Array.isArray(parsed) ? parsed : (parsed.rows ?? parsed.data ?? []);
      if (Array.isArray(rows)) {
        for (const r of rows) {
          if (r && typeof r === "object") {
            const o = r as Record<string, unknown>;
            push(
              String(o.OBJECT ?? o.object ?? ""),
              String(o.OBJ_NAME ?? o.obj_name ?? ""),
              String(o.DEVCLASS ?? o.devclass ?? fallbackPackage),
              String(o.AUTHOR ?? o.author ?? fallbackOwner),
            );
          }
        }
        if (items.length > 0) return items;
      }
    }
  } catch { /* fall through */ }

  if (raw.includes("<dataPreview:") || raw.includes("dataSet")) {
    const cols = extractDataPreviewColumns(raw);
    const types = cols["OBJECT"] ?? [];
    const names = cols["OBJ_NAME"] ?? [];
    const pkgs = cols["DEVCLASS"] ?? [];
    const authors = cols["AUTHOR"] ?? [];
    const len = Math.min(types.length, names.length);
    for (let i = 0; i < len; i++) {
      push(types[i], names[i], pkgs[i], authors[i]);
    }
    return items;
  }
  if (raw.trimStart().startsWith("<")) return items;

  for (const rawLine of raw.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || /^[-|=+]+$/.test(line)) continue;
    const cells = line.split(/[|\t]/).map((c) => c.trim()).filter(Boolean);
    if (cells.length >= 2) {
      const upper0 = cells[0].toUpperCase();
      if (upper0 === "OBJECT" || upper0 === "OBJ_NAME") continue;
      if (normalizeAdtKind(upper0)) {
        push(cells[0], cells[1], cells[2], cells[3]);
      }
    }
  }
  return items;
}

export function parsePackageRows(raw: string): PackageRow[] {
  const out: PackageRow[] = [];
  const seen = new Set<string>();
  const add = (name: string, desc = "", parent = "") => {
    const clean = name.trim().toUpperCase();
    if (!clean || seen.has(clean)) return;
    seen.add(clean);
    out.push({ name: clean, description: desc.trim(), parent: parent.trim().toUpperCase() });
  };

  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") {
      const rows = Array.isArray(parsed) ? parsed : (parsed.rows ?? parsed.data ?? []);
      if (Array.isArray(rows)) {
        for (const r of rows) {
          if (r && typeof r === "object") {
            const o = r as Record<string, unknown>;
            add(
              String(o.DEVCLASS ?? o.devclass ?? ""),
              String(o.CTEXT ?? o.ctext ?? ""),
              String(o.PARENTCL ?? o.parentcl ?? ""),
            );
          }
        }
        if (out.length > 0) return out.sort((a, b) => a.name.localeCompare(b.name));
      }
    }
  } catch { /* fall through */ }

  if (raw.includes("<dataPreview:") || raw.includes("dataSet")) {
    const cols = extractDataPreviewColumns(raw);
    const names = cols["DEVCLASS"] ?? [];
    const texts = cols["CTEXT"] ?? [];
    const parents = cols["PARENTCL"] ?? [];
    for (let i = 0; i < names.length; i++) {
      add(names[i], texts[i] ?? "", parents[i] ?? "");
    }
    return out.sort((a, b) => a.name.localeCompare(b.name));
  }
  if (raw.trimStart().startsWith("<")) return out;

  for (const line of raw.split(/\r?\n/)) {
    const cells = line.split(/[|\t]/).map((c) => c.trim());
    if (cells.length >= 1 && cells[0] && cells[0].toUpperCase() !== "DEVCLASS" && !/^[-=+]+$/.test(cells[0])) {
      add(cells[0], cells[1] ?? "", cells[2] ?? "");
    }
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

export function prettyPrintXml(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed.startsWith("<")) return raw;
  const formatted = trimmed.replace(/(>)(<)(\/*)/g, "$1\n$2$3");
  let pad = 0;
  return formatted.split("\n").map((line) => {
    let indent = 0;
    if (/^<\/\w/.test(line)) {
      pad = Math.max(0, pad - 1);
    } else if (/^<\w[^>]*[^\/]>.*$/.test(line) && !/<\/[^>]+>$/.test(line)) {
      indent = 1;
    }
    const out = "  ".repeat(pad) + line;
    pad += indent;
    return out;
  }).join("\n");
}

function escapeSqlLiteral(val: string): string {
  return val.replace(/'/g, "''");
}

export class AdtService {
  readonly mcp = new McpClient();
  defaultTransport = "";
  connectedLabel = "";
  connectedUser = "";
  connectedUrl = "";
  connectedClient = "100";

  async connect(cfg: {
    nodePath: string;
    serverPath: string;
    sapUrl: string;
    sapClient: string;
    sapSysnr: string;
    sapUser: string;
    sapPassword: string;
    tlsVerify: boolean;
    atcVariant: string;
  }): Promise<void> {
    await this.mcp.connect(cfg.nodePath, cfg.serverPath, {
      SAP_URL: cfg.sapUrl,
      SAP_CLIENT: cfg.sapClient,
      SAP_SYSNR: cfg.sapSysnr,
      SAP_USER: cfg.sapUser,
      SAP_PASSWORD: cfg.sapPassword,
      SAP_TLS_VERIFY: String(cfg.tlsVerify),
      SAP_ATC_VARIANT: cfg.atcVariant || "DEFAULT",
      ABAPKIT_LEAN_TOOLS: "false",
    });
    const host = cfg.sapUrl.replace(/^https?:\/\//i, "").replace(/\/.*$/, "");
    this.connectedLabel = `${host} (${cfg.sapClient})`;
    this.connectedUser = cfg.sapUser.trim().toUpperCase();
    this.connectedUrl = cfg.sapUrl.replace(/\/+$/, "");
    this.connectedClient = cfg.sapClient.trim() || "100";
    try {
      await this.mcp.callTool("SearchObject", { query: "Z*", maxResults: 1 }, 15_000);
    } catch (err) {
      this.mcp.dispose();
      throw err;
    }
  }

  /**
   * Loads ALL root (top-level) SAP packages (PARENTCL = '') so sub-packages are nested
   * cleanly under their parent package instead of flattened into System Library.
   */
  async listAllPackages(): Promise<PackageRow[]> {
    const all: PackageRow[] = [];
    const seen = new Set<string>();
    let after = "";
    const pageSize = 50000;
    while (true) {
      const where = after
        ? `PARENTCL = '' AND DEVCLASS > '${escapeSqlLiteral(after)}' ORDER BY DEVCLASS`
        : `PARENTCL = '' AND DEVCLASS <> '' ORDER BY DEVCLASS`;
      let batch: PackageRow[] = [];
      try {
        const raw = await this.mcp.callTool("QueryTable", {
          table_name: "TDEVC",
          columns: "DEVCLASS,CTEXT,PARENTCL",
          where_clause: where,
          max_rows: pageSize,
        }, 120_000);
        batch = parsePackageRows(raw);
      } catch {
        if (all.length === 0) {
          const queries = [`PARENTCL = '' AND DEVCLASS LIKE '/%'`, `PARENTCL = '' AND DEVCLASS <> ''`];
          const results = await Promise.allSettled(
            queries.map((q) => this.mcp.callTool("QueryTable", { table_name: "TDEVC", columns: "DEVCLASS,CTEXT,PARENTCL", where_clause: q, max_rows: 100000 }, 120_000)),
          );
          for (const r of results) {
            if (r.status === "fulfilled") {
              for (const p of parsePackageRows(r.value)) {
                if (!p.parent && !seen.has(p.name)) {
                  seen.add(p.name);
                  all.push(p);
                }
              }
            }
          }
        }
        break;
      }
      if (batch.length === 0) break;
      let added = 0;
      for (const p of batch) {
        if (!p.parent && !seen.has(p.name)) {
          seen.add(p.name);
          all.push(p);
          added++;
        }
      }
      if (batch.length < pageSize || added === 0) break;
      after = batch[batch.length - 1].name.replace(/[^A-Z0-9_/$]/g, "");
    }
    return all.sort((a, b) => a.name.localeCompare(b.name));
  }

  async searchObjects(query: string, maxResults = 80): Promise<AdtObjectItem[]> {
    const raw = await this.mcp.callTool("SearchObject", { query, maxResults });
    return parseSearchObjects(raw);
  }

  async listLocalObjectsForUser(owner: string, kindFilter?: AdtObjectKind[]): Promise<AdtObjectItem[]> {
    const safeOwner = owner.trim().toUpperCase().replace(/[^A-Z0-9_]/g, "");
    try {
      const raw = await this.mcp.callTool("QueryTable", {
        table_name: "TADIR",
        columns: "OBJECT,OBJ_NAME,DEVCLASS,AUTHOR",
        where_clause: `DEVCLASS = '$TMP' AND AUTHOR = '${escapeSqlLiteral(safeOwner)}'`,
        max_rows: 100000,
      }, 120_000);
      const items = parseTadirRows(raw, "$TMP", safeOwner);
      return kindFilter ? items.filter((i) => kindFilter.includes(i.kind)) : items;
    } catch {
      const raw = await this.mcp.callTool("SearchObject", { query: "*", maxResults: 100 });
      const items = parseSearchObjects(raw, "$TMP").filter(
        (i) => (!i.packageName || i.packageName.toUpperCase() === "$TMP") && (!i.owner || i.owner.toUpperCase() === safeOwner),
      );
      return kindFilter ? items.filter((i) => kindFilter.includes(i.kind)) : items;
    }
  }

  async listPackageObjects(packageName: string, kindFilter?: AdtObjectKind[]): Promise<AdtObjectItem[]> {
    const pkg = packageName.trim().toUpperCase().replace(/[^A-Z0-9_/$]/g, "");
    try {
      const raw = await this.mcp.callTool("QueryTable", {
        table_name: "TADIR",
        columns: "OBJECT,OBJ_NAME,DEVCLASS,AUTHOR",
        where_clause: `DEVCLASS = '${escapeSqlLiteral(pkg)}'`,
        max_rows: 100000,
      }, 120_000);
      const items = parseTadirRows(raw, pkg);
      if (items.length > 0) {
        return kindFilter ? items.filter((i) => kindFilter.includes(i.kind)) : items;
      }
    } catch { /* fallback */ }

    try {
      const raw = await this.mcp.callTool("GetPackage", { package_name: pkg });
      const items = parseSearchObjects(raw, pkg);
      if (items.length > 0) {
        return kindFilter ? items.filter((i) => kindFilter.includes(i.kind)) : items;
      }
    } catch { /* fallback */ }

    const raw = await this.mcp.callTool("SearchObject", { query: "*", maxResults: 150 });
    const items = parseSearchObjects(raw, pkg).filter((i) => i.packageName.toUpperCase() === pkg);
    return kindFilter ? items.filter((i) => kindFilter.includes(i.kind)) : items;
  }

  async listSubPackages(parentPkg = "$TMP"): Promise<PackageRow[]> {
    const safeParent = parentPkg.trim().toUpperCase().replace(/[^A-Z0-9_/$]/g, "");
    try {
      const raw = await this.mcp.callTool("QueryTable", {
        table_name: "TDEVC",
        columns: "DEVCLASS,CTEXT,PARENTCL",
        where_clause: `PARENTCL = '${escapeSqlLiteral(safeParent)}'`,
        max_rows: 5000,
      });
      return parsePackageRows(raw).filter((p) => p.name !== safeParent);
    } catch {
      return [];
    }
  }

  async listLocalSubPackagesForUser(owner: string): Promise<PackageRow[]> {
    const safeOwner = owner.trim().toUpperCase().replace(/[^A-Z0-9_]/g, "");
    try {
      const raw = await this.mcp.callTool("QueryTable", {
        table_name: "TDEVC",
        columns: "DEVCLASS,CTEXT,PARENTCL",
        where_clause: `DEVCLASS LIKE '$%' AND DEVCLASS <> '$TMP' AND AS4USER = '${escapeSqlLiteral(safeOwner)}'`,
        max_rows: 100,
      });
      return parsePackageRows(raw);
    } catch {
      return [];
    }
  }

  async readSource(obj: { kind: AdtObjectKind; name: string; uri?: string }): Promise<string> {
    const meta = ADT_KIND_META[obj.kind];
    const name = obj.name.toUpperCase();
    switch (obj.kind) {
      case "CLAS": return this.mcp.callTool(meta.readTool, { class_name: name });
      case "INTF": return this.mcp.callTool(meta.readTool, { interface_name: name });
      case "PROG": return this.mcp.callTool(meta.readTool, { program_name: name });
      case "INCL": return this.mcp.callTool(meta.readTool, { include_name: name });
      case "FUGR": return prettyPrintXml(await this.mcp.callTool(meta.readTool, { function_group: name }));
      case "DDLS": return this.mcp.callTool(meta.readTool, { name });
      case "BDEF": return this.mcp.callTool(meta.readTool, { cds_name: name, name });
      case "DDLX": return this.mcp.callTool(meta.readTool, { name });
      case "DCLS": return this.mcp.callTool(meta.readTool, { name });
      case "SRVD": return this.mcp.callTool(meta.readTool, { service_name: name, name });
      case "SRVB": return prettyPrintXml(await this.mcp.callTool(meta.readTool, { binding_name: name }));
      case "TABL": {
        try {
          return await this.mcp.callTool("GetTableSource", { table_name: name });
        } catch {
          return prettyPrintXml(await this.mcp.callTool("GetTable", { table_name: name }));
        }
      }
      case "STRU": return prettyPrintXml(await this.mcp.callTool(meta.readTool, { name, object_name: name }));
      case "DTEL": return prettyPrintXml(await this.mcp.callTool(meta.readTool, { name }));
      case "DOMA": return prettyPrintXml(await this.mcp.callTool(meta.readTool, { name }));
      case "MSAG": return prettyPrintXml(await this.mcp.callTool(meta.readTool, { name }));
    }
  }

  private transportArgFor(packageName?: string): Record<string, string> {
    const pkg = (packageName || "$TMP").trim().toUpperCase();
    if (pkg.startsWith("$") || !this.defaultTransport) return {};
    return { transport: this.defaultTransport };
  }

  async saveSource(obj: { kind: AdtObjectKind; name: string; packageName?: string; uri?: string }, source: string): Promise<string> {
    const meta = ADT_KIND_META[obj.kind];
    if (!meta.editableSource || !meta.saveTool) {
      throw new Error(`${meta.label} (${obj.kind}) is currently read-only in this editor.`);
    }
    const name = obj.name.toUpperCase();
    const tr = this.transportArgFor(obj.packageName);
    switch (obj.kind) {
      case "CLAS": return this.mcp.callTool("ModifyClassSource", { class_name: name, source_code: source, ...tr });
      case "INTF": return this.mcp.callTool("ModifyInterfaceSource", { interface_name: name, source_code: source, ...tr });
      case "PROG": return this.mcp.callTool("ModifyProgramSource", { program_name: name, source_code: source, ...tr });
      case "INCL": return this.mcp.callTool("ModifyInclude", { include_name: name, source_code: source, ...tr });
      case "DDLS": return this.mcp.callTool("ModifyCdsSource", { name, source_code: source, ...tr });
      case "BDEF": return this.mcp.callTool("ModifyBehaviorDefinition", { name, source, ...tr });
      case "DDLX": return this.mcp.callTool("ModifyMetadataExtension", { name, source_code: source, ...tr });
      case "DCLS": return this.mcp.callTool("ModifyDcl", { name, source_code: source, ...tr });
      case "SRVD": return this.mcp.callTool("ModifyServiceDefinition", { name, source, ...tr });
      case "MSAG": return this.mcp.callTool("ModifyMessageClass", { name, body: source, ...tr });
      default: throw new Error(`Saving ${obj.kind} is not supported.`);
    }
  }

  async createObject(input: CreateObjectInput): Promise<string> {
    const pkg = input.packageName.trim().toUpperCase() || "$TMP";
    const name = input.name.trim().toUpperCase();
    const tr = pkg.startsWith("$") ? undefined : (input.transport?.trim() || this.defaultTransport || undefined);
    const common: Record<string, unknown> = {
      description: input.description.trim() || name,
      package: pkg,
      ...(tr ? { transport: tr } : {}),
    };
    switch (input.kind) {
      case "CLAS":
        return input.source
          ? this.mcp.callTool("CreateClassFull", { class_name: name, source_code: input.source, ...common })
          : this.mcp.callTool("CreateClass", { class_name: name, ...common });
      case "INTF":
        return this.mcp.callTool("CreateInterface", { interface_name: name, ...common, ...(input.source ? { source_code: input.source } : {}) });
      case "PROG": {
        const res = await this.mcp.callTool("CreateProgram", { program_name: name, ...common });
        if (input.source) await this.saveSource({ kind: "PROG", name, packageName: pkg }, input.source);
        return res;
      }
      case "INCL": {
        const res = await this.mcp.callTool("CreateInclude", { include_name: name, ...common });
        if (input.source) await this.saveSource({ kind: "INCL", name, packageName: pkg }, input.source);
        return res;
      }
      case "DDLS":
        return this.mcp.callTool("CreateCDS", {
          name,
          ...common,
          ddl_source: input.source || `@AccessControl.authorizationCheck: #NOT_REQUIRED\n@EndUserText.label: '${input.description || name}'\ndefine root view entity ${name}\n  as select from ${input.referencedObject || "mara"}\n{\n  key matnr as Material\n}\n`,
        });
      case "BDEF":
        return this.mcp.callTool("CreateBehaviorDefinition", {
          name,
          ...common,
          ...(input.source ? { bdef_source: input.source } : {}),
        });
      case "DDLX":
        return this.mcp.callTool("CreateMetadataExtension", {
          name,
          ...common,
          source: input.source || `@Metadata.layer: #CORE\nannotate view ${input.referencedObject || name} with\n{\n}\n`,
        });
      case "DCLS":
        return this.mcp.callTool("CreateDcl", {
          name,
          ...common,
          source: input.source || `@EndUserText.label: '${input.description || name}'\n@MappingRole: true\ndefine role ${name} {\n  grant select on ${input.referencedObject || name};\n}\n`,
        });
      case "SRVD":
        return this.mcp.callTool("CreateServiceDefinition", {
          name,
          ...common,
          sdef_source: input.source || `@EndUserText.label: '${input.description || name}'\ndefine service ${name} {\n  expose ${input.referencedObject || "ZI_ENTITY"};\n}\n`,
        });
      case "SRVB":
        return this.mcp.callTool("CreateServiceBinding", {
          name,
          service_definition: input.referencedObject || "",
          binding_type: input.serviceBindingCategory === "0" ? "ODATA_V4_UI" : "ODATA_V4_WEB_API",
          ...common,
        });
      case "TABL":
        return this.mcp.callTool("CreateTable", { table_name: name, ...common });
      case "STRU":
        return this.mcp.callTool("CreateStructure", { name, ...common });
      case "DTEL":
        return this.mcp.callTool("CreateDataElement", { name, ...common });
      case "DOMA":
        return this.mcp.callTool("CreateDomain", { name, ...common });
      case "MSAG":
        return this.mcp.callTool("CreateMessageClass", { name, ...common });
      default:
        throw new Error(`Creation wizard for ${input.kind} is not supported yet.`);
    }
  }

  async checkSyntax(uri: string): Promise<string> {
    return this.mcp.callTool("CheckSyntax", { object_uri: uri });
  }

  async checkSyntaxJson(uri: string): Promise<string> {
    return this.mcp.callTool("CheckSyntax", { object_uri: uri, format: "json" });
  }

  async getNavigationTarget(sourceUrl: string, source: string, line: number, column: number): Promise<string> {
    return this.mcp.callTool("GetNavigationTarget", { source_url: sourceUrl, source, line, column });
  }

  async getElementInfo(sourceUrl: string, source: string, line: number, column: number): Promise<string> {
    return this.mcp.callTool("GetElementInfo", { source_url: sourceUrl, source, line, column });
  }

  async getCodeCompletion(sourceUrl: string, source: string, line: number, column: number): Promise<string> {
    return this.mcp.callTool("GetCodeCompletion", { source_url: sourceUrl, source, line, column });
  }

  async formatSource(source: string): Promise<string> {
    return this.mcp.callTool("FormatSource", { source });
  }

  async getTextElements(objectType: "CLAS" | "PROG", name: string): Promise<string> {
    return this.mcp.callTool("GetTextElements", { object_type: objectType, name: name.toUpperCase() });
  }

  async modifyTextElements(objectType: "CLAS" | "PROG", name: string, body: string, packageName?: string): Promise<string> {
    return this.mcp.callTool("ModifyTextElements", {
      object_type: objectType,
      name: name.toUpperCase(),
      body,
      ...this.transportArgFor(packageName),
    });
  }

  async saveClassLocals(
    className: string,
    mainSource: string,
    includeType: "definitions" | "implementations" | "testclasses" | "macros",
    includeSource: string,
    packageName?: string,
  ): Promise<string> {
    return this.mcp.callTool("ModifyClassWithLocals", {
      class_name: className.toUpperCase(),
      main_source: mainSource,
      local_type: includeType,
      local_source: includeSource,
      ...this.transportArgFor(packageName),
    });
  }

  async getAbapHelp(keyword: string): Promise<string> {
    return this.mcp.callTool("GetAbapHelp", { keyword });
  }

  async getInactiveObjects(): Promise<string> {
    return this.mcp.callTool("GetInactiveObjects", {});
  }

  async activateMany(uris: string[]): Promise<string> {
    return this.mcp.callTool("ActivateObjects", { object_uris: uris });
  }

  async getObjectRevisions(objectUri: string): Promise<string> {
    return this.mcp.callTool("GetObjectRevisions", { object_uri: objectUri });
  }

  async getActiveSource(objectUri: string): Promise<string> {
    return this.mcp.callTool("GetActiveSource", { object_uri: objectUri });
  }

  async getDependencies(objectName: string, objectType?: string): Promise<string> {
    return this.mcp.callTool("GetDependencies", { object_name: objectName.toUpperCase(), ...(objectType ? { object_type: objectType } : {}) });
  }

  async queryTable(tableName: string, whereClause = "", maxRows = 100): Promise<string> {
    return this.mcp.callTool("QueryTable", {
      table_name: tableName.toUpperCase(),
      ...(whereClause ? { where_clause: whereClause } : {}),
      max_rows: maxRows,
    });
  }

  async previewCdsData(cdsView: string, maxRows = 100): Promise<string> {
    return this.mcp.callTool("PreviewCdsData", { cds_view: cdsView.toUpperCase(), max_rows: maxRows });
  }

  async getDumps(maxDumps = 10): Promise<string> {
    return this.mcp.callTool("GetDumpDetail", { max_dumps: maxDumps });
  }

  async setBreakpoint(objectUri: string, line: number): Promise<string> {
    return this.mcp.callTool("SetBreakpoint", { object_uri: objectUri, line });
  }

  async listBreakpoints(): Promise<string> {
    return this.mcp.callTool("ListBreakpoints", {});
  }

  async getCallStack(): Promise<string> {
    return this.mcp.callTool("GetCallStack", {});
  }

  async activate(uri: string): Promise<string> {
    return this.mcp.callTool("ActivateObjects", { object_uris: [uri] });
  }

  async runAtc(uri: string, variant = "DEFAULT"): Promise<string> {
    return this.mcp.callTool("RunAtcCheck", { object_uri: uri, variant });
  }

  async readClassLocal(className: string, includeType: "definitions" | "implementations" | "testclasses" | "macros"): Promise<string> {
    return this.mcp.callTool("GetClassLocals", { class_name: className.trim().toUpperCase(), include_type: includeType });
  }

  async runUnitTests(uri: string): Promise<string> {
    return this.mcp.callTool("RunUnitTests", { object_uri: uri });
  }

  async runClass(className: string): Promise<string> {
    return this.mcp.callTool("RunClass", { class_name: className.trim().toUpperCase() });
  }

  async whereUsed(objectName: string, objectType?: string): Promise<string> {
    return this.mcp.callTool("WhereUsed", {
      object_name: objectName.trim().toUpperCase(),
      ...(objectType ? { object_type: objectType } : {}),
    });
  }

  async publishServiceBinding(name: string): Promise<string> {
    return this.mcp.callTool("PublishServiceBinding", { binding_name: name });
  }

  async unpublishServiceBinding(name: string): Promise<string> {
    return this.mcp.callTool("UnpublishServiceBinding", { binding_name: name });
  }

  async testServiceBinding(name: string): Promise<string> {
    return this.mcp.callTool("TestServiceBinding", { binding_name: name });
  }

  async deleteObject(obj: AdtObjectItem): Promise<string> {
    if (obj.kind === "SRVB") {
      return this.mcp.callTool("DeleteServiceBinding", { binding_name: obj.name, confirm: true });
    }
    return this.mcp.callTool("DeleteObject", {
      object_uri: obj.uri || buildAdtUri(obj.kind, obj.name),
      confirm: true,
      ...this.transportArgFor(obj.packageName),
    });
  }

  async listTransports(): Promise<TransportItem[]> {
    const raw = await this.mcp.callTool("GetTransports", {});
    // 1. Parse ADT XML <tm:request ...>
    if (raw.includes("<tm:") || raw.includes("transport")) {
      const out: TransportItem[] = [];
      const seen = new Set<string>();
      const re = /<[^>]*\brequest\b([^>]*)/gi;
      let m: RegExpExecArray | null;
      while ((m = re.exec(raw)) !== null) {
        const attrs = m[1];
        const number = getXmlAttr(attrs, "number").trim();
        if (!number || seen.has(number)) continue;
        seen.add(number);
        const statusCode = getXmlAttr(attrs, "status").toUpperCase();
        const status = statusCode === "R" ? "Released" : statusCode === "D" ? "Modifiable" : (statusCode || "Modifiable");
        out.push({
          number,
          description: getXmlAttr(attrs, "desc") || getXmlAttr(attrs, "description"),
          status,
          owner: getXmlAttr(attrs, "owner"),
        });
      }
      if (out.length > 0) return out;
    }
    // 2. JSON fallback
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        const list = Array.isArray(parsed) ? parsed : (parsed.transports ?? parsed.requests ?? []);
        if (Array.isArray(list)) {
          return list
            .filter((t) => t && typeof t === "object")
            .map((t) => {
              const o = t as Record<string, unknown>;
              return {
                number: String(o.number ?? o.trkorr ?? "").trim(),
                description: String(o.description ?? o.as4text ?? "").trim(),
                status: String(o.status ?? "").trim(),
                owner: String(o.owner ?? o.as4user ?? "").trim(),
              };
            })
            .filter((t) => t.number);
        }
      }
    } catch { /* fallback */ }
    // 3. Plain text fallback
    const out: TransportItem[] = [];
    for (const line of raw.split(/\r?\n/)) {
      const m = /\b([A-Z0-9]{3}K\d{6})\b\s*[-–:]?\s*([^<]*)/.exec(line);
      if (m) out.push({ number: m[1], description: m[2].trim(), status: "Modifiable", owner: "" });
    }
    return out;
  }

  async createTransport(description: string, pkg = "$TMP", requestType: "K" | "W" = "K"): Promise<string> {
    return this.mcp.callTool("CreateTransport", {
      description: description.trim(),
      package: pkg.trim().toUpperCase() || "$TMP",
      request_type: requestType,
    });
  }

  async releaseTransport(transportNumber: string): Promise<string> {
    return this.mcp.callTool("ReleaseTransport", { transport: transportNumber.trim().toUpperCase() });
  }

  async deleteTransport(transportNumber: string): Promise<string> {
    return this.mcp.callTool("DeleteTransport", { transport: transportNumber.trim().toUpperCase() });
  }

  async createPackage(params: {
    name: string;
    description: string;
    superPackage?: string;
    softwareComponent?: string;
    transportLayer?: string;
    packageType?: string;
    transport?: string;
  }): Promise<string> {
    const upper = params.name.trim().toUpperCase();
    return this.mcp.callTool("CreatePackage", {
      package_name: upper,
      description: params.description.trim() || upper,
      ...(params.superPackage ? { super_package: params.superPackage.trim().toUpperCase() } : {}),
      ...(params.softwareComponent ? { software_component: params.softwareComponent.trim().toUpperCase() } : {}),
      ...(params.transportLayer ? { transport_layer: params.transportLayer.trim().toUpperCase() } : {}),
      ...(params.packageType ? { package_type: params.packageType } : {}),
      ...(params.transport && !upper.startsWith("$") ? { transport: params.transport.trim().toUpperCase() } : {}),
    });
  }

  async getObjectProperties(objectUri: string): Promise<Record<string, string>> {
    const raw = await this.mcp.callTool("GetObjectProperties", { object_uri: objectUri });
    try {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      const out: Record<string, string> = {};
      for (const [k, v] of Object.entries(parsed)) {
        out[k] = typeof v === "string" ? v : String(v ?? "");
      }
      return out;
    } catch {
      return { uri: objectUri, rawXml: raw };
    }
  }

  async getPackageInfo(packageName: string): Promise<Record<string, string>> {
    const pkg = packageName.trim().toUpperCase();
    const uri = `/sap/bc/adt/packages/${encodeURIComponent(pkg.toLowerCase())}`;
    try {
      return await this.getObjectProperties(uri);
    } catch {
      const raw = await this.mcp.callTool("GetPackage", { package_name: pkg });
      return { name: pkg, type: "DEVC/K", uri, rawXml: raw };
    }
  }

  async discoverObjectTypes(filter = ""): Promise<string> {
    return this.mcp.callTool("DiscoverObjectTypes", filter ? { filter } : {});
  }

  dispose(): void {
    this.mcp.dispose();
  }
}
