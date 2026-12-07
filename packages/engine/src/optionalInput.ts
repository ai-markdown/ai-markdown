/**
 * The shape of a public input whose members all have a default: each one may
 * be left out or passed as `undefined`, and both mean "use the default".
 * `Partial<T>` only allows leaving a member out under `exactOptionalPropertyTypes`.
 */
export type OptionalInput<T> = { [K in keyof T]?: T[K] | undefined };
