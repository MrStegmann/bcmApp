import {
  reachabilityService,
  classifyReachabilityError,
} from "../../services/reachabilityService";

describe("reachabilityService", () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.useRealTimers();
  });

  it("returns online when /actuator/health returns 200 OK", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
    });

    const status = await reachabilityService.probe();
    expect(status).toBe("online");
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/actuator\/health$/),
      expect.objectContaining({ method: "GET" }),
    );
  });

  it("returns unreachable when /actuator/health returns 5xx", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 503,
    });

    const status = await reachabilityService.probe();
    expect(status).toBe("unreachable");
  });

  it("returns offline when fetch throws a network TypeError", async () => {
    global.fetch = jest
      .fn()
      .mockRejectedValue(new TypeError("Network request failed"));

    const status = await reachabilityService.probe();
    expect(status).toBe("offline");
  });

  it("returns unreachable when fetch aborts due to timeout", async () => {
    const abortError = new Error("Aborted");
    abortError.name = "AbortError";
    global.fetch = jest.fn().mockRejectedValue(abortError);

    const status = await reachabilityService.probe();
    expect(status).toBe("unreachable");
  });

  it("classifyReachabilityError distinguishes offline from unreachable", () => {
    expect(classifyReachabilityError(new TypeError("Network request failed"))).toBe(
      "offline",
    );
    const abortErr = new Error("timeout");
    abortErr.name = "AbortError";
    expect(classifyReachabilityError(abortErr)).toBe("unreachable");
    expect(classifyReachabilityError(new Error("ECONNREFUSED"))).toBe(
      "unreachable",
    );
  });
});
