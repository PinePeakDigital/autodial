import {readFileSync} from "node:fs";

// Importing index.tsx would mount the app, so check the source instead: the
// token must leave the URL before Sentry starts recording it.
describe("index", () => {
  it("takes credentials from the URL before Sentry starts", () => {
    const src = readFileSync("src/index.tsx", "utf8");
    const take = src.indexOf("takeCredentialsFromUrl();");
    expect(take).toBeGreaterThan(-1);
    expect(take).toBeLessThan(src.indexOf("Sentry.init("));
  });

  // Sentry 11 collects user info and cookies unless dataCollection says not to.
  it("keeps Sentry's personal-data collection switched off", () => {
    const src = readFileSync("src/index.tsx", "utf8");
    const flags = [
      "userInfo:\\s*false",
      "cookies:\\s*false",
      "httpBodies:\\s*\\[\\]",
    ];
    const body = flags.join("[^}]*");
    const pattern = new RegExp(`dataCollection:\\s*\\{\\s*${body}`);
    expect(src).toMatch(pattern);
  });

  it("scrubs breadcrumb and query-string URLs like the Workers do", () => {
    const src = readFileSync("src/index.tsx", "utf8");
    expect(src).toMatch(/urlQueryParams:\s*\{deny:/);
    const hook = /beforeBreadcrumb\([^)]*\)\s*\{\s*redactBreadcrumbUrls\(/;
    expect(src).toMatch(hook);
    expect(src).toContain("url.query");
    expect(src).toContain("query_string = redactToken(");
  });
});
