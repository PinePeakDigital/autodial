import React from "react";
import {createRoot} from "react-dom/client";
import * as Sentry from "@sentry/react";
import "./index.css";
import App from "./App";
import {redactToken} from "./lib/redactToken";
import {QueryClient, QueryClientProvider} from "@tanstack/react-query";
import {takeCredentialsFromUrl} from "./lib/browser";

// Before Sentry starts, so the token never reaches an event.
takeCredentialsFromUrl();

// Redacts the token in place from a breadcrumb's URL attributes. Sentry 11
// records a fetch URL's query separately as `url.query`, so scrub both keys.
// Mutates rather than copying, because the SDK reads the same object after.
const redactBreadcrumbUrls = (breadcrumb: Sentry.Breadcrumb): void => {
  const data = breadcrumb.data;
  if (!data) return;
  for (const key of ["url", "url.query"]) {
    if (typeof data[key] === "string") {
      data[key] = redactToken(data[key]);
    }
  }
};

// No-op unless a DSN is configured (VITE_SENTRY_DSN build var).
if (import.meta.env.VITE_SENTRY_DSN) {
  Sentry.init({
    dsn: import.meta.env.VITE_SENTRY_DSN,
    tracesSampleRate: 0,
    // Sentry 11 replaced sendDefaultPii with dataCollection, whose unset
    // defaults collect more. These keep the v10 sendDefaultPii:false behavior.
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpBodies: [],
      urlQueryParams: {deny: ["forwarded", "-ip", "remote-", "via", "-user"]},
    },
    beforeBreadcrumb(breadcrumb) {
      redactBreadcrumbUrls(breadcrumb);
      return breadcrumb;
    },
    // After the Beeminder OAuth redirect the token sits in the URL bar, which
    // Sentry copies onto every event; scrub it before anything is sent.
    beforeSend(event) {
      if (event.request?.url) {
        event.request.url = redactToken(event.request.url);
      }
      if (event.request?.data) {
        event.request.data = "[REDACTED]";
      }
      if (typeof event.request?.query_string === "string") {
        event.request.query_string = redactToken(event.request.query_string);
      }
      // Navigation breadcrumbs keep URLs in from/to (not url); b.data is `any`,
      // so guard the type before scrubbing to avoid throwing in beforeSend.
      event.breadcrumbs?.forEach((b) => {
        redactBreadcrumbUrls(b);
        for (const key of ["from", "to"]) {
          if (typeof b.data?.[key] === "string") {
            b.data[key] = redactToken(b.data[key]);
          }
        }
      });
      return event;
    },
  });
}

const queryClient = new QueryClient();

createRoot(document.getElementById("root") as HTMLElement).render(
    <React.StrictMode>
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>
    </React.StrictMode>,
);
