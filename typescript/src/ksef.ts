import { removeDashes } from './_utils';
import { isNipInvalid } from './nip';

const KSEF_V1_REGEX =
  /^(\d{10})-?(2\d{3}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01]))-?([\da-f]{6})-([\da-f]{6})-?([\da-f]{2})$/i;
const KSEF_COMPACT_REGEX =
  /^(\d{10})(2\d{3}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01]))([\da-f]{12})([\da-f]{2})$/i;

const KSEF_MIN_DATE = new Date('2020-01-01');
const KSEF_MAX_DATE = new Date();
const KSEF_2_START_DATE = new Date('2026-02-01');
const KSEF_1_FA2_START_DATE = new Date('2023-09-01');

export const KsefVersion = {
  V1: '1.0',
  V2: '2.0',
} as const;
export type KsefVersion = (typeof KsefVersion)[keyof typeof KsefVersion];

export const KsefErrorReason = {
  InvalidFormat: 'invalid_format',
  InvalidNip: 'invalid_nip',
  InvalidDate: 'invalid_date',
  DateTooEarly: 'date_too_early',
  DateInTheFuture: 'date_in_the_future',
  InvalidChecksum: 'invalid_checksum',
} as const;
export type KsefErrorReason = (typeof KsefErrorReason)[keyof typeof KsefErrorReason];

export type KsefValidationResult =
  | {
      isValid: true;
    }
  | {
      isValid: false;
      reason: KsefErrorReason;
    };

function calculateChecksumOld(nip: string, date: string, random: string): string {
  let value = 1;
  for (let i = 0; i < nip.length; i++) {
    const digit = parseInt(nip.charAt(i), 10);
    value = value * 3 + digit;
  }
  for (let i = 0; i < date.length; i++) {
    const digit = parseInt(date.charAt(i), 10);
    value = value * 3 + digit;
  }
  for (let i = 0; i < random.length; i += 2) {
    const hex = parseInt(random.slice(i, i + 2), 16);
    value = value * 3 + hex;
  }
  const expectedChecksum = (value % 256).toString(16).padStart(2, '0');
  return expectedChecksum;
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

  return crc.toString(16).toUpperCase().padStart(2, '0');
}

type KsefDateValidationResult =
  | {
      date: Date;
    }
  | {
      date: null;
      reason: KsefErrorReason;
    };

type ParsedKsefInvoiceNumber = {
  nip: string;
  dateText: string;
  technicalPart: string;
  checksum: string;
  version?: KsefVersion;
};

function validateKsefDate(value: string): KsefDateValidationResult {
  const year = Number(value.substring(0, 4));
  const month = Number(value.substring(4, 6));
  const day = Number(value.substring(6, 8));

  if (year < 2020 || year > 9999) {
    return { date: null, reason: KsefErrorReason.InvalidDate };
  }

  if (month < 1 || month > 12) {
    return { date: null, reason: KsefErrorReason.InvalidDate };
  }

  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();

  if (day < 1 || day > daysInMonth) {
    return { date: null, reason: KsefErrorReason.InvalidDate };
  }

  const date = new Date(Date.UTC(year, month - 1, day));

  if (date < KSEF_MIN_DATE) {
    return { date: null, reason: KsefErrorReason.DateTooEarly };
  }
  if (date > KSEF_MAX_DATE) {
    return { date: null, reason: KsefErrorReason.DateInTheFuture };
  }
  return { date };
}

function parseKsefInvoiceNumber(ksef: string): ParsedKsefInvoiceNumber | null {
  const dashedV1Match = ksef.match(KSEF_V1_REGEX);

  if (dashedV1Match) {
    return {
      nip: dashedV1Match[1],
      dateText: dashedV1Match[2],
      technicalPart: dashedV1Match[3] + dashedV1Match[4],
      checksum: dashedV1Match[5],
      version: KsefVersion.V1,
    };
  }

  const compactKsef = removeDashes(ksef);
  const compactMatch = compactKsef.match(KSEF_COMPACT_REGEX);

  if (!compactMatch) {
    return null;
  }

  return {
    nip: compactMatch[1],
    dateText: compactMatch[2],
    technicalPart: compactMatch[3],
    checksum: compactMatch[4],
  };
}

export function validateKsefInvoiceNumber(ksef: string): KsefValidationResult {
  const parsedKsef = parseKsefInvoiceNumber(ksef);

  if (!parsedKsef) {
    return { isValid: false, reason: KsefErrorReason.InvalidFormat };
  }

  const { nip, dateText, technicalPart, checksum } = parsedKsef;
  let version = parsedKsef.version;

  const result = validateKsefDate(dateText);
  if (!result.date) {
    return { isValid: false, reason: result.reason ?? KsefErrorReason.InvalidDate };
  }

  version ??= result.date >= KSEF_2_START_DATE ? KsefVersion.V2 : KsefVersion.V1;

  if (isNipInvalid(nip)) {
    return { isValid: false, reason: KsefErrorReason.InvalidNip };
  }

  const expectedChecksum =
    version === KsefVersion.V1
      ? calculateChecksumOld(nip, dateText, technicalPart)
      : calculateChecksumCRC8(nip, dateText, technicalPart);

  if (expectedChecksum.toLowerCase() !== checksum.toLowerCase()) {
    return { isValid: false, reason: KsefErrorReason.InvalidChecksum };
  }

  return { isValid: true };
}

/**
 * Validates a KSeF invoice number version 1.0 or 2.0.
 *
 * Supported formats:
 * ```
 * // KSeF 1.0:
 *   '9999999999-RRRRMMDD-FFFFFF-FFFFFF-FF'   // 36 characters
 *   '9999999999-RRRRMMDD-FFFFFFFFFFFF-FF'    // 35 characters
 *
 * // KSeF 2.0:
 *   '9999999999-RRRRMMDD-FFFFFFFFFFFF-FF'    // 35 characters
 * ```
 * @param {string} ksef - The KSeF invoice number as a string, which may include dashes.
 * @returns {boolean} `true` if the KSeF invoice number is valid; `false` otherwise.
 */
export function isKsefInvoiceNumberValid(ksef: string): boolean {
  const validationResult = validateKsefInvoiceNumber(ksef);
  return validationResult.isValid;
}

/**
 * Validates a KSeF invoice number version 1.0 or 2.0.
 *
 * Supported formats:
 * ```
 * // KSeF 1.0:
 *   '9999999999-RRRRMMDD-FFFFFF-FFFFFF-FF'   // 36 characters
 *   '9999999999-RRRRMMDD-FFFFFFFFFFFF-FF'    // 35 characters
 *
 * // KSeF 2.0:
 *   '9999999999-RRRRMMDD-FFFFFFFFFFFF-FF'    // 35 characters
 * ```
 * @param {string} ksef - The KSeF invoice number as a string, which may include dashes.
 * @returns {boolean} `true` if the KSeF invoice number is invalid; `false` otherwise.
 */
export const isKsefInvoiceNumberInvalid = (ksef: string) => !isKsefInvoiceNumberValid(ksef);

/**
 * Extracts the NIP (tax identification number) from a KSeF invoice number version 1.0 or 2.0.
 *
 * Supported formats:
 * ```
 * // KSeF 1.0:
 *   '9999999999-RRRRMMDD-FFFFFF-FFFFFF-FF'   // 36 characters
 *   '9999999999-RRRRMMDD-FFFFFFFFFFFF-FF'    // 35 characters
 * // KSeF 2.0:
 *   '9999999999-RRRRMMDD-FFFFFFFFFFFF-FF'    // 35 characters
 * ```
 * @param ksef - The KSeF invoice number as a string, which may include dashes.
 * @param strict - If `true`, the function will validate the KSeF invoice number format and return `null` for invalid formats. If `false`, it will attempt to extract the NIP even from invalid formats.
 * @returns {string | null} The NIP extracted from the KSeF invoice number, or `null` if the format is invalid.
 */
export function getKsefInvoiceNumberNip(ksef: string, strict: boolean = false): string | null {
  if (strict) {
    if (!isKsefInvoiceNumberValid(ksef)) {
      return null;
    }

    return parseKsefInvoiceNumber(ksef)?.nip ?? null;
  }

  ksef = removeDashes(ksef);

  return ksef.substring(0, 10);
}

const KSEF_DATE_REGEX = /^\d{10}?-?(2\d{3}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01]))/;

/**
 * Retrieves the date from a KSeF invoice number version 1.0 or 2.0.
 *
 * Supported formats:
 * ```
 * // KSeF 1.0:
 *   '9999999999-RRRRMMDD-FFFFFF-FFFFFF-FF'   // 36 characters
 *   '9999999999-RRRRMMDD-FFFFFFFFFFFF-FF'    // 35 characters
 * // KSeF 2.0:
 *   '9999999999-RRRRMMDD-FFFFFFFFFFFF-FF'    // 35 characters
 * ```
 * @param ksef - The KSeF invoice number as a string, which may include dashes.
 * @param strict - If `true`, the function will validate the KSeF invoice number format and return `null` for invalid formats. If `false`, it will attempt to extract the date even from invalid formats.
 * @returns {Date | null} The date extracted from the KSeF invoice number, or `null` if the format is invalid.
 */
export function getKsefDate(ksef: string, strict: boolean = false): Date | null {
  if (strict) {
    if (!isKsefInvoiceNumberValid(ksef)) {
      return null;
    }

    const dateText = parseKsefInvoiceNumber(ksef)?.dateText;

    if (!dateText) {
      return null;
    }

    return validateKsefDate(dateText).date;
  }

  ksef = removeDashes(ksef);

  const match = ksef.match(KSEF_DATE_REGEX);
  if (!match) {
    return null;
  }
  const dateText = match[1];
  const year = Number(dateText.substring(0, 4));
  const month = Number(dateText.substring(4, 6));
  const day = Number(dateText.substring(6, 8));
  return new Date(year, month - 1, day);
}

/**
 * Formats a KSeF invoice number version 1.0 or 2.0 by adding dashes in the appropriate places.
 *
 * Supported formats:
 * ```
 * // KSeF 1.0:
 *   '9999999999-RRRRMMDD-FFFFFF-FFFFFF-FF'   // 36 characters
 *   '9999999999-RRRRMMDD-FFFFFFFFFFFF-FF'    // 35 characters
 * // KSeF 2.0:
 *   '9999999999-RRRRMMDD-FFFFFFFFFFFF-FF'    // 35 characters
 * ```
 * @param ksef - The KSeF invoice number as a string, which may include dashes.
 * @returns {string} The formatted KSeF invoice number with dashes.
 */
export function formatKsefInvoiceNumber(ksef: string): string {
  if (!isKsefInvoiceNumberValid(ksef)) {
    return ksef;
  }

  const parsedKsef = parseKsefInvoiceNumber(ksef);

  if (!parsedKsef) {
    return ksef;
  }

  const { nip, dateText, technicalPart, checksum } = parsedKsef;
  const date = validateKsefDate(dateText).date;
  const version = parsedKsef.version ?? (date && date >= KSEF_2_START_DATE ? KsefVersion.V2 : KsefVersion.V1);

  if (version === KsefVersion.V1 && date && date < KSEF_1_FA2_START_DATE) {
    return `${nip}-${dateText}-${technicalPart.slice(0, 6)}-${technicalPart.slice(6)}-${checksum}`;
  }

  return `${nip}-${dateText}-${technicalPart}-${checksum}`;
}
