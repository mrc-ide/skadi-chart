import { defCatAxis, defNumAxis } from "@/Chart/axes/defaults";
import { ChartSettings } from "@/Chart/axes/types";
import type { CurrOutput as DataOutput, Lines } from "@/Chart/data/types";
import { validateLines } from "@/Chart/data/utils";

const bounds = { width: 0, height: 0, margin: { x: { start: 0, end: 0 }, y: { start: 0, end: 0 } } };

const makeOutput = (lines: Lines): DataOutput => {
  return {
    chart: {
      x: {
        start: [
          { ...defCatAxis },
          { ...defCatAxis },
          { ...defNumAxis },
        ],
        end: [{ ...defNumAxis }],
      },
      y: {
        start: [
          { ...defCatAxis },
          { ...defCatAxis },
          { ...defNumAxis },
        ],
        end: [{ ...defNumAxis }],
      }
    } as ChartSettings,
    baseState: {
      id: "test",
      getHtmlId: () => "test",
      element: document.createElement("div"),
      bounds,
      clipPathBounds: bounds,
    },
    dataState: { lines, scatterPoints: [], bars: [] },
  };
};

describe("validateLines", () => {
  test("accepts empty input and empty lines", () => {
    expect(() => validateLines([], makeOutput([]))).not.toThrow();
    expect(() => validateLines([{ points: [], style: {} }], makeOutput([]))).not.toThrow();
  });

  test("accepts nested coordinates", () => {
    const lines: Lines = [
      { points: [{ x: ["str", "str", 0], y: ["str", "str", 10] }], style: {} },
      {
        points: [
          { x: ["str"], y: ["str", "str"] },
          { x: ["str"], y: ["str", "str"] },
        ],
        style: {},
      },
    ];

    expect(() => validateLines(lines, makeOutput(lines))).not.toThrow();
  });

  test("checks the first point's coordinate types at every level", () => {
    const validCoords = ["str", "str", 0];
    for (const invalidCoords of [["str", 50], ["str", "str", "str"]]) {
      const lines: Lines = [{
        points: [{ x: validCoords, y: invalidCoords }],
        style: {},
      }];

      expect(() => validateLines(lines, makeOutput(lines))).toThrow(/Invalid coordinate type/);
    }
  });

  test("rejects changes in coordinate length or types within a line", () => {
    for (const coords of [["str"], ["str", "str", 1], ["str", 1]]) {
      const lines: Lines = [{
        points: [
          { x: ["str", "str"], y: ["str", "str"] },
          { x: ["str", "str"], y: coords },
        ],
        style: {},
      }];

      expect(() => validateLines(lines, makeOutput(lines))).toThrow(/consistent coordinate types/);
    }
  });

  test("uses explicitly selected axes instead of the default axes", () => {
    const lines: Lines = [{
      axisName: { x: "xTop", y: "yRight" },
      points: [{ x: [100], y: [200] }],
      style: {},
    }];

    expect(() => validateLines(lines, makeOutput(lines))).not.toThrow();
    lines[0].points[0].y = ["str"];
    expect(() => validateLines(lines, makeOutput(lines))).toThrow(/Invalid coordinate type.*yRight/);
  });
});

