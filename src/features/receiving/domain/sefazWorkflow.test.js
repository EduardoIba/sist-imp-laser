import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canConfirmOperation,
  canSendScience,
  certificateValidation,
  retryDelayMs,
  shouldStopLookup,
} from './sefazWorkflow.js';

const now = Date.parse('2026-11-30T12:00:00Z');

test('A1 validation rejects invalid password outcomes, expiry, and company CNPJ mismatch', () => {
  const valid = {
    cnpj: '12345678000195',
    companyCnpj: '12345678000195',
    validFrom: '2025-01-01',
    expiresAt: '2027-01-01',
    hasPrivateKey: true,
  };
  assert.equal(certificateValidation(valid, now), 'valid');
  assert.equal(certificateValidation({ ...valid, cnpj: '12345678000196' }, now), 'cnpj_mismatch');
  assert.equal(
    certificateValidation({ ...valid, expiresAt: '2026-11-29' }, now),
    'certificate_out_of_validity',
  );
  assert.equal(
    certificateValidation({ ...valid, validFrom: '2027-01-01' }, now),
    'certificate_out_of_validity',
  );
  assert.equal(
    certificateValidation({ ...valid, hasPrivateKey: false }, now),
    'private_key_missing',
  );
  assert.equal(certificateValidation({ ...valid, cnpj: 'invalid' }, now), 'cnpj_invalid');
});

test('Ciência requires authorization, matching recipient, legitimacy, and no previous event', () => {
  const ready = {
    enabled: true,
    productionAuthorized: true,
    recipientMatches: true,
    legitimate: true,
    alreadySent: false,
  };
  assert.equal(canSendScience(ready), true);
  for (const field of ['enabled', 'productionAuthorized', 'recipientMatches', 'legitimate'])
    assert.equal(canSendScience({ ...ready, [field]: false }), false, `${field} blocks event`);
  assert.equal(canSendScience({ ...ready, alreadySent: true }), false);
  assert.equal(canSendScience({ ...ready, productionAuthorized: false }), false);
});

test('Confirmação waits for completed and approved receiving; quantity-only occurrence is not implicit block', () => {
  const ready = {
    enabled: true,
    productionAuthorized: true,
    inspectionCompleted: true,
    approvedBy: 'authorized-user',
    unresolvedOccurrences: [{ type: 'shortage' }],
    blockingTypes: ['unknown_product', 'substitution'],
  };
  assert.equal(canConfirmOperation(ready), true);
  assert.equal(canConfirmOperation({ ...ready, inspectionCompleted: false }), false);
  assert.equal(canConfirmOperation({ ...ready, approvedBy: null }), false);
  assert.equal(
    canConfirmOperation({ ...ready, unresolvedOccurrences: [{ type: 'substitution' }] }),
    false,
  );
  assert.equal(canConfirmOperation({ ...ready, productionAuthorized: false }), false);
});

test('Retry uses bounded exponential backoff and summary polling stops only without another retry', () => {
  assert.equal(retryDelayMs(1), 30_000);
  assert.equal(retryDelayMs(4), 240_000);
  assert.equal(retryDelayMs(10), 1_800_000);
  assert.equal(shouldStopLookup('processing'), false);
  assert.equal(
    shouldStopLookup({
      status: 'summary_waiting_manifest',
      next_attempt_at: '2026-11-30T12:01:00Z',
    }),
    false,
  );
  assert.equal(
    shouldStopLookup({ status: 'summary_waiting_manifest', next_attempt_at: null }),
    true,
  );
  assert.equal(shouldStopLookup('failed'), true);
  assert.equal(shouldStopLookup('imported'), true);
});
