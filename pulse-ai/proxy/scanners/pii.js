'use strict';

const PATTERNS = [
  {
    type: 'EMAIL_ADDRESS',
    re: /[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}/g,
  },
  {
    type: 'PHONE_NUMBER',
    re: /(\+?1?\s?)?(\([0-9]{3}\)|[0-9]{3})[\s.\-]?[0-9]{3}[\s.\-]?[0-9]{4}/g,
  },
  {
    type: 'CREDIT_CARD',
    re: /\b(?:4[0-9]{12}(?:[0-9]{3})?|5[1-5][0-9]{14}|3[47][0-9]{13}|6(?:011|5[0-9]{2})[0-9]{12})\b/g,
  },
  {
    type: 'US_SSN',
    re: /\b(?!000|666|9\d{2})\d{3}-(?!00)\d{2}-(?!0000)\d{4}\b/g,
  },
  {
    type: 'AU_TFN',
    re: /\b\d{3}\s?\d{3}\s?\d{3}\b/g,
  },
  {
    type: 'IP_ADDRESS',
    re: /\b(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\b/g,
  },
  {
    type: 'DATE_OF_BIRTH',
    re: /(?:dob|born|birthday|date of birth)[:\s]+\d{1,2}[\/\-\.]\d{1,2}[\/\-\.]\d{2,4}/gi,
  },
  {
    type: 'MEDICAL_ID',
    re: /\b[0-9]{10}[A-Z]\b/g,
  },
];

function scanForPII(text) {
  if (!text || typeof text !== 'string') return [];
  const findings = [];
  for (const { type, re } of PATTERNS) {
    const regex = new RegExp(re.source, re.flags);
    let match;
    while ((match = regex.exec(text)) !== null) {
      findings.push({ type, severity: 'HIGH', position: match.index });
    }
  }
  return findings;
}

function redactPII(text) {
  if (!text || typeof text !== 'string') return text;
  let result = text;
  for (const { type, re } of PATTERNS) {
    const regex = new RegExp(re.source, re.flags);
    result = result.replace(regex, `[REDACTED-${type}]`);
  }
  return result;
}

module.exports = { scanForPII, redactPII };

// ─── Unit tests ───────────────────────────────────────────────────────────────
if (require.main === module) {
  let passed = 0;
  let total = 0;

  function test(name, fn) {
    total++;
    try {
      fn();
      console.log(`  ✅ ${name}`);
      passed++;
    } catch (e) {
      console.log(`  ❌ ${name}: ${e.message}`);
    }
  }

  function assert(cond, msg) {
    if (!cond) throw new Error(msg || 'assertion failed');
  }

  console.log('\nRunning pii.js unit tests...\n');

  test('Email detected', () => {
    const r = scanForPII('Contact john.smith@example.com for help');
    assert(r.some(f => f.type === 'EMAIL_ADDRESS'), 'Email not found');
    assert(r[0].severity === 'HIGH', 'severity not HIGH');
  });

  test('Phone number detected (US format)', () => {
    const r = scanForPII('Call us at (555) 123-4567 anytime');
    assert(r.some(f => f.type === 'PHONE_NUMBER'), 'Phone not found');
  });

  test('Credit card detected (Visa)', () => {
    const r = scanForPII('Card: 4111111111111111');
    assert(r.some(f => f.type === 'CREDIT_CARD'), 'Credit card not found');
  });

  test('US SSN detected', () => {
    const r = scanForPII('SSN: 123-45-6789');
    assert(r.some(f => f.type === 'US_SSN'), 'SSN not found');
  });

  test('IP address detected', () => {
    const r = scanForPII('Server is at 192.168.1.100');
    assert(r.some(f => f.type === 'IP_ADDRESS'), 'IP not found');
  });

  test('Date of birth detected', () => {
    const r = scanForPII('DOB: 01/15/1985');
    assert(r.some(f => f.type === 'DATE_OF_BIRTH'), 'DOB not found');
  });

  test('Email redacted correctly', () => {
    const text = 'Email: user@test.com here';
    const redacted = redactPII(text);
    assert(!redacted.includes('user@test.com'), 'Email still present');
    assert(redacted.includes('[REDACTED-EMAIL_ADDRESS]'), 'Redaction marker missing');
  });

  test('Phone redacted correctly', () => {
    const text = 'Phone: 555-867-5309';
    const redacted = redactPII(text);
    assert(redacted.includes('[REDACTED-PHONE_NUMBER]'), 'Phone redaction missing');
  });

  test('Clean text returns empty array', () => {
    const r = scanForPII('Hello, can you help me write a sorting algorithm?');
    assert(r.length === 0, `Expected 0, got ${r.length}`);
  });

  test('Multiple PII types detected in one text', () => {
    const text = 'Contact john@example.com or call 555-123-4567';
    const r = scanForPII(text);
    const types = r.map(f => f.type);
    assert(types.includes('EMAIL_ADDRESS'), 'Email missing');
    assert(types.includes('PHONE_NUMBER'), 'Phone missing');
  });

  console.log(`\n${passed}/${total} tests passed\n`);
  process.exit(passed === total ? 0 : 1);
}
