/**
 * The type of an optional callback that a caller supplies, for a member
 * declared `name?: BivariantCallback<[...], Result> | undefined`.
 *
 * It is a method's type used as a property type, because each form alone
 * gives up one thing these members need:
 *
 * 1. Parameter variance. A function-typed property compares parameters
 *    contravariantly, so it rejects a callback whose parameter is narrower
 *    than the one declared. A method compares them bivariantly and accepts
 *    it. The case that requires this is mermaid: its `bindFunctions` is
 *    `(element: Element) => void`, we declare `(element: object) => void`,
 *    and mermaid's own module must still be accepted as an engine. Callbacks
 *    that were methods before keep accepting what they accepted.
 * 2. `exactOptionalPropertyTypes`. Not passing one of these and passing
 *    `undefined` mean the same thing, and a caller forwards them as it gets
 *    them: `bindFunctions: inner.bindFunctions`, `onOpenChange: props.onOpenChange`.
 *    Only a property can be declared `| undefined`; an optional method
 *    (`name?(): void`) cannot, and rejects such a value under that option.
 *
 * Reading the type of a method out of an object type keeps the method's
 * parameter comparison, and the result can be used as a property type.
 * `bivarianceHack` is the name `@types/react` gives the same construction.
 */
export type BivariantCallback<Parameters extends readonly unknown[], Result> = {
  bivarianceHack(...parameters: Parameters): Result;
}['bivarianceHack'];
