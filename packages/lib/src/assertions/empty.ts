export function isNull(val: unknown): val is null {
    return val === null;
}

export function isUndefined(val: unknown): val is undefined {
    return typeof val === 'undefined';
}

export function isZero(val: unknown): val is 0 {
    return val === 0;
}

export function isEmptyArray(val: unknown): val is [] {
    return Array.isArray(val) && val.length === 0;
}

export function isEmptyString(val: unknown): val is '' {
    return val === '';
}

export function isNullOrUndefined(val: unknown): val is undefined | null {
    return isNull(val) || isUndefined(val);
}

export function isNullOrUndefinedOrZero(
    val: unknown,
): val is undefined | null | 0 {
    return isNull(val) || isUndefined(val) || isZero(val);
}

export function isNullOrUndefinedOrEmptyArray(
    val: unknown,
): val is undefined | null | [] {
    return isNull(val) || isUndefined(val) || isEmptyArray(val);
}

export function isNullOrUndefinedOrEmptyString(
    val: unknown,
): val is undefined | null | '' {
    return isNull(val) || isUndefined(val) || isEmptyString(val);
}
