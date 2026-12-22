import type { CreateObjectInput } from "./adtService";
import type { AdtObjectKind } from "./adtTaxonomy";

export interface RapPlanStep {
  id: string;
  label: string;
  kind: AdtObjectKind;
  name: string;
  input: CreateObjectInput;
}

export interface RapPlanOptions {
  baseName: string;
  sourceTable: string;
  packageName: string;
  transport?: string;
  bindingCategory: "0" | "1";
  includeRootCds: boolean;
  includeProjectionCds: boolean;
  includeDdlx: boolean;
  includeDcl: boolean;
  includeRootBdef: boolean;
  includeProjectionBdef: boolean;
  includeBehaviorPool: boolean;
  includeSrvd: boolean;
  includeSrvb: boolean;
}

export interface RapValidationIssue {
  field: string;
  severity: "error" | "warning";
  message: string;
}

const ABAP_IDENT_RE = /^(\/[A-Z0-9_]+\/)?[A-Z][A-Z0-9_]*$/;
const ABAP_PKG_RE = /^(\$[A-Z0-9_]+|(\/[A-Z0-9_]+\/)?[A-Z][A-Z0-9_]*)$/;

export function normalizeRapBaseName(raw: string): string {
  return raw.trim().toUpperCase().replace(/^Z[IC]_/, "").replace(/^Z/, "");
}

/**
 * Validates RAP Object Generator inputs mirroring Eclipse ADT's
 * Object Generator (com.sap.adt.objectgenerator.ui) validations.
 */
export function validateRapPlanOptions(opts: RapPlanOptions): RapValidationIssue[] {
  const issues: RapValidationIssue[] = [];
  const rawBase = (opts.baseName ?? "").trim().toUpperCase();
  const clean = normalizeRapBaseName(rawBase);
  const pkg = (opts.packageName ?? "").trim().toUpperCase();
  const tr = (opts.transport ?? "").trim().toUpperCase();
  const tbl = (opts.sourceTable ?? "").trim().toUpperCase();

  // Package validation
  if (!pkg) {
    issues.push({ field: "packageName", severity: "error", message: "Package is required (e.g. $TMP or a custom Z-package)." });
  } else if (pkg.length > 30) {
    issues.push({ field: "packageName", severity: "error", message: `Package '${pkg}' exceeds the 30-character ABAP limit (${pkg.length}).` });
  } else if (!ABAP_PKG_RE.test(pkg)) {
    issues.push({ field: "packageName", severity: "error", message: `Package '${pkg}' contains invalid characters.` });
  }

  // Transport validation for non-local packages
  if (pkg && !pkg.startsWith("$") && !tr) {
    issues.push({ field: "transport", severity: "error", message: `Transport Request is required for non-local package '${pkg}'.` });
  }

  // Source table / entity validation
  if (!tbl) {
    issues.push({ field: "sourceTable", severity: "error", message: "Source Table / Entity is required." });
  } else if (tbl.length > 30) {
    issues.push({ field: "sourceTable", severity: "error", message: `Source object '${tbl}' exceeds 30 characters (${tbl.length}).` });
  } else if (!ABAP_IDENT_RE.test(tbl)) {
    issues.push({ field: "sourceTable", severity: "error", message: `Source object '${tbl}' is not a valid ABAP identifier.` });
  }

  // Base name validation
  if (!rawBase || !clean) {
    issues.push({ field: "baseName", severity: "error", message: "Artifact Base Name is required (e.g. SALESORDER)." });
  } else if (!/^[A-Z][A-Z0-9_]*$/.test(clean)) {
    issues.push({ field: "baseName", severity: "error", message: `Base Name '${clean}' must start with a letter and contain only A-Z, 0-9, or _.` });
  }

  // At least one artifact selected
  const anySelected = opts.includeRootCds || opts.includeProjectionCds || opts.includeDdlx || opts.includeDcl
    || opts.includeRootBdef || opts.includeProjectionBdef || opts.includeBehaviorPool || opts.includeSrvd || opts.includeSrvb;
  if (!anySelected) {
    issues.push({ field: "artifacts", severity: "error", message: "Select at least one artifact to generate." });
  }

  // 30-character ABAP object name length checks for each selected artifact
  if (clean) {
    const srvPrefix = opts.bindingCategory === "0" ? "ZUI" : "ZAPI";
    const checks: Array<[boolean, string, string]> = [
      [opts.includeRootCds, "Root View", `ZI_${clean}`],
      [opts.includeProjectionCds, "Projection View", `ZC_${clean}`],
      [opts.includeDdlx, "Metadata Extension", `ZC_${clean}`],
      [opts.includeDcl, "Access Control", `ZI_${clean}`],
      [opts.includeRootBdef, "Root BDEF", `ZI_${clean}`],
      [opts.includeProjectionBdef, "Projection BDEF", `ZC_${clean}`],
      [opts.includeBehaviorPool, "Behavior Pool", `ZBP_${clean}`],
      [opts.includeSrvd, "Service Definition", `${srvPrefix}_${clean}_SRV`],
      [opts.includeSrvb, "Service Binding", `${srvPrefix}_${clean}_O4`],
    ];
    for (const [enabled, label, objName] of checks) {
      if (enabled && objName.length > 30) {
        issues.push({
          field: "baseName",
          severity: "error",
          message: `${label} name '${objName}' is ${objName.length} chars (max 30). Shorten Artifact Base Name.`,
        });
      }
    }
  }

  // Dependency validation
  if (opts.includeDdlx && !opts.includeProjectionCds) {
    issues.push({ field: "artifacts", severity: "warning", message: "Metadata Extension (DDLX) references ZC_*, which is not selected." });
  }
  if (opts.includeDcl && !opts.includeRootCds) {
    issues.push({ field: "artifacts", severity: "warning", message: "Access Control (DCLS) references ZI_*, which is not selected." });
  }
  if (opts.includeRootBdef && !opts.includeRootCds) {
    issues.push({ field: "artifacts", severity: "warning", message: "Root BDEF references ZI_*, which is not selected." });
  }
  if (opts.includeProjectionBdef && (!opts.includeProjectionCds || !opts.includeRootBdef)) {
    issues.push({ field: "artifacts", severity: "warning", message: "Projection BDEF requires both Projection View (ZC_*) and Root BDEF." });
  }
  if (opts.includeBehaviorPool && !opts.includeRootBdef) {
    issues.push({ field: "artifacts", severity: "warning", message: "Behavior Pool (ZBP_*) requires Root BDEF." });
  }
  if (opts.includeSrvd && !opts.includeProjectionCds && !opts.includeRootCds) {
    issues.push({ field: "artifacts", severity: "warning", message: "Service Definition (SRVD) references ZC_*, which is not selected." });
  }
  if (opts.includeSrvb && !opts.includeSrvd) {
    issues.push({ field: "artifacts", severity: "warning", message: "Service Binding (SRVB) requires a Service Definition (SRVD)." });
  }

  return issues;
}

/**
 * Builds the dependency-ordered RAP artifact generation plan mirroring
 * Eclipse ADT's "Generate ABAP Repository Objects..." (com.sap.adt.objectgenerator.ui).
 */
export function buildRapGenerationPlan(opts: RapPlanOptions): RapPlanStep[] {
  const clean = normalizeRapBaseName(opts.baseName) || "ENTITY";
  const pkg = opts.packageName.trim().toUpperCase() || "$TMP";
  const tr = pkg.startsWith("$") ? undefined : opts.transport?.trim().toUpperCase() || undefined;
  const tbl = opts.sourceTable.trim().toUpperCase() || "MARA";

  const ziName = `ZI_${clean}`;
  const zcName = `ZC_${clean}`;
  const zbpName = `ZBP_${clean}`;
  const srvdName = opts.bindingCategory === "0" ? `ZUI_${clean}_SRV` : `ZAPI_${clean}_SRV`;
  const srvbName = opts.bindingCategory === "0" ? `ZUI_${clean}_O4` : `ZAPI_${clean}_O4`;

  const steps: RapPlanStep[] = [];
  if (opts.includeRootCds) {
    steps.push({
      id: "root_cds",
      label: "Root Interface View Entity",
      kind: "DDLS",
      name: ziName,
      input: {
        kind: "DDLS",
        name: ziName,
        description: `Root CDS view entity for ${clean}`,
        packageName: pkg,
        transport: tr,
        referencedObject: tbl,
        // NOTE: MANDT is implicit in CDS View Entities and MUST NOT be exposed in the select list.
        source: `@AccessControl.authorizationCheck: #NOT_REQUIRED\n@EndUserText.label: 'Root View Entity ${clean}'\ndefine root view entity ${ziName}\n  as select from ${tbl}\n{\n  // Add key and non-key fields from ${tbl} (do NOT include MANDT/CLIENT)\n}\n`,
      },
    });
  }
  if (opts.includeProjectionCds) {
    steps.push({
      id: "proj_cds",
      label: "Projection View Entity",
      kind: "DDLS",
      name: zcName,
      input: {
        kind: "DDLS",
        name: zcName,
        description: `Projection CDS view entity for ${clean}`,
        packageName: pkg,
        transport: tr,
        referencedObject: ziName,
        source: `@AccessControl.authorizationCheck: #NOT_REQUIRED\n@EndUserText.label: 'Projection View Entity ${clean}'\n@Metadata.allowExtensions: true\ndefine root view entity ${zcName}\n  provider contract transactional_query\n  as projection on ${ziName}\n{\n  // Project fields from ${ziName}\n}\n`,
      },
    });
  }
  if (opts.includeDdlx) {
    steps.push({
      id: "ddlx",
      label: "Metadata Extension",
      kind: "DDLX",
      name: zcName,
      input: {
        kind: "DDLX",
        name: zcName,
        description: `Metadata extension for ${zcName}`,
        packageName: pkg,
        transport: tr,
        referencedObject: zcName,
        source: `@Metadata.layer: #CORE\nannotate entity ${zcName} with\n{\n  // Add @UI annotations here\n}\n`,
      },
    });
  }
  if (opts.includeDcl) {
    steps.push({
      id: "dcl",
      label: "Access Control (DCL)",
      kind: "DCLS",
      name: ziName,
      input: {
        kind: "DCLS",
        name: ziName,
        description: `Access control for ${ziName}`,
        packageName: pkg,
        transport: tr,
        referencedObject: ziName,
        source: `@EndUserText.label: 'Access Control for ${ziName}'\n@MappingRole: true\ndefine role ${ziName} {\n  grant select on ${ziName};\n}\n`,
      },
    });
  }
  if (opts.includeRootBdef) {
    steps.push({
      id: "root_bdef",
      label: "Root Behavior Definition",
      kind: "BDEF",
      name: ziName,
      input: {
        kind: "BDEF",
        name: ziName,
        description: `Behavior definition for ${ziName}`,
        packageName: pkg,
        transport: tr,
        referencedObject: ziName,
        source: `managed implementation in class ${zbpName.toLowerCase()} unique;\nstrict ( 2 );\n\ndefine behavior for ${ziName} alias ${clean}\npersistent table ${tbl.toLowerCase()}\nlock master\nauthorization master ( instance )\n{\n  create;\n  update;\n  delete;\n}\n`,
      },
    });
  }
  if (opts.includeProjectionBdef) {
    steps.push({
      id: "proj_bdef",
      label: "Projection Behavior Definition",
      kind: "BDEF",
      name: zcName,
      input: {
        kind: "BDEF",
        name: zcName,
        description: `Projection BDEF for ${zcName}`,
        packageName: pkg,
        transport: tr,
        referencedObject: zcName,
        source: `projection;\nstrict ( 2 );\n\ndefine behavior for ${zcName} alias ${clean}\n{\n  use create;\n  use update;\n  use delete;\n}\n`,
      },
    });
  }
  if (opts.includeBehaviorPool) {
    steps.push({
      id: "bpool",
      label: "Behavior Pool Class",
      kind: "CLAS",
      name: zbpName,
      input: {
        kind: "CLAS",
        name: zbpName,
        description: `Behavior pool for ${ziName}`,
        packageName: pkg,
        transport: tr,
        source: `CLASS ${zbpName.toLowerCase()} DEFINITION PUBLIC ABSTRACT FINAL FOR BEHAVIOR OF ${ziName.toLowerCase()}.\nENDCLASS.\n\nCLASS ${zbpName.toLowerCase()} IMPLEMENTATION.\nENDCLASS.\n`,
      },
    });
  }
  if (opts.includeSrvd) {
    steps.push({
      id: "srvd",
      label: "Service Definition",
      kind: "SRVD",
      name: srvdName,
      input: {
        kind: "SRVD",
        name: srvdName,
        description: `Service definition for ${clean}`,
        packageName: pkg,
        transport: tr,
        referencedObject: zcName,
        source: `@EndUserText.label: 'Service Definition ${clean}'\ndefine service ${srvdName} {\n  expose ${zcName} as ${clean};\n}\n`,
      },
    });
  }
  if (opts.includeSrvb) {
    steps.push({
      id: "srvb",
      label: "Service Binding",
      kind: "SRVB",
      name: srvbName,
      input: {
        kind: "SRVB",
        name: srvbName,
        description: `Service binding for ${srvdName}`,
        packageName: pkg,
        transport: tr,
        referencedObject: srvdName,
        serviceBindingCategory: opts.bindingCategory,
      },
    });
  }
  return steps;
}
