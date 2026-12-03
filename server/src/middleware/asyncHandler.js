/**
 * Wraps an asynchronous Express 4 route handler or middleware so any rejected
 * promise is forwarded to Express's global error handler via next(error).
 */
export function asyncHandler(fn) {
  return function wrappedAsyncHandler(req, res, next) {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}
