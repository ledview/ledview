import { PLANS, getPlanDefinition, type PlanDefinition, type PlanTierId } from "@/config/plans";

export function getPlanLimits(tier: PlanTierId = "free"): PlanDefinition["limits"] {
  return getPlanDefinition(tier).limits;
}

export function canSaveProject(
  tier: PlanTierId,
  existingSavedCount: number
): { allowed: boolean; limit: number | null; reason?: string } {
  const limits = getPlanLimits(tier);
  if (limits.maxSavedProjects === null) {
    return { allowed: true, limit: null };
  }
  if (existingSavedCount >= limits.maxSavedProjects) {
    return {
      allowed: false,
      limit: limits.maxSavedProjects,
      reason: `Free tier allows up to ${limits.maxSavedProjects} cloud-saved projects. Upgrade or keep local .ledview backups.`,
    };
  }
  return { allowed: true, limit: limits.maxSavedProjects };
}

export function canCreateShareLink(
  tier: PlanTierId,
  activeShareCount: number
): { allowed: boolean; limit: number | null; reason?: string } {
  const limits = getPlanLimits(tier);
  if (limits.maxShareLinks === null) {
    return { allowed: true, limit: null };
  }
  if (activeShareCount >= limits.maxShareLinks) {
    return {
      allowed: false,
      limit: limits.maxShareLinks,
      reason: `Free tier allows up to ${limits.maxShareLinks} active share links. Revoke an older link or upgrade.`,
    };
  }
  return { allowed: true, limit: limits.maxShareLinks };
}

export function shouldWatermarkExport(tier: PlanTierId = "free"): boolean {
  return getPlanLimits(tier).watermarkOnExports;
}

export function canUseCustomLogo(tier: PlanTierId = "free"): boolean {
  return getPlanLimits(tier).customLogoOnPdf;
}

export function canExportDxfAndZip(tier: PlanTierId = "free"): boolean {
  return getPlanLimits(tier).dxfAndZipExports;
}

export function getAllPlansCatalog(): Record<PlanTierId, PlanDefinition> {
  return PLANS;
}
