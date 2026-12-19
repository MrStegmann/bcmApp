import { env } from "../../../core/config/env";
import { ReachabilityStatus } from "../types";

export const HEALTH_PROBE_TIMEOUT_MS = 4000;

export function classifyReachabilityError(error: unknown): ReachabilityStatus {
  if (error instanceof TypeError) {
    return "offline";
  }
  if (
    error &&
    typeof error === "object" &&
    "name" in error &&
    (error as { name: string }).name === "AbortError"
  ) {
    return "unreachable";
  }
  return "unreachable";
}

export const reachabilityService = {
  async probe(timeoutMs = HEALTH_PROBE_TIMEOUT_MS): Promise<ReachabilityStatus> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(`${env.API_URI}/actuator/health`, {
        method: "GET",
        signal: controller.signal,
      });
      if (response.ok) {
        return "online";
      }
      return "unreachable";
    } catch (error) {
      return classifyReachabilityError(error);
    } finally {
      clearTimeout(timeoutId);
    }
  },
};
