import { describe, expect, it } from "vitest";
import { bearerMatches, isAllowedEmail, missingAuthEnv, parseAllowedEmails } from "./settings";

describe("auth settings", () => {
  it("parses the allowed emails list (commas/spaces, case-insensitive)", () => {
    expect([...parseAllowedEmails(" Me@Gmail.com, wife@gmail.com\nfriend@gmail.com;")]).toEqual([
      "me@gmail.com",
      "wife@gmail.com",
      "friend@gmail.com",
    ]);
    expect(parseAllowedEmails(undefined).size).toBe(0);
  });

  it("allows only listed emails", () => {
    const raw = "me@gmail.com,wife@gmail.com";
    expect(isAllowedEmail("ME@gmail.com", raw)).toBe(true);
    expect(isAllowedEmail("stranger@gmail.com", raw)).toBe(false);
    expect(isAllowedEmail(null, raw)).toBe(false);
    expect(isAllowedEmail("me@gmail.com", "")).toBe(false);
  });

  it("checks the bearer token", () => {
    expect(bearerMatches("Bearer s3cret", "s3cret")).toBe(true);
    expect(bearerMatches("Bearer wrong", "s3cret")).toBe(false);
    expect(bearerMatches("s3cret", "s3cret")).toBe(false);
    expect(bearerMatches(null, "s3cret")).toBe(false);
    expect(bearerMatches("Bearer ", "")).toBe(false); // no token configured -> never matches
  });

  it("lists missing required variables", () => {
    expect(missingAuthEnv({ BETTER_AUTH_SECRET: "x", MCP_TOKEN: " " })).toEqual([
      "BETTER_AUTH_URL",
      "GOOGLE_CLIENT_ID",
      "GOOGLE_CLIENT_SECRET",
      "ALLOWED_EMAILS",
      "MCP_TOKEN",
    ]);
  });
});
