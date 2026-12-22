import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ADT_CATEGORIES, normalizeAdtKind } from "../src/core/adtTaxonomy";
import { buildAdtUri, parsePackageRows, parseSearchObjects, parseTadirRows } from "../src/core/adtService";
import { buildRapGenerationPlan, validateRapPlanOptions } from "../src/core/rapGeneratorPlan";
import { deriveProjectId, deriveProjectName, normalizeSapUrl } from "../src/core/projectIdentity";
import { buildFeapPreviewUrl, parseCdsAssociations } from "../src/core/serviceBindingUtil";

describe("ABAPKIT ADT VS Code core", () => {
  it("normalizes SAP ADT object types accurately", () => {
    assert.equal(normalizeAdtKind("CLAS/OC"), "CLAS");
    assert.equal(normalizeAdtKind("INTF/OI"), "INTF");
    assert.equal(normalizeAdtKind("PROG/P"), "PROG");
    assert.equal(normalizeAdtKind("PROG/I"), "INCL");
    assert.equal(normalizeAdtKind("DDLS/DF"), "DDLS");
    assert.equal(normalizeAdtKind("BDEF/BDO"), "BDEF");
    assert.equal(normalizeAdtKind("DDLX/EX"), "DDLX");
    assert.equal(normalizeAdtKind("DCLS/DL"), "DCLS");
    assert.equal(normalizeAdtKind("SRVD/SRV"), "SRVD");
    assert.equal(normalizeAdtKind("SRVB/SVB"), "SRVB");
    assert.equal(normalizeAdtKind("TABL/DT"), "TABL");
    assert.equal(normalizeAdtKind("TABL/DS"), "STRU");
    assert.equal(normalizeAdtKind("DTEL/DE"), "DTEL");
  });

  it("exposes Eclipse ADT category taxonomy", () => {
    const ids = ADT_CATEGORIES.map((c) => c.id);
    assert.deepEqual(ids, ["source_library", "core_data_services", "business_services", "dictionary"]);
  });

  it("parses real abapkit-mcp pipe-delimited SearchObject output", () => {
    const txt = [
      "ZCL_AK_STOCK_READER | CLAS/OC | $TMP | /sap/bc/adt/oo/classes/zcl_ak_stock_reader — Stock Reader",
      "ZC_AK_SALESORDER | DDLS/DF | $TMP | /sap/bc/adt/ddic/ddl/sources/zc_ak_salesorder — Sales Order Wrapper",
    ].join("\n");
    const items = parseSearchObjects(txt);
    assert.equal(items.length, 2);
    assert.equal(items[0].kind, "CLAS");
    assert.equal(items[0].description, "Stock Reader");
    assert.equal(items[1].kind, "DDLS");
    assert.equal(items[1].packageName, "$TMP");
  });

  it("parses ADT XML objectReference search output", () => {
    const xml = `<adtcore:objectReferences>
      <adtcore:objectReference adtcore:uri="/sap/bc/adt/oo/classes/zcl_demo" adtcore:type="CLAS/OC" adtcore:name="ZCL_DEMO" adtcore:packageName="$TMP" adtcore:description="Demo Class"/>
    </adtcore:objectReferences>`;
    const items = parseSearchObjects(xml);
    assert.equal(items.length, 1);
    assert.equal(buildAdtUri("SRVB", "ZAPI_AK_SO_TP_O4"), "/sap/bc/adt/businessservices/bindings/zapi_ak_so_tp_o4");
  });

  it("parses TADIR JSON and pipe rows for Local Objects by user", () => {
    const jsonRows = JSON.stringify([
      { OBJECT: "CLAS", OBJ_NAME: "ZCL_AK_TEST", DEVCLASS: "$TMP", AUTHOR: "S4ABAP82" },
      { OBJECT: "DDLS", OBJ_NAME: "ZC_AK_SALESORDER", DEVCLASS: "$TMP", AUTHOR: "S4ABAP82" },
    ]);
    const items = parseTadirRows(jsonRows, "$TMP", "S4ABAP82");
    assert.equal(items.length, 2);
    assert.equal(items[0].owner, "S4ABAP82");
    assert.equal(items[1].kind, "DDLS");

    const pipeRows = "OBJECT | OBJ_NAME | DEVCLASS | AUTHOR\nPROG | Z_AK_ALV | $TMP | S4ABAP82";
    const piped = parseTadirRows(pipeRows, "$TMP", "S4ABAP82");
    assert.equal(piped.length, 1);
    assert.equal(piped[0].name, "Z_AK_ALV");
  });

  it("builds dependency-ordered RAP generation plan", () => {
    const plan = buildRapGenerationPlan({
      baseName: "SALESORDER",
      sourceTable: "VBAK",
      packageName: "$TMP",
      bindingCategory: "1",
      includeRootCds: true,
      includeProjectionCds: true,
      includeDdlx: true,
      includeDcl: true,
      includeRootBdef: true,
      includeProjectionBdef: true,
      includeBehaviorPool: true,
      includeSrvd: true,
      includeSrvb: true,
    });
    assert.equal(plan.length, 9);
    assert.equal(plan[0].name, "ZI_SALESORDER");
    assert.equal(plan[1].name, "ZC_SALESORDER");
    assert.equal(plan[6].name, "ZBP_SALESORDER");
    assert.equal(plan[7].name, "ZAPI_SALESORDER_SRV");
    assert.equal(plan[8].name, "ZAPI_SALESORDER_O4");
  });

  it("supports multiple systems and clients with unique project IDs", () => {
    const id100 = deriveProjectId("https://s4hanaabap.fortun8tech.com:44300", "100", "s4abap82");
    const id200 = deriveProjectId("https://s4hanaabap.fortun8tech.com:44300", "200", "s4abap82");
    assert.notEqual(id100, id200);
    assert.equal(deriveProjectName("s4hanaabap.fortun8tech.com", "100", "S4ABAP82"), "S4HANAABAP_100_s4abap82_en");
    assert.equal(normalizeSapUrl("s4hanaabap.fortun8tech.com", "00"), "https://s4hanaabap.fortun8tech.com:44300");
    assert.equal(normalizeSapUrl("https://my.host:44301/"), "https://my.host:44301");
  });

  it("distinguishes root packages from sub-packages via PARENTCL", () => {
    const json = JSON.stringify([
      { DEVCLASS: "/SCWM/EXTENSION_S4OP_STRUC", CTEXT: "Root", PARENTCL: "" },
      { DEVCLASS: "/SCWM/EXTENSION_S4OP_MAIN", CTEXT: "Main", PARENTCL: "/SCWM/EXTENSION_S4OP_STRUC" },
      { DEVCLASS: "/SCWM/EXTENSION_S4OP_LM", CTEXT: "LM", PARENTCL: "/SCWM/EXTENSION_S4OP_MAIN" },
    ]);
    const rows = parsePackageRows(json);
    assert.deepEqual(rows.filter((r) => !r.parent).map((r) => r.name), ["/SCWM/EXTENSION_S4OP_STRUC"]);
    assert.deepEqual(rows.filter((r) => r.parent === "/SCWM/EXTENSION_S4OP_STRUC").map((r) => r.name), ["/SCWM/EXTENSION_S4OP_MAIN"]);
  });

  it("returns empty array for empty dataPreview XML instead of treating XML as a package name", () => {
    const emptyXml = `<?xml version="1.0" encoding="utf-8"?><dataPreview:tableData xmlns:dataPreview="http://www.sap.com/adt/dataPreview"><dataPreview:totalRows>0</dataPreview:totalRows></dataPreview:tableData>`;
    assert.deepEqual(parsePackageRows(emptyXml), []);
    assert.deepEqual(parseTadirRows(emptyXml, "$ZEWM"), []);
  });

  it("builds byte-for-byte Eclipse ADT OData V4 feap preview URLs with 7 ##-separated fields", () => {
    const url = buildFeapPreviewUrl({
      sapUrl: "https://s4hanaabap.fortun8tech.com:44300",
      client: "100",
      serviceUrl: "/sap/opu/odata4/sap/zui_ak_so_rpt_o4/srvd/sap/zui_ak_so_rpt_srv/0001/",
      entitySet: "SalesOrders",
      navigation: "_Items",
      secondaryEntity: "SalesOrderItems",
      bindingName: "ZUI_AK_SO_RPT_O4",
      version: "1.0.0",
    });
    const m = /\/feap\/([^/]+)\/flp\.html/.exec(url);
    assert.ok(m, "feap token segment must exist");
    const decoded = [...decodeURIComponent(m[1])].map((c) => String.fromCharCode(c.charCodeAt(0) - 20)).join("");
    assert.equal(
      decoded,
      "/sap/opu/odata4/sap/zui_ak_so_rpt_o4/srvd/sap/zui_ak_so_rpt_o4/0001/##SalesOrders##_Items##SalesOrderItems##ZUI_AK_SO_RPT_O4##0001##ZUI_AK_SO_RPT_O4",
    );

    const noNavUrl = buildFeapPreviewUrl({
      sapUrl: "https://s4hanaabap.fortun8tech.com:44300",
      client: "100",
      serviceUrl: "/sap/opu/odata4/sap/zapi_ewm_i_productgroup/srvd/sap/zapi_ewm_i_productgroup/0001/",
      entitySet: "ProductGroup",
      bindingName: "ZAPI_EWM_I_PRODUCTGROUP",
      version: "1.0",
    });
    const m2 = /\/feap\/([^/]+)\/flp\.html/.exec(noNavUrl);
    assert.ok(m2);
    const decoded2 = [...decodeURIComponent(m2[1])].map((c) => String.fromCharCode(c.charCodeAt(0) - 20)).join("");
    assert.equal(
      decoded2,
      "/sap/opu/odata4/sap/zapi_ewm_i_productgroup/srvd/sap/zapi_ewm_i_productgroup/0001/##ProductGroup######ZAPI_EWM_I_PRODUCTGROUP##0001##ZAPI_EWM_I_PRODUCTGROUP",
    );
  });

  it("parses exposed CDS associations and redirections for Service Binding tree", () => {
    const exposed = new Map<string, string>([
      ["ZC_AK_SO_RPT_HDR", "SalesOrders"],
      ["ZC_AK_SO_RPT_ITM", "SalesOrderItems"],
    ]);
    const hdr = `
      define root view entity ZC_AK_SO_RPT_HDR
        provider contract transactional_query
        as projection on ZI_AK_SO_RPT_HDR
      {
        key SalesOrder,
        _Items : redirected to composition child ZC_AK_SO_RPT_ITM,
        // _Ignored : redirected to ZC_NOT_EXPOSED
        _Unexposed : redirected to ZC_NOT_EXPOSED
      }`;
    assert.deepEqual(parseCdsAssociations(hdr, exposed), [
      { name: "_Items", target: "SalesOrderItems" },
    ]);

    const itm = `
      define view entity ZC_AK_SO_RPT_ITM
        as projection on ZI_AK_SO_RPT_ITM
      {
        key SalesOrder,
        _Header : redirected to parent ZC_AK_SO_RPT_HDR
      }`;
    assert.deepEqual(parseCdsAssociations(itm, exposed), [
      { name: "_Header", target: "SalesOrders" },
    ]);
  });

  it("validates RAP Object Generator naming, transport, 30-char limits, and dependencies", () => {
    const baseOpts = {
      baseName: "SALESORDER",
      sourceTable: "VBAK",
      packageName: "$TMP",
      bindingCategory: "1" as const,
      includeRootCds: true,
      includeProjectionCds: true,
      includeDdlx: true,
      includeDcl: true,
      includeRootBdef: true,
      includeProjectionBdef: true,
      includeBehaviorPool: true,
      includeSrvd: true,
      includeSrvb: true,
    };
    assert.equal(validateRapPlanOptions(baseOpts).length, 0);

    // Non-local package requires transport
    const noTr = validateRapPlanOptions({ ...baseOpts, packageName: "ZCUSTOM" });
    assert.ok(noTr.some((i) => i.field === "transport" && i.severity === "error"));

    // >30 char SRVD name (ZAPI_ + 22 chars + _SRV = 31 chars)
    const tooLong = validateRapPlanOptions({ ...baseOpts, baseName: "A".repeat(22) });
    assert.ok(tooLong.some((i) => i.field === "baseName" && i.severity === "error" && i.message.includes("max 30")));

    // Dependency warning when SRVB selected without SRVD
    const missingSrvd = validateRapPlanOptions({ ...baseOpts, includeSrvd: false });
    assert.ok(missingSrvd.some((i) => i.severity === "warning" && i.message.includes("Service Definition")));

    // Generated CDS view entities must NOT expose key mandt
    const plan = buildRapGenerationPlan(baseOpts);
    assert.ok(!plan[0].input.source?.includes("key mandt"));
    assert.ok(!plan[1].input.source?.includes("key mandt"));
    assert.ok(plan[4].input.source?.includes("managed implementation in class"));
    assert.ok(plan[5].input.source?.includes("projection;"));
  });

  it("includes full Eclipse ADT repository object wizard catalog", () => {
    // Verified count from Eclipse ADT 3.62.1 extraction (30+ categories, 95+ objects)
    const fs = require("node:fs");
    const src = fs.readFileSync(require("node:path").join(__dirname, "../../src/wizards/otherObjectWizard.ts"), "utf8");
    const catCount = (src.match(/^\s{4}id:\s*"/gm) || []).length;
    const itemCount = (src.match(/\{\s*label:\s*"/g) || []).length;
    assert.ok(catCount >= 30, `Expected >= 30 categories, got ${catCount}`);
    assert.ok(itemCount >= 95, `Expected >= 95 object types, got ${itemCount}`);
  });
});
