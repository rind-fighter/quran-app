import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ErrorBoundary from "./ErrorBoundary";
import { translate } from "./i18n";

function Boom(): never {
  throw new Error("render failed");
}

describe("ErrorBoundary", () => {
  beforeEach(() => {
    // React logs the caught error; keep the test output readable.
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders children normally", () => {
    render(
      <ErrorBoundary>
        <p>Reader</p>
      </ErrorBoundary>
    );
    expect(screen.getByText("Reader")).toBeTruthy();
  });

  it("shows a localized fallback when a child throws", () => {
    render(
      <ErrorBoundary>
        <Boom />
      </ErrorBoundary>
    );
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.getByText(translate("en", "error.crash"))).toBeTruthy();
    expect(screen.getByText(translate("en", "error.reload"))).toBeTruthy();
  });
});
