export function certificateValidation(
  { cnpj, companyCnpj, validFrom, expiresAt, hasPrivateKey },
  now = Date.now(),
) {
  if (!/^\d{14}$/.test(String(cnpj || ''))) return 'cnpj_invalid';
  if (cnpj !== companyCnpj) return 'cnpj_mismatch';
  if (!hasPrivateKey) return 'private_key_missing';
  const from = Date.parse(validFrom);
  const until = Date.parse(expiresAt);
  if (
    !Number.isFinite(from) ||
    !Number.isFinite(until) ||
    from > now ||
    until <= now ||
    until <= from
  )
    return 'certificate_out_of_validity';
  return 'valid';
}

export function canSendScience({
  enabled,
  productionAuthorized,
  recipientMatches,
  legitimate,
  alreadySent,
}) {
  return Boolean(enabled && productionAuthorized && recipientMatches && legitimate && !alreadySent);
}

export function canConfirmOperation({
  enabled,
  productionAuthorized,
  inspectionCompleted,
  approvedBy,
  unresolvedOccurrences,
  blockingTypes,
}) {
  if (!enabled || !productionAuthorized || !inspectionCompleted || !approvedBy) return false;
  const blocking = new Set(blockingTypes || []);
  return !(unresolvedOccurrences || []).some((occurrence) => blocking.has(occurrence.type));
}

export function retryDelayMs(attempt) {
  const count = Math.max(1, Number(attempt) || 1);
  return Math.min(30 * 60_000, 30_000 * 2 ** (count - 1));
}

export function shouldStopLookup(lookup) {
  const status = typeof lookup === 'string' ? lookup : lookup?.status;
  if (status === 'summary_waiting_manifest') return !lookup?.next_attempt_at;
  return ['imported', 'already_imported', 'failed'].includes(status);
}
