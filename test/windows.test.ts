import { describe, expect, it } from "vitest";
import { parseProviders, windowLabel } from "../server";

describe("windowLabel", () => {
  it.each([
    ["Antigravity 5-hour", { label: "Gemini Models: Five Hour Limit", model: "Gemini", kind: "five-hour" }, "5h_model:Gemini"],
    ["Antigravity weekly", { label: "Gemini Models: Weekly Limit", model: "Gemini", kind: "weekly" }, "week_model:Gemini"],
    ["Claude session", { label: "Current session", kind: "five-hour" }, "5h"],
    ["Claude weekly", { label: "Weekly limit", kind: "weekly" }, "week_all"],
    ["Claude weekly for one model", { label: "Fable", model: "fable", kind: "weekly" }, "week_model:Fable"],
    ["a session of another length (Codex Free)", { label: "Current session", kind: "custom" }, "limit"],
    ["another named window", { label: "Monthly", kind: "custom" }, "Monthly"],
    ["another window of a model", { label: "Gemini daily", model: "Gemini", kind: "custom" }, "Gemini daily"],
    ["no kind: session", { label: "Current session" }, "5h"],
    ["no kind: five hour", { label: "Five Hour Limit", model: "Gemini" }, "5h_model:Gemini"],
    ["no kind: weekly", { label: "Weekly limit" }, "week_all"],
    ["no kind: model only", { label: "Opus", model: "opus" }, "week_model:Opus"],
    ["nothing at all", {}, "limit"],
    ["wrong types", { label: 5, kind: null, model: 7 }, "limit"],
  ])("%s", (_name, window, expected) => {
    expect(windowLabel(window)).toBe(expected);
  });
});

describe("parseProviders", () => {
  it("keeps the weekly and 5-hour windows of each Antigravity group apart", () => {
    const [provider] = parseProviders(
      {
        "acp-antigravity": {
          status: "ok",
          windows: [
            { label: "Gemini Models: Weekly Limit", usedPercent: 67.89, resetsAt: "2027-01-04T15:22:34Z", model: "Gemini", kind: "weekly" },
            { label: "Gemini Models: Five Hour Limit", usedPercent: 100, resetsAt: "2026-12-31T13:27:57Z", model: "Gemini", kind: "five-hour" },
            { label: "Claude and GPT models: Weekly Limit", usedPercent: 0, resetsAt: null, model: "Claude and GPT", kind: "weekly" },
            { label: "Claude and GPT models: Five Hour Limit", usedPercent: 0, resetsAt: null, model: "Claude and GPT", kind: "five-hour" },
          ],
        },
      },
      null,
    );
    expect(provider?.windows.map((w) => [w.label, w.usedPercent, w.resetsAt])).toEqual([
      ["week_model:Gemini", 67.89, Date.parse("2027-01-04T15:22:34Z")],
      ["5h_model:Gemini", 100, Date.parse("2026-12-31T13:27:57Z")],
      ["week_model:Claude and GPT", 0, null],
      ["5h_model:Claude and GPT", 0, null],
    ]);
  });

  it("drops windows without a usable percent and survives malformed answers", () => {
    const [provider] = parseProviders({ codex: { status: "ok", windows: [null, { label: "x" }, { label: "y", usedPercent: NaN }] } }, null);
    expect(provider?.windows).toEqual([]);
    expect(parseProviders(null, null)).toEqual([]);
    expect(parseProviders({ codex: null }, null)[0]?.status).toBe("error");
  });
});
