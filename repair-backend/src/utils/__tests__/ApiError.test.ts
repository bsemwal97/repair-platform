import { ApiError } from '../ApiError';

describe('ApiError', () => {
  it('badRequest sets status 400 and message', () => {
    const err = ApiError.badRequest('Invalid input', { field: 'email' });
    expect(err.statusCode).toBe(400);
    expect(err.message).toBe('Invalid input');
    expect(err.details).toEqual({ field: 'email' });
    expect(err).toBeInstanceOf(Error);
  });

  it('unauthorized defaults to a sensible message', () => {
    const err = ApiError.unauthorized();
    expect(err.statusCode).toBe(401);
    expect(err.message).toBe('Unauthorized');
  });

  it('unauthorized accepts a custom message', () => {
    const err = ApiError.unauthorized('Token expired');
    expect(err.statusCode).toBe(401);
    expect(err.message).toBe('Token expired');
  });

  it('forbidden sets status 403', () => {
    expect(ApiError.forbidden().statusCode).toBe(403);
  });

  it('notFound sets status 404', () => {
    expect(ApiError.notFound().statusCode).toBe(404);
  });

  it('conflict sets status 409', () => {
    const err = ApiError.conflict('Already exists');
    expect(err.statusCode).toBe(409);
    expect(err.message).toBe('Already exists');
  });

  it('internal defaults to status 500', () => {
    expect(ApiError.internal().statusCode).toBe(500);
  });

  it('preserves a stack trace', () => {
    const err = ApiError.badRequest('test');
    expect(err.stack).toBeDefined();
  });
});
