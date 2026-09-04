import { Pipe, PipeTransform } from '@angular/core';
import { formatKsefInvoiceNumber } from 'polish-validators';

/**
 * Pipe that formats a KSeF invoice number version 1.0 or 2.0 by adding dashes in the appropriate places using the
 * `formatKsefInvoiceNumber` function from the polish-validators library.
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
 * {{ "123456321820260201abcdef12345690" | ksefFormat }}
 * // returns
 * "1234563218-20260201-abcdef123456-90"
 */
@Pipe({
  name: 'ksefFormat',
})
export class KsefFormatPipe implements PipeTransform {
  /**
   * Transforms the provided KSeF invoice number by formatting it with dashes.
   *
   * @param {string} ksef - The KSeF invoice number as a string.
   * @returns {string} The formatted KSeF invoice number with dashes.
   */
  transform(ksef: string): string | null {
    try {
      return formatKsefInvoiceNumber(ksef);
    } catch (error) {
      return null;
    }
  }
}
