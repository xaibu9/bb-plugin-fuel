// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { loadPluginApp, renderSlot } from "@get-bb/plugin-sdk/testing/app";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Limits, LimitWindow, Prefs } from "../src/shared/contract";

const window_ = (label: string, usedPercent: number): LimitWindow => ({ label, usedPercent, resetsAt: null, forecast: null });

const limitsWith = (windows: LimitWindow[]): Limits => ({
  polledAt: 1,
  providers: [{ id: "acp-antigravity", status: "ok", plan: null, windows, message: null, source: "bb", measuredAt: null }],
  providersError: null,
  gemini: { status: "off", groups: [], measuredAt: null, error: null, supported: false },
});

let app: Awaited<ReturnType<typeof loadPluginApp>>;

beforeAll(async () => {
  // jsdom has no layout: give the strip a width, or its popover closes at once.
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 700, 256, 32));
  app = await loadPluginApp(() => import("../app"));
});

/** bb's sidebar footer with its own buttons, as the plugin finds it. */
function mountFooter(): HTMLElement {
  const wrapper = document.createElement("div");
  wrapper.innerHTML = `<div data-sidebar="footer"><ul data-sidebar="menu"><li><button>Notifications</button></li><li><button>Updates</button></li></ul></div>`;
  document.body.append(wrapper);
  return wrapper.querySelector<HTMLElement>('[data-sidebar="footer"]')!;
}

function renderStrip(windows: LimitWindow[], lang: Prefs["lang"] = "en") {
  const prefs: Prefs = { show: {}, accent: "theme", lang };
  return renderSlot(
    app.appOverlays[0]!,
    {},
    {
      pluginId: "fuel-bb",
      rpc: { prefs: () => prefs, limits: () => limitsWith(windows), thread: () => ({ threadId: "-", active: false, context: null }) },
    },
  );
}

const antigravityButton = () => waitFor(() => {
  const button = document.querySelector<HTMLButtonElement>('.lp-seg[data-section="acp-antigravity"]');
  if (button === null) throw new Error("no Antigravity button yet");
  return button;
});

beforeEach(() => {
  document.body.innerHTML = "";
  window.localStorage.clear();
});
afterEach(cleanup);

describe("strip placement", () => {
  it("sits above bb's footer buttons and leaves them visible", async () => {
    const footer = mountFooter();
    renderStrip([window_("5h", 10)]);
    await antigravityButton();

    expect(footer.firstElementChild?.classList.contains("lp-host")).toBe(true);
    expect(footer.querySelectorAll(".lp-strip")).toHaveLength(1);
    expect(getComputedStyle(footer).display).not.toBe("none");
    // getByRole skips elements hidden by CSS.
    expect(within(footer).getByRole("button", { name: "Notifications" })).toBeTruthy();
    expect(within(footer).getByRole("button", { name: "Updates" })).toBeTruthy();
  });

  it("moves to the new footer when bb replaces it", async () => {
    const old = mountFooter();
    renderStrip([window_("5h", 10)]);
    await antigravityButton();
    old.parentElement!.remove();
    const next = mountFooter();
    await waitFor(() => expect(next.querySelectorAll(".lp-strip")).toHaveLength(1));
  });

  it("leaves nothing behind when the plugin unloads", async () => {
    const footer = mountFooter();
    const before = footer.innerHTML;
    const slot = renderStrip([window_("5h", 10)]);
    await antigravityButton();
    slot.lifecycle.unmount();
    expect(footer.innerHTML).toBe(before);
    expect(getComputedStyle(footer).display).not.toBe("none");
  });
});

describe("strip window", () => {
  it.each([
    ["the longest window", [window_("week_model:Gemini", 68), window_("5h_model:Gemini", 90)], "Gemini, week: 68% used"],
    ["a used-up shorter window first", [window_("week_model:Gemini", 68), window_("5h_model:Gemini", 100)], "Gemini, 5 hours: 100% used"],
    ["used up from 95%", [window_("week_model:Gemini", 68), window_("5h_model:Gemini", 95)], "Gemini, 5 hours: 95% used"],
    ["the fullest of several used-up windows", [window_("week_all", 96), window_("5h", 99)], "5 hours: 99% used"],
  ])("shows %s", async (_name, windows, expected) => {
    mountFooter();
    renderStrip(windows);
    expect((await antigravityButton()).getAttribute("aria-label")).toContain(expected);
  });
});

describe("popover", () => {
  it.each([
    ["en", ["Gemini, week", "Gemini, 5 hours"]],
    ["ru", ["Gemini, неделя", "Gemini, 5 часов"]],
  ] as const)("names both Gemini windows (%s)", async (lang, names) => {
    mountFooter();
    renderStrip([window_("week_model:Gemini", 68), window_("5h_model:Gemini", 100)], lang);
    fireEvent.click(await antigravityButton());
    const dialog = await screen.findByRole("dialog");
    const labels = Array.from(dialog.querySelectorAll(".lp-meter-label")).map((el) => el.textContent);
    expect(labels).toEqual(names);
  });
});
