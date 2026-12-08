// @vitest-environment jsdom
import { AxiosError, type AxiosAdapter } from "axios";
import { expect, it, vi } from "vitest";
import { api, refresh, remember } from "../src/services/api";

it("retries a late unauthorized response with the token already refreshed by the tab", async () => {
  const originalAdapter = api.defaults.adapter;
  const rotations = vi.fn();
  let rejectOldRequest!: () => void;
  let markStarted!: () => void;
  const started = new Promise<void>((resolve) => {
    markStarted = resolve;
  });
  const adapter: AxiosAdapter = async (config) => {
    const headers = {};
    const statusText = "OK";
    if (config.url === "/auth/refresh") {
      rotations();
      return {
        config,
        headers,
        statusText,
        status: 200,
        data: { accessToken: "replacement" },
      };
    }
    if (config.headers.get("Authorization") === "Bearer replacement") {
      return {
        config,
        headers,
        statusText,
        status: 200,
        data: { name: "Career Tester" },
      };
    }
    return new Promise((_resolve, reject) => {
      rejectOldRequest = () =>
        reject(
          new AxiosError("Unauthorized", undefined, config, undefined, {
            config,
            headers,
            statusText: "Unauthorized",
            status: 401,
            data: {},
          }),
        );
      markStarted();
    });
  };
  api.defaults.adapter = adapter;
  remember("original");
  try {
    const profile = api.get("/users/me");
    await started;
    await refresh();
    rejectOldRequest();
    expect((await profile).data).toEqual({ name: "Career Tester" });
    expect(rotations).toHaveBeenCalledTimes(1);
  } finally {
    remember("");
    api.defaults.adapter = originalAdapter;
  }
});
