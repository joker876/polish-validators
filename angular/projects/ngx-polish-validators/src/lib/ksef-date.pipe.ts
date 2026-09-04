import { Pipe, PipeTransform } from '@angular/core';
import { getKsefDate } from 'polish-validators';

/**
 * Pipe that retrieves the date from a KSeF invoice number version 1.0 or 2.0 using the
 * `getKsefDate` function from the polish-validators library.
 *
 * Supported formats:
 * ```
 * // KSeF 1.0:
 *   '9999999999-RRRRMMDD-FFFFFF-FFFFFF-FF'   // 36 characters
 *   '9999999999-RRRRMMDD-FFFFFFFFFFFF-FF'    // 35 characters
 * // KSeF 2.0:
 *   '9999999999-RRRRMMDD-FFFFFFFFFFFF-FF'    // 35 characters
 * ```
 *
 * @example
 * {{ "1234563218-20260201-abcdef123456-90" | ksefDate }}
 * // returns
 * new Date("2026-02-01")
 */
@Pipe({
  name: 'ksefDate',
})
export class KsefDatePipe implements PipeTransform {
  /**
   * Transforms the provided KSeF invoice number by extracting the date.
   *
   * @param {string} ksef - The KSeF invoice number as a string.
   * @returns {Date | null} The date extracted from the KSeF invoice number, or `null` if the format is invalid.
   */
  transform(ksef: string, strict: boolean = false): Date | null {
    try {
      return getKsefDate(ksef, strict);
    } catch (error) {
      return null;
    }
  }
}
