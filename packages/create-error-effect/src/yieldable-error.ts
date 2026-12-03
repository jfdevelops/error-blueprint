import { Data } from 'effect';

const RuntimeError = Data.Error as unknown as new (arguments_: {
  message: string;
  cause?: unknown;
}) => Error;

/** Adds Effect behavior while keeping native `Error` construction rules. */
export class YieldableError extends RuntimeError {
  constructor(message: string, options?: ErrorOptions) {
    const hasCause = options !== undefined && 'cause' in options;

    super(hasCause ? { message, cause: options.cause } : { message });

    // Effect assigns a falsy cause as an enumerable field. Native errors do not.
    if (hasCause) {
      Object.defineProperty(this, 'cause', {
        configurable: true,
        enumerable: false,
        value: options.cause,
        writable: true,
      });
    }
  }
}
