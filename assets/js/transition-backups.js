const revisionPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const attemptPattern = /^[A-Za-z0-9_-]{1,100}$/;
const badResponse = () => new Error("Google returned an unreadable checklist backup.");

function dateIsValid(value) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) && Number.isFinite(Date.parse(value));
}

export function validateBackupContext(result, year, mode) {
  if (!result || result.year !== year || result.mode !== mode) throw badResponse();
  return result;
}

export function validateBackupSummary(value, attemptId) {
  if (!value || typeof value.attemptId !== "string" || !attemptPattern.test(value.attemptId) ||
    (attemptId !== undefined && value.attemptId !== attemptId) || typeof value.name !== "string" ||
    !value.name.trim() || value.name.length > 120 || typeof value.revision !== "string" || !revisionPattern.test(value.revision) ||
    !dateIsValid(value.updatedAt) || (value.savedAt !== null && !dateIsValid(value.savedAt)) ||
    !Number.isInteger(value.stepsDone) || value.stepsDone < 0 || value.stepsDone > 5) throw badResponse();
  const { name, revision, updatedAt, savedAt, stepsDone } = value;
  return { attemptId: value.attemptId, name, revision, updatedAt, savedAt, stepsDone };
}

export function readBackupReceipt(raw) {
  if (!raw) return null;
  try {
    const receipt = JSON.parse(raw).googleBackup;
    if (typeof receipt?.revision === "string" && revisionPattern.test(receipt.revision) &&
      dateIsValid(receipt.updatedAt) && typeof receipt.synced === "boolean") return receipt;
  } catch { /* Backup status does not affect the saved answers. */ }
  return null;
}

export function withBackupReceipt(progress, receipt, synced) {
  return JSON.stringify(receipt ? { ...progress, googleBackup: { revision: receipt.revision, updatedAt: receipt.updatedAt, synced } } : progress);
}
