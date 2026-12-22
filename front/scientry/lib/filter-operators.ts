/**
 * Filter operators accepted by the backend via mongoengine-style `field__op=value`
 * query params (`helpers/data.create_query`). Mirrors Vue `client/src/data/types.ts`.
 *
 * Case-insensitive text ops are the default (D-22). List ops include `nin` / `all` (D-23).
 * `wholeword` / `iwholeword` from Vue are omitted — they are not standard mongoengine ops
 * and are not handled specially on the server.
 */

export type StringQueryOperator =
  | "exact"
  | "iexact"
  | "contains"
  | "icontains"
  | "startswith"
  | "istartswith"
  | "endswith"
  | "iendswith"

export const stringQueryOperators: Record<StringQueryOperator, string> = {
  icontains: "Contains",
  contains: "Contains (case-sensitive)",
  iexact: "Equals",
  exact: "Equals (case-sensitive)",
  istartswith: "Starts with",
  startswith: "Starts with (case-sensitive)",
  iendswith: "Ends with",
  endswith: "Ends with (case-sensitive)",
}

/** Default text operator — case-insensitive contains (D-22). */
export const DEFAULT_TEXT_OPERATOR: StringQueryOperator = "icontains"

export type NumberDateQueryOperator = "lt" | "lte" | "gt" | "gte" | "exact" | "range"

export const numberQueryOperators: Record<Exclude<NumberDateQueryOperator, "range">, string> = {
  exact: "Equals",
  gt: "Greater than",
  gte: "Greater than or equal",
  lt: "Less than",
  lte: "Less than or equal",
}

export type ListQueryOperator = "in" | "nin" | "all"

export const listQueryOperators: Record<ListQueryOperator, string> = {
  in: "Is any of",
  nin: "Is none of",
  all: "Contains all of",
}

export const DEFAULT_LIST_OPERATOR: ListQueryOperator = "in"

/** Known operators, longest first — used when parsing `field__op` URL/API keys. */
export const KNOWN_FILTER_OPERATORS = [
  "icontains",
  "istartswith",
  "iendswith",
  "contains",
  "startswith",
  "endswith",
  "iexact",
  "exact",
  "range",
  "gte",
  "lte",
  "gt",
  "lt",
  "nin",
  "all",
  "in",
] as const

export type KnownFilterOperator = (typeof KNOWN_FILTER_OPERATORS)[number]

export function splitFieldOperator(
  paramKey: string
): { field: string; operator: KnownFilterOperator } | null {
  for (const op of KNOWN_FILTER_OPERATORS) {
    const suffix = `__${op}`
    if (paramKey.endsWith(suffix) && paramKey.length > suffix.length) {
      return {
        field: paramKey.slice(0, -suffix.length),
        operator: op,
      }
    }
  }
  return null
}

export function operatorLabel(operator: string): string {
  if (operator in stringQueryOperators) {
    return stringQueryOperators[operator as StringQueryOperator]
  }
  if (operator in listQueryOperators) {
    return listQueryOperators[operator as ListQueryOperator]
  }
  if (operator in numberQueryOperators) {
    return numberQueryOperators[operator as Exclude<NumberDateQueryOperator, "range">]
  }
  if (operator === "range") return "Between"
  return operator
}
