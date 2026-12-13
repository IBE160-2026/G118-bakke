// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { Field, canonicalTime, typedTime } from "@/components/ui/field";

describe("24-hour time helpers", () => {
  it("accepts only complete 24-hour times and pads the hour", () => {
    expect(canonicalTime("9:30")).toBe("09:30");
    expect(canonicalTime("23:59")).toBe("23:59");
    expect(canonicalTime("00:00")).toBe("00:00");
    for (const text of ["", "9", "9:3", "24:00", "12:60", "930", "2:30 PM"]) expect(canonicalTime(text)).toBe("");
  });

  it("puts the colon in while typing digits", () => {
    expect(typedTime("1")).toBe("1");
    expect(typedTime("14")).toBe("14");
    expect(typedTime("143")).toBe("1:43");
    expect(typedTime("1:430")).toBe("14:30");
    expect(typedTime("0930")).toBe("09:30");
    expect(typedTime("9:3")).toBe("9:3");
    expect(typedTime("14.30")).toBe("14:30");
    expect(typedTime("12345")).toBe("12:34");
  });
});

function Harness({ initial = "" }: { initial?: string }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <Field label="Tid" type="time" value={value} onChange={(e) => setValue(e.target.value)} />
      <output data-testid="value">{value}</output>
      <button type="button" onClick={() => setValue("06:05")}>
        Sett
      </button>
    </>
  );
}

describe("a time Field", () => {
  afterEach(cleanup);
  const field = () => screen.getByLabelText("Tid") as HTMLInputElement;
  const parent = () => screen.getByTestId("value").textContent;

  it("is a numeric text field, never the locale's AM/PM picker", () => {
    render(<Harness initial="14:30" />);
    expect(field().type).toBe("text");
    expect(field().inputMode).toBe("numeric");
    expect(field().placeholder).toBe("tt:mm");
    expect(field().value).toBe("14:30");
  });

  it("tells the parent only a complete time and keeps what is typed", () => {
    render(<Harness />);
    fireEvent.change(field(), { target: { value: "143" } });
    expect(field().value).toBe("1:43");
    expect(parent()).toBe("01:43");
    fireEvent.change(field(), { target: { value: "1:430" } });
    expect(field().value).toBe("14:30");
    expect(parent()).toBe("14:30");
    fireEvent.change(field(), { target: { value: "25:00" } });
    expect(field().value).toBe("25:00");
    expect(parent()).toBe("");
  });

  it("pads on blur and follows a value the parent sets", () => {
    render(<Harness />);
    fireEvent.change(field(), { target: { value: "9:30" } });
    expect(field().value).toBe("9:30");
    fireEvent.blur(field());
    expect(field().value).toBe("09:30");
    fireEvent.click(screen.getByText("Sett"));
    expect(field().value).toBe("06:05");
  });
});
