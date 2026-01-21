import { describe, it, expect } from "vitest";
import { AxiosError, AxiosHeaders, InternalAxiosRequestConfig } from "axios";
import { handleApiError } from "./utils.js";

// Helper to create AxiosError with response
function createAxiosError(
  status: number,
  data?: { error?: { code?: string; message?: string } }
): AxiosError {
  const config: InternalAxiosRequestConfig = {
    headers: new AxiosHeaders(),
  };
  const error = new AxiosError("Request failed", undefined, config);
  error.response = {
    status,
    statusText: "Error",
    headers: {},
    config,
    data,
  };
  return error;
}

// Helper to create AxiosError with code (network errors)
function createNetworkError(code: string): AxiosError {
  const config: InternalAxiosRequestConfig = {
    headers: new AxiosHeaders(),
  };
  const error = new AxiosError("Network error", code, config);
  return error;
}

describe("handleApiError", () => {
  describe("HTTP response errors", () => {
    it("handles 401 MISSING_API_KEY", () => {
      const error = createAxiosError(401, {
        error: { code: "MISSING_API_KEY", message: "API key required" },
      });
      const result = handleApiError(error);
      expect(result).toContain("API key not provided");
      expect(result).toContain("SKILLSMP_API_KEY");
    });

    it("handles 401 INVALID_API_KEY", () => {
      const error = createAxiosError(401, {
        error: { code: "INVALID_API_KEY", message: "Invalid key" },
      });
      const result = handleApiError(error);
      expect(result).toContain("Invalid API key");
      expect(result).toContain("SKILLSMP_API_KEY");
    });

    it("handles 401 with unknown error code", () => {
      const error = createAxiosError(401, {
        error: { message: "Custom auth error" },
      });
      const result = handleApiError(error);
      expect(result).toContain("Authentication failed");
      expect(result).toContain("Custom auth error");
    });

    it("handles 401 with no error message", () => {
      const error = createAxiosError(401, {});
      const result = handleApiError(error);
      expect(result).toContain("Authentication failed");
      expect(result).toContain("Unknown auth error");
    });

    it("handles 400 bad request with message", () => {
      const error = createAxiosError(400, {
        error: { message: "Invalid query parameter" },
      });
      const result = handleApiError(error);
      expect(result).toContain("Bad request");
      expect(result).toContain("Invalid query parameter");
    });

    it("handles 400 bad request without message", () => {
      const error = createAxiosError(400, {});
      const result = handleApiError(error);
      expect(result).toContain("Bad request");
      expect(result).toContain("Check your query parameters");
    });

    it("handles 429 rate limit", () => {
      const error = createAxiosError(429);
      const result = handleApiError(error);
      expect(result).toContain("Rate limit exceeded");
      expect(result).toContain("wait");
    });

    it("handles 500 server error", () => {
      const error = createAxiosError(500);
      const result = handleApiError(error);
      expect(result).toContain("SkillsMP server error");
      expect(result).toContain("try again later");
    });

    it("handles unknown status codes with message", () => {
      const error = createAxiosError(503, {
        error: { message: "Service unavailable" },
      });
      const result = handleApiError(error);
      expect(result).toContain("503");
      expect(result).toContain("Service unavailable");
    });

    it("handles unknown status codes without message", () => {
      const error = createAxiosError(502);
      const result = handleApiError(error);
      expect(result).toContain("502");
      expect(result).toContain("Unknown error");
    });

    it("handles 404 not found", () => {
      const error = createAxiosError(404, {
        error: { message: "Resource not found" },
      });
      const result = handleApiError(error);
      expect(result).toContain("404");
      expect(result).toContain("Resource not found");
    });
  });

  describe("network errors", () => {
    it("handles ECONNABORTED (timeout)", () => {
      const error = createNetworkError("ECONNABORTED");
      const result = handleApiError(error);
      expect(result).toContain("timed out");
      expect(result).toContain("try again");
    });

    it("handles ENOTFOUND (DNS failure)", () => {
      const error = createNetworkError("ENOTFOUND");
      const result = handleApiError(error);
      expect(result).toContain("Cannot connect");
      expect(result).toContain("network");
    });

    it("handles ECONNREFUSED", () => {
      const error = createNetworkError("ECONNREFUSED");
      const result = handleApiError(error);
      expect(result).toContain("Cannot connect");
      expect(result).toContain("network");
    });

    it("handles ETIMEDOUT", () => {
      const error = createNetworkError("ETIMEDOUT");
      // ETIMEDOUT is not explicitly handled, should fall through
      const result = handleApiError(error);
      expect(result).toContain("Error");
    });
  });

  describe("non-Axios errors", () => {
    it("handles generic Error objects", () => {
      const error = new Error("Something went wrong");
      const result = handleApiError(error);
      expect(result).toContain("Something went wrong");
      expect(result).toContain("Error:");
    });

    it("handles Error with empty message", () => {
      const error = new Error("");
      const result = handleApiError(error);
      expect(result).toBe("Error: ");
    });

    it("handles string errors", () => {
      const result = handleApiError("string error");
      expect(result).toContain("Unexpected error");
      expect(result).toContain("string error");
    });

    it("handles number errors", () => {
      const result = handleApiError(42);
      expect(result).toContain("Unexpected error");
      expect(result).toContain("42");
    });

    it("handles null", () => {
      const result = handleApiError(null);
      expect(result).toContain("Unexpected error");
      expect(result).toContain("null");
    });

    it("handles undefined", () => {
      const result = handleApiError(undefined);
      expect(result).toContain("Unexpected error");
      expect(result).toContain("undefined");
    });

    it("handles object without message", () => {
      const result = handleApiError({ foo: "bar" });
      expect(result).toContain("Unexpected error");
    });
  });
});
