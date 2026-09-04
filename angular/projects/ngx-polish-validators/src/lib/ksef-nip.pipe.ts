import { Pipe, PipeTransform } from '@angular/core';
import { getKsefInvoiceNumberNip } from 'polish-validators';

/**
 * Pipe that retrieves the NIP (tax identification number) from a KSeF invoice number version 1.0 or 2.0 using the
 * `getKsefInvoiceNumberNip` function from the polish-validators library.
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
 * {{ "1234563218-20260201-abcdef123456-90" | ksefNip }}
 * // returns
 * "1234563218"
 */
@Pipe({
  name: 'ksefNip',
})
export class KsefNipPipe implements PipeTransform {
  /**
   * Transforms the provided KSeF invoice number by extracting the NIP.
   *
   * @param {string} ksef - The KSeF invoice number as a string.
   * @param {boolean} strict - If `true`, the pipe will validate the KSeF invoice number format and return `null` for invalid formats. If `false`, it will attempt to extract the NIP even from invalid formats.
   * @returns {string | null} The NIP extracted from the KSeF invoice number, or `null` if the format is invalid.
   */
  transform(ksef: string, strict: boolean = false): string | null {
    try {
      return getKsefInvoiceNumberNip(ksef, strict);
    } catch (error) {
      return null;
    }
  }
}
