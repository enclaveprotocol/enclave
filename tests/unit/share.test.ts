import { describe, expect, it, vi } from "vitest";
import { buildShareData, buildShareText, tryNativeShare } from "../../client/src/lib/share";

describe("share helpers", () => {
  it("buildShareText returns trimmed, truncated text", () => {
    const input = "  hello world   ";
    expect(buildShareText(input)).toBe("hello world");

    const longText = "a".repeat(200);
    const text = buildShareText(longText);
    expect(text.length).toBe(160);
    expect(text.endsWith("...")).toBe(true);
  });

  it("buildShareData includes title, text, and url", () => {
    const data = buildShareData({
      title: "Test Title",
      body: "Body content",
      url: "https://example.com/post/1",
    });

    expect(data).toEqual({
      title: "Test Title",
      text: "Body content",
      url: "https://example.com/post/1",
    });
  });

  it("tryNativeShare returns false without navigator support", async () => {
    const result = await tryNativeShare({ url: "https://example.com" }, undefined as unknown as Navigator);
    expect(result).toBe(false);
  });

  it("tryNativeShare returns true when share succeeds", async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    const canShare = vi.fn().mockReturnValue(true);
    const nav = { share, canShare } as unknown as Navigator;
    const data = { title: "Hello", text: "World", url: "https://example.com" };

    const result = await tryNativeShare(data, nav);

    expect(result).toBe(true);
    expect(canShare).toHaveBeenCalledWith(data);
    expect(share).toHaveBeenCalledWith(data);
  });

  it("tryNativeShare treats AbortError as success", async () => {
    const share = vi.fn().mockRejectedValue({ name: "AbortError" });
    const nav = { share } as unknown as Navigator;
    const result = await tryNativeShare({ url: "https://example.com" }, nav);

    expect(result).toBe(true);
  });

  it("tryNativeShare returns false on share errors", async () => {
    const share = vi.fn().mockRejectedValue(new Error("boom"));
    const nav = { share } as unknown as Navigator;
    const result = await tryNativeShare({ url: "https://example.com" }, nav);

    expect(result).toBe(false);
  });
});
