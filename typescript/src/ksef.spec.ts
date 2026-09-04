import {
  formatKsefInvoiceNumber,
  getKsefDate,
  getKsefInvoiceNumberNip,
  isKsefInvoiceNumberInvalid,
  isKsefInvoiceNumberValid,
  KsefErrorReason,
  validateKsefInvoiceNumber,
} from './ksef';

const VALID_NIP = '1234563218';
const INVALID_NIP = '1234567891';

function calculateChecksumOld(nip: string, date: string, random: string): string {
	let value = 1;

	for (let i = 0; i < nip.length; i++) {
		value = value * 3 + parseInt(nip.charAt(i), 10);
	}

	for (let i = 0; i < date.length; i++) {
		value = value * 3 + parseInt(date.charAt(i), 10);
	}

	for (let i = 0; i < random.length; i += 2) {
		value = value * 3 + parseInt(random.slice(i, i + 2), 16);
	}

	return (value % 256).toString(16).padStart(2, '0');
}

function calculateChecksumCRC8(nip: string, date: string, random: string): string {
	let crc = 0x00;
	const data = nip + date + random;

	for (let i = 0; i < data.length; i++) {
		crc ^= data.charCodeAt(i);

		for (let bit = 0; bit < 8; bit++) {
			if ((crc & 0x80) !== 0) {
				crc = ((crc << 1) ^ 0x07) & 0xff;
			} else {
				crc = (crc << 1) & 0xff;
			}
		}
	}

	return crc.toString(16).toLowerCase().padStart(2, '0');
}

function buildV1CompactKsef(nip: string, date: string, technicalPart: string): string {
	return `${nip}${date}${technicalPart}${calculateChecksumOld(nip, date, technicalPart)}`;
}

function buildV1DashedKsef(nip: string, date: string, technicalPart: string): string {
	return `${nip}-${date}-${technicalPart.slice(0, 6)}-${technicalPart.slice(6)}-${calculateChecksumOld(nip, date, technicalPart)}`;
}

function buildV2CompactKsef(nip: string, date: string, technicalPart: string): string {
	return `${nip}${date}${technicalPart}${calculateChecksumCRC8(nip, date, technicalPart)}`;
}

function buildV2DashedKsef(nip: string, date: string, technicalPart: string): string {
	return `${nip}-${date}-${technicalPart}-${calculateChecksumCRC8(nip, date, technicalPart)}`;
}

function formatDatePart(date: Date): string {
	const year = date.getFullYear().toString().padStart(4, '0');
	const month = (date.getMonth() + 1).toString().padStart(2, '0');
	const day = date.getDate().toString().padStart(2, '0');

	return `${year}${month}${day}`;
}

function expectLocalDate(date: Date | null, year: number, month: number, day: number): void {
	expect(date).not.toBeNull();
	expect(date!.getFullYear()).toBe(year);
	expect(date!.getMonth()).toBe(month - 1);
	expect(date!.getDate()).toBe(day);
}

function expectUtcDate(date: Date | null, year: number, month: number, day: number): void {
	expect(date).not.toBeNull();
	expect(date!.getUTCFullYear()).toBe(year);
	expect(date!.getUTCMonth()).toBe(month - 1);
	expect(date!.getUTCDate()).toBe(day);
}

describe('KSeF Validation and Utility Functions', () => {
	const preFa2Date = '20230831';
	const v1Date = '20250115';
	const v2Date = '20260215';
	const technicalPart = 'abcdef123456';

	describe('validateKsefInvoiceNumber', () => {
		it('should return invalid_format for an empty string', () => {
			expect(validateKsefInvoiceNumber('')).toEqual({
				isValid: false,
				reason: KsefErrorReason.InvalidFormat,
			});
		});

		it('should return invalid_format for malformed input', () => {
			expect(validateKsefInvoiceNumber('1234563218-20250115-abc')).toEqual({
				isValid: false,
				reason: KsefErrorReason.InvalidFormat,
			});
		});

		it('should validate a compact version 1 KSeF number before the 2.0 switch date', () => {
			expect(validateKsefInvoiceNumber(buildV1CompactKsef(VALID_NIP, v1Date, technicalPart))).toEqual({
				isValid: true,
			});
		});

		it('should validate the minimum supported KSeF date', () => {
			expect(validateKsefInvoiceNumber(buildV1CompactKsef(VALID_NIP, '20200101', technicalPart))).toEqual({
				isValid: true,
			});
		});

		it('should validate a dashed version 2 KSeF number on or after the 2.0 switch date', () => {
			expect(validateKsefInvoiceNumber(buildV2DashedKsef(VALID_NIP, v2Date, technicalPart))).toEqual({
				isValid: true,
			});
		});

		it('should validate version 2 exactly on the switch date', () => {
			expect(validateKsefInvoiceNumber(buildV2CompactKsef(VALID_NIP, '20260201', technicalPart))).toEqual({
				isValid: true,
			});
		});

		it('should return invalid_nip for a KSeF number with a bad NIP and valid checksum', () => {
			expect(validateKsefInvoiceNumber(buildV1CompactKsef(INVALID_NIP, v1Date, technicalPart))).toEqual({
				isValid: false,
				reason: KsefErrorReason.InvalidNip,
			});
		});

		it('should return invalid_date for a non-existent calendar date', () => {
			expect(validateKsefInvoiceNumber(buildV1CompactKsef(VALID_NIP, '20230229', technicalPart))).toEqual({
				isValid: false,
				reason: KsefErrorReason.InvalidDate,
			});
		});

		it('should return date_in_the_future for a future issue date', () => {
			const futureDate = new Date();
			futureDate.setDate(futureDate.getDate() + 7);

			expect(validateKsefInvoiceNumber(buildV2CompactKsef(VALID_NIP, formatDatePart(futureDate), technicalPart))).toEqual({
				isValid: false,
				reason: KsefErrorReason.DateInTheFuture,
			});
		});

		it('should return invalid_checksum when the checksum does not match', () => {
			const validKsef = buildV2CompactKsef(VALID_NIP, v2Date, technicalPart);
			const invalidChecksum = validKsef.slice(-2) === '00' ? 'ff' : '00';
			const invalidChecksumKsef = `${validKsef.slice(0, -2)}${invalidChecksum}`;

			expect(validateKsefInvoiceNumber(invalidChecksumKsef)).toEqual({
				isValid: false,
				reason: KsefErrorReason.InvalidChecksum,
			});
		});

		it('should support the documented legacy v1 format with an extra dash in the technical section', () => {
			expect(validateKsefInvoiceNumber(buildV1DashedKsef(VALID_NIP, preFa2Date, technicalPart))).toEqual({
				isValid: true,
			});
		});

		it('should reject uppercase technical data when the checksum was created for lowercase input', () => {
			const lowercaseKsef = buildV2DashedKsef(VALID_NIP, v2Date, technicalPart);
			const uppercaseTechnicalPartKsef = lowercaseKsef.replace(technicalPart, technicalPart.toUpperCase());

			expect(validateKsefInvoiceNumber(uppercaseTechnicalPartKsef)).toEqual({
				isValid: false,
				reason: KsefErrorReason.InvalidChecksum,
			});
		});
	});

	describe('isKsefInvoiceNumberValid and isKsefInvoiceNumberInvalid', () => {
		it('should return true for a valid compact v1 KSeF number', () => {
			expect(isKsefInvoiceNumberValid(buildV1CompactKsef(VALID_NIP, v1Date, technicalPart))).toBe(true);
		});

		it('should return false for an invalid KSeF number and mirror the invalid helper', () => {
			const validKsef = buildV2CompactKsef(VALID_NIP, v2Date, technicalPart);
			const invalidKsef = `${validKsef.slice(0, -1)}${validKsef.endsWith('0') ? '1' : '0'}`;

			expect(isKsefInvoiceNumberValid(invalidKsef)).toBe(false);
			expect(isKsefInvoiceNumberInvalid(invalidKsef)).toBe(true);
		});

		it('should return true for the documented dashed legacy format', () => {
			expect(isKsefInvoiceNumberValid(buildV1DashedKsef(VALID_NIP, preFa2Date, technicalPart))).toBe(true);
			expect(isKsefInvoiceNumberInvalid(buildV1DashedKsef(VALID_NIP, preFa2Date, technicalPart))).toBe(false);
		});
	});

	describe('getKsefInvoiceNumberNip', () => {
		it('should extract the NIP from a valid KSeF number in strict mode', () => {
			expect(getKsefInvoiceNumberNip(buildV2CompactKsef(VALID_NIP, v2Date, technicalPart), true)).toBe(VALID_NIP);
		});

		it('should return null in strict mode for an invalid KSeF number', () => {
			expect(getKsefInvoiceNumberNip('invalid-ksef-number', true)).toBeNull();
		});

		it('should extract the first 10 characters in non-strict mode without validating', () => {
			expect(getKsefInvoiceNumberNip('1234567890-not-even-close')).toBe('1234567890');
		});

		it('should extract the NIP from the documented dashed legacy format in strict mode', () => {
			expect(getKsefInvoiceNumberNip(buildV1DashedKsef(VALID_NIP, preFa2Date, technicalPart), true)).toBe(VALID_NIP);
		});
	});

	describe('getKsefDate', () => {
		it('should return the UTC date for a valid KSeF number in strict mode', () => {
			expectUtcDate(getKsefDate(buildV2CompactKsef(VALID_NIP, v2Date, technicalPart), true), 2026, 2, 15);
		});

		it('should return null in strict mode for an invalid KSeF number', () => {
			expect(getKsefDate('bad-ksef', true)).toBeNull();
		});

		it('should parse the date in non-strict mode without requiring a valid checksum', () => {
			expectLocalDate(getKsefDate('1234563218-20250115-xxxxxxxxxxxx-zz'), 2025, 1, 15);
		});

		it('should return null in non-strict mode when no date-like fragment is present', () => {
			expect(getKsefDate('not-a-ksef-number')).toBeNull();
		});

		it('should return the legacy v1 date in strict mode for the documented dashed format', () => {
			expectUtcDate(getKsefDate(buildV1DashedKsef(VALID_NIP, preFa2Date, technicalPart), true), 2023, 8, 31);
		});
	});

	describe('formatKsefInvoiceNumber', () => {
		it('should return the original value for an invalid KSeF number', () => {
			expect(formatKsefInvoiceNumber('invalid-ksef-number')).toBe('invalid-ksef-number');
		});

		it('should format a valid compact v2 KSeF number with separators', () => {
			expect(formatKsefInvoiceNumber(buildV2CompactKsef(VALID_NIP, v2Date, technicalPart))).toBe(
				buildV2DashedKsef(VALID_NIP, v2Date, technicalPart)
			);
		});

		it('should preserve the extra technical dash for legacy v1 dates before FA(2)', () => {
			expect(formatKsefInvoiceNumber(buildV1CompactKsef(VALID_NIP, preFa2Date, technicalPart))).toBe(
				buildV1DashedKsef(VALID_NIP, preFa2Date, technicalPart)
			);
		});

		it('should format a post-FA(2) version 1 KSeF number without the extra technical dash', () => {
			expect(formatKsefInvoiceNumber(buildV1CompactKsef(VALID_NIP, v1Date, technicalPart))).toBe(
				`${VALID_NIP}-${v1Date}-${technicalPart}-${calculateChecksumOld(VALID_NIP, v1Date, technicalPart)}`
			);
		});
	});
});
