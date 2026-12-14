/* Test process preload. Route only the disposable database's reserved .invalid host. */
const originalFetch = globalThis.fetch;
globalThis.fetch = (input, init) => {
  const url = new URL(typeof input === "string" ? input : (input.url ?? input.href));
  if (url.hostname === "api.smartlink.invalid" && url.pathname === "/sql") {
    return originalFetch(process.env.SMARTLINK_TEST_HTTP_ENDPOINT, init);
  }
  return originalFetch(input, init);
};
