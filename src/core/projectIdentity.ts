import type { AdtObjectItem } from "./adtService";

export type AbapProjectType = "onprem" | "cloud";

export interface AbapProjectConfig {
  id: string;
  name: string;
  projectType: AbapProjectType;
  sapUrl: string;
  sapClient: string;
  sapSysnr: string;
  sapUser: string;
  tlsVerify: boolean;
  atcVariant: string;
  favoritePackages: string[];
  favoriteLocalUsers: string[];
  favoriteObjects: AdtObjectItem[];
}

export function deriveProjectId(sapUrl: string, sapClient: string, sapUser: string): string {
  const host = sapUrl
    .replace(/^https?:\/\//i, "")
    .replace(/[:/].*$/, "")
    .split(".")[0]
    .replace(/[^a-zA-Z0-9]/g, "")
    .toUpperCase() || "SAP";
  const client = (sapClient || "100").replace(/[^0-9]/g, "") || "100";
  const user = (sapUser || "USER").replace(/[^a-zA-Z0-9_]/g, "").toUpperCase();
  return `${host}_${client}_${user}`;
}

export function deriveProjectName(sapUrl: string, sapClient: string, sapUser: string): string {
  const host = sapUrl
    .replace(/^https?:\/\//i, "")
    .replace(/[:/].*$/, "")
    .split(".")[0]
    .replace(/[^a-zA-Z0-9]/g, "")
    .toUpperCase() || "SAP";
  const client = (sapClient || "100").replace(/[^0-9]/g, "") || "100";
  const user = (sapUser || "user").replace(/[^a-zA-Z0-9_]/g, "").toLowerCase();
  return `${host}_${client}_${user}_en`;
}

export function normalizeSapUrl(rawUrl: string, sysnr = "00"): string {
  const u = (rawUrl || "").trim();
  if (!u) return "";
  if (/^https?:\/\//i.test(u)) return u.replace(/\/+$/, "");
  const port = `443${sysnr.padStart(2, "0").slice(-2)}`;
  return u.includes(":") ? `https://${u}` : `https://${u}:${port}`;
}
