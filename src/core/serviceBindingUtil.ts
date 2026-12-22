import { decodeXmlEntities } from "./adtService";

function getAttr(xml: string, key: string): string {
  const m = new RegExp(`(?:^|[\\s<])(?:\\w+:)?${key}=(?:"([^"]*)"|'([^']*)')`, "i").exec(xml);
  return decodeXmlEntities(m ? (m[1] ?? m[2] ?? "") : "");
}

export interface ServiceNavigationItem {
  name: string;
  target: string;
}

export interface ServiceEntityItem {
  alias: string;
  cdsEntity: string;
  navigations: ServiceNavigationItem[];
}

export interface ServiceBindingInfo {
  name: string;
  description: string;
  bindingType: string;
  version: string;
  srvdName: string;
  published: boolean;
  serviceUrl: string;
  apiState: string;
  entitySets: string[];
  entities: ServiceEntityItem[];
  rawXml: string;
}

export function parseExposedEntitiesFromSrvd(srvdSource: string): ServiceEntityItem[] {
  const out: ServiceEntityItem[] = [];
  const seen = new Set<string>();
  const re = /\bexpose\s+([A-Za-z0-9_/]+)(?:\s+as\s+([A-Za-z0-9_/]+))?/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(srvdSource)) !== null) {
    const cdsEntity = m[1].toUpperCase();
    const alias = (m[2] || m[1]);
    if (seen.has(cdsEntity)) continue;
    seen.add(cdsEntity);
    out.push({ alias, cdsEntity, navigations: [] });
  }
  return out;
}

/**
 * Extract OData-exposed navigation associations from a CDS view / projection view source.
 * Matches Eclipse ADT's ServiceDetailsTree Entity Set -> Association hierarchy.
 */
export function parseCdsAssociations(
  cdsSource: string,
  exposedByCds: Map<string, string>,
): ServiceNavigationItem[] {
  // Strip // line comments and /* ... */ block comments to avoid false matches
  const clean = cdsSource
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/\/\/[^\r\n]*/g, " ");

  const out: ServiceNavigationItem[] = [];
  const seen = new Set<string>();
  const addNav = (navName: string, targetCds: string) => {
    const key = navName.toUpperCase();
    const targetAlias = exposedByCds.get(targetCds.toUpperCase());
    if (!targetAlias || seen.has(key)) return;
    seen.add(key);
    out.push({ name: navName, target: targetAlias });
  };

  // 1. Projection redirections: e.g. "_Items : redirected to composition child ZC_AK_SO_RPT_ITM"
  //    or "_Header : redirected to parent ZC_AK_SO_RPT_HDR"
  //    or "_Assoc : redirected to ZC_TARGET"
  const redirRe = /\b([A-Za-z_][A-Za-z0-9_]*)\s*:\s*redirected\s+to\s+(?:composition\s+child\s+|parent\s+)?([A-Za-z0-9_/]+)/gi;
  let m: RegExpExecArray | null;
  while ((m = redirRe.exec(clean)) !== null) {
    addNav(m[1], m[2]);
  }

  // 2. Association / composition declarations:
  //    e.g. "composition [0..*] of ZC_AK_SO_RPT_ITM as _Items"
  //         "association [1..1] to ZC_AK_SO_RPT_HDR as _Header"
  //         "association to parent ZC_AK_SO_RPT_HDR as _Header"
  const assocRe = /\b(?:composition|association)(?:\s+of\s+parent|\s+to\s+parent|\s*\[[^\]]*\]\s*(?:of|to)(?:\s+parent)?|\s+(?:of|to))\s+([A-Za-z0-9_/]+)\s+as\s+([A-Za-z_][A-Za-z0-9_]*)/gi;
  while ((m = assocRe.exec(clean)) !== null) {
    addNav(m[2], m[1]);
  }

  return out;
}

export function parseServiceBindingXml(name: string, rawXml: string): ServiceBindingInfo {
  const cat = getAttr(rawXml, "category");
  const version = getAttr(rawXml, "version") || "1.0.0";
  const bindingType = cat === "0" ? "OData V4 - UI" : cat === "1" ? "OData V4 - Web API" : (getAttr(rawXml, "type") || "OData V4");
  const description = getAttr(rawXml, "description");
  const epText = /<[^>]*localServiceEndpoint[^>]*>([^<]*)</i.exec(rawXml)?.[1]?.toLowerCase() ?? "";
  const published = /\bpublished="true"|releaseState="PUBLISHED"/i.test(rawXml)
    || (epText.includes("published") && !epText.includes("unpublished"));
  const srvdMatch = /<[^>]*serviceDefinition[^>]*\bname=(?:"([^"]*)"|'([^']*)')/i.exec(rawXml);
  const srvdName = decodeXmlEntities(srvdMatch ? (srvdMatch[1] ?? srvdMatch[2] ?? "") : "") || getAttr(rawXml, "serviceDefinition") || name;
  const serviceUrl = getAttr(rawXml, "serviceUrl")
    || `/sap/opu/odata4/sap/${name.toLowerCase()}/srvd/sap/${srvdName.toLowerCase()}/0001/`;
  const apiState = getAttr(rawXml, "releaseState") || "Not Released";

  const entitySets: string[] = [];
  const esRe = /<[^>]*entitySet[^>]*\bname=(?:"([^"]*)"|'([^']*)')/gi;
  let m: RegExpExecArray | null;
  while ((m = esRe.exec(rawXml)) !== null) {
    const es = decodeXmlEntities(m[1] ?? m[2] ?? "");
    if (es && !entitySets.includes(es)) entitySets.push(es);
  }
  return { name: name.toUpperCase(), description, bindingType, version, srvdName, published, serviceUrl, apiState, entitySets, entities: [], rawXml };
}

export function buildFeapPreviewUrl(params: {
  sapUrl: string;
  client: string;
  serviceUrl: string;
  entitySet: string;
  bindingName: string;
  version?: string;
  navigation?: string;
  secondaryEntity?: string;
}): string {
  const base = params.sapUrl.replace(/\/+$/, "");
  const client = encodeURIComponent(params.client || "100");
  // "1.0" / "1.0.0" -> major version "0001" (NOT "0010"!)
  const major = (params.version || "1").split(".")[0].replace(/[^0-9]/g, "") || "1";
  const ver = major.padStart(4, "0").slice(-4);
  const b = params.bindingName.toUpperCase();
  const bl = params.bindingName.toLowerCase();
  // Exact Eclipse ADT OData V4 payload from ServiceDetailsUtils.getEncodedQueryParametersForODataV4:
  // 7 fields joined by "##" (multiple navigations/targets joined by "@@"):
  //   serviceUrl ## primaryEntity ## oDataNavigation ## secondaryEntity ## SERVICE_NAME ## serviceVersion ## serviceGroupName
  const svc = `/sap/opu/odata4/sap/${bl}/srvd/sap/${bl}/${ver}/`;
  const nav = params.navigation ?? "";
  const secondary = params.secondaryEntity ?? "";
  const payload = [svc, params.entitySet, nav, secondary, b, ver, b].join("##");
  const encoded = encodeURIComponent(
    [...payload].map((c) => String.fromCharCode(c.charCodeAt(0) + 20)).join(""),
  );
  return `${base}/sap/bc/adt/businessservices/odatav4/feap/${encoded}/flp.html?sap-ui-xx-viewCache=false&sap-ui-language=EN&sap-client=${client}#app-preview`;
}
