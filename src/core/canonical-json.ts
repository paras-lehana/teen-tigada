/**
 * Canonical JSON: equal data always gives equal text, whatever order its keys were written in.
 *
 * Responsibility: sort every object's keys and drop undefined members. The plan passport takes its
 * fingerprint from it, and a saved plan is compared with the page's by it. Boundary: pure.
 */

/** JSON's own spelling of a value that is not an object or array ('null' where JSON has none). */
function scalarJson(value: unknown): string {
  if (value === undefined || typeof value === 'function' || typeof value === 'symbol') {
    return 'null';
  }
  return JSON.stringify(value);
}

/**
 * JSON with every object's keys in sorted order, so equal data always gives equal text.
 * Undefined object members are dropped, as JSON.stringify drops them.
 * @example
 * canonicalJson({ b: 1, a: [2, { d: 3, c: 4 }] }); // '{"a":[2,{"c":4,"d":3}],"b":1}'
 */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map((item: unknown) => canonicalJson(item)).join(',')}]`;
  }
  if (value === null || typeof value !== 'object') return scalarJson(value);
  const members = Object.entries(value)
    .filter(([, member]) => member !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([key, member]) => `${JSON.stringify(key)}:${canonicalJson(member)}`);
  return `{${members.join(',')}}`;
}
