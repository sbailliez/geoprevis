import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { emptyProject } from "../../src/core/model.ts";
import { Saver } from "../../src/saver.ts";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const answer = (status: number, body: unknown) => async () => new Response(JSON.stringify(body), { status });
const revisions = (fetcher: ReturnType<typeof vi.fn<typeof fetch>>) =>
  fetcher.mock.calls.map(([, init]) => new Headers(init?.headers).get("if-match"));

it("sends the last change one time and uses the new revision", async () => {
  const fetcher = vi.fn<typeof fetch>().mockImplementation(answer(200, { revision: "r2" }));
  const saver = new Saver("r1", () => undefined, fetcher);
  saver.save(emptyProject("A"));
  saver.save(emptyProject("B"));
  expect(saver.status).toBe("waiting");
  await vi.runAllTimersAsync();
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(fetcher.mock.calls[0]?.[1]?.body).toContain('"B"');
  saver.save(emptyProject("C"));
  await vi.runAllTimersAsync();
  expect(revisions(fetcher)).toEqual(["r1", "r2"]);
  expect(saver.status).toBe("saved");
});

it("shows a failure and tries again", async () => {
  const fetcher = vi.fn<typeof fetch>().mockRejectedValueOnce(new Error("down"));
  fetcher.mockImplementation(answer(200, { revision: "r2" }));
  const saver = new Saver("r1", () => undefined, fetcher);
  saver.save(emptyProject("A"));
  await vi.advanceTimersByTimeAsync(500);
  expect(saver.status).toBe("failed");
  await vi.runAllTimersAsync();
  expect(saver.status).toBe("saved");
});

it("stops after a conflict and does not replace the other change", async () => {
  const fetcher = vi.fn<typeof fetch>().mockImplementation(answer(409, { error: "changed" }));
  const saver = new Saver("r1", () => undefined, fetcher);
  saver.save(emptyProject("A"));
  await vi.runAllTimersAsync();
  saver.save(emptyProject("B"));
  await vi.runAllTimersAsync();
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(saver.status).toBe("conflict");
});
