import { DateTime } from 'luxon';

export { DateTime };

/**
 * AnyTimeValue represents any type that can be accepted as time by the library.
 * It can be :
 *   A Date object
 *   A Unix timestamp (js with miliseconds)
 *   A protobuf Timestamp object from google/protobuf/timestamp.proto
 *   A luxon DateTime object
 *   A ISO-8601 string of the date
 */
export type AnyTimeValue = Date | DateTime | number | string;
