/**
 * Wraps an async Express route handler so rejected promises forward to errorMiddleware.
 */
export function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}
