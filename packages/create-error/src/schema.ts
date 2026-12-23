import type { StandardSchemaV1 } from '@standard-schema/spec';

/**
 * A synchronous function that validates `input` and returns the value to use.
 *
 * Throw to reject the input. The thrown value reaches the caller unchanged.
 * The parameter type is the accepted input and the return type is the parsed
 * output, so annotate the parameter.
 *
 * @example
 * ```ts
 * function parseDefinition(input: { code: string }) {
 *   if (typeof input.code !== 'string') {
 *     throw new TypeError('code must be a string');
 *   }
 *
 *   return { code: input.code };
 * }
 * ```
 */
export type ValidationFunction<Input = never, Output = unknown> = (
  input: Input,
) => Output;

/** A Standard Schema object or a custom validation function. */
export type ErrorSchema = StandardSchemaV1 | ValidationFunction;

/**
 * The input accepted by a schema or validation function.
 *
 * Standard Schema is matched first because some schemas are also callable.
 */
export type ErrorSchemaInput<Schema extends ErrorSchema> =
  Schema extends StandardSchemaV1
    ? StandardSchemaV1.InferInput<Schema>
    : Schema extends ValidationFunction<infer Input>
      ? Input
      : never;

/** The value produced by a schema or validation function. */
export type ErrorSchemaOutput<Schema extends ErrorSchema> =
  Schema extends StandardSchemaV1
    ? StandardSchemaV1.InferOutput<Schema>
    : Schema extends ValidationFunction<never, infer Output>
      ? Output
      : never;
