import { describe, expect, it } from 'vitest';
import { assertDisposableTestDatabase } from './global-setup.js';

// Regression guard: the integration suites TRUNCATE every user table, so they must never run
// against a database that could hold real data.
describe('integration test database guard', () => {
  it('accepts the disposable test databases used locally and in CI', () => {
    expect(() =>
      assertDisposableTestDatabase('postgresql://patriki:patriki-dev-only@127.0.0.1:55418/patriki_test'),
    ).not.toThrow();
    expect(() =>
      assertDisposableTestDatabase('postgresql://u:p@db.internal:5432/patriki_ci_test?sslmode=require'),
    ).not.toThrow();
  });

  it.each([
    'postgresql://patriki:secret@127.0.0.1:55418/patriki',
    'postgresql://patriki:secret@db.example.org:5432/production',
    'postgresql://patriki:secret@127.0.0.1:55418/patriki_test_backup',
    'postgresql://patriki:secret@127.0.0.1:55418/',
  ])('refuses %s', (url) => {
    expect(() => assertDisposableTestDatabase(url)).toThrow(/must end in _test/);
  });

  it('refuses a malformed URL without echoing it', () => {
    expect(() => assertDisposableTestDatabase('not a url with-password')).toThrow(
      /^\[patriki\] TEST_DATABASE_URL is not a valid PostgreSQL URL$/,
    );
  });
});
