// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { PICTOGRAM_PATHS, Pictogram } from "@/components/pictograms";
import { ROLE_PICTOGRAM } from "@/components/ui/roles";

afterEach(cleanup);

describe("pictograms", () => {
  const required = [
    "moon", "sun", "breast", "bottle", "spoon", "pen", "mic", "plus", "check", "x", "trash",
    "clock", "retry", "alert", "info", "back", "chevron", "overview", "profile", "diaper",
  ];

  it("has every required glyph", () => {
    expect(Object.keys(PICTOGRAM_PATHS).sort()).toEqual([...required].sort());
    expect(ROLE_PICTOGRAM).toEqual({ sleep: "moon", breastfeeding: "breast", bottle: "bottle", solids: "spoon", diaper: "diaper" });
  });

  it("draws line icons on a 24 grid in currentColor with a constant visual stroke", () => {
    const { container } = render(
      <>
        <Pictogram name="moon" />
        <Pictogram name="trash" size={22} strokeWidth={1.8} />
        <Pictogram name="info" title="Info" />
      </>,
    );
    const [moon, trash, info] = container.querySelectorAll("svg");
    for (const svg of [moon, trash, info]) {
      expect(svg.getAttribute("viewBox")).toBe("0 0 24 24");
      expect(svg.getAttribute("fill")).toBe("none");
      expect(svg.getAttribute("stroke")).toBe("currentColor");
      expect(svg.getAttribute("stroke-linecap")).toBe("round");
      expect(svg.getAttribute("stroke-linejoin")).toBe("round");
    }
    expect(moon.getAttribute("stroke-width")).toBe("2");
    expect(Number(trash.getAttribute("stroke-width"))).toBeCloseTo((1.8 * 24) / 22);
    expect(moon.getAttribute("aria-hidden")).toBe("true");
    expect(info.getAttribute("role")).toBe("img");
    expect(info.getAttribute("aria-label")).toBe("Info");
  });
});

describe("pictogram labels", () => {
  it("an aria-label without a title still makes it an image, not hidden", () => {
    const { container } = render(<Pictogram name="clock" aria-label="Tid" />);
    const svg = container.querySelector("svg")!;
    expect(svg.getAttribute("aria-hidden")).toBeNull();
    expect(svg.getAttribute("role")).toBe("img");
    expect(svg.getAttribute("aria-label")).toBe("Tid");
  });
});
