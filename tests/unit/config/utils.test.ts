import { defCatAxis, defNumAxis } from "@/Chart/axes/defaults";
import { AxesLevels, AxisConfiguration, ChartSettings } from "@/Chart/axes/types";
import { deepAssignRecordIfDefined, validateDomainInclusion } from "@/Chart/config/utils";
import type { CurrOutput as DataOutput, Lines } from "@/Chart/data/types";
import { DeepPartialRecord } from "@/types";

const bounds = { width: 0, height: 0, margin: { x: { start: 0, end: 0 }, y: { start: 0, end: 0 } } };

const makeOutput = (lines: Lines): DataOutput => {
  return {
    chart: {
      x: {
        start: [
          { ...defCatAxis, domain: ["A", "B"] },
          { ...defCatAxis, domain: ["X", "Y"] },
          { ...defNumAxis, domain: [0, 10] },
        ],
        end: [{ ...defNumAxis, domain: [100, 200] }],
      },
      y: {
        start: [
          { ...defCatAxis, domain: ["C", "D"] },
          { ...defCatAxis, domain: ["V", "W"] },
          { ...defNumAxis, domain: [20, 30] },
        ],
        end: [{ ...defNumAxis, domain: [300, 400] }],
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

describe("config utils", () => {
  describe("validateDomainInclusion for lines", () => {
    const validPointsWithNestedCatCatNum = [
      { x: ["A", "X", 0], y: ["C", "V", 20] },
      { x: ["B", "Y", 10], y: ["D", "W", 30] },
    ];

    test("accepts empty input and empty lines", () => {
      expect(() => validateDomainInclusion(makeOutput([]))).not.toThrow();
      expect(() => validateDomainInclusion(makeOutput([{ points: [], style: {} }]))).not.toThrow();
    });

    test("accepts nested categorical values and numerical boundaries", () => {
      const lines: Lines = [{
          points: [...validPointsWithNestedCatCatNum],
          style: {},
        },
      ];

      expect(() => validateDomainInclusion(makeOutput(lines))).not.toThrow();
    });

    test("accepts outer-only coordinates", () => {
      const lines: Lines = [{ points: [{ x: ["A"], y: ["C"] }, { x: ["B"], y: ["D"] }], style: {} }];

      expect(() => validateDomainInclusion(makeOutput(lines))).not.toThrow();
    });

    test("rejects more coordinates than configured axes", () => {
      const lines: Lines = [{
        points: [{ x: ["A", "X", 0, 1], y: ["C", "V", 20] }],
        style: {},
      }];

      expect(() => validateDomainInclusion(makeOutput(lines))).toThrow("Axis config not found for xBottom");
    });

    test("checks every point and nested domain", () => {
      expect(() => validateDomainInclusion(makeOutput([{ points: [...validPointsWithNestedCatCatNum], style: {} }]))).not.toThrow();

      for (const coords of [["missing"], ["C", "missing"], ["C", "V", -100], ["C", "missing", 20]]) {
        const lines: Lines = [{
          points: [...validPointsWithNestedCatCatNum, { x: ["A", "X", 0], y: coords }],
          style: {},
        }];

        expect(() => validateDomainInclusion(makeOutput(lines))).toThrow(/not in domain/);
      }
    });

    test("uses the domains of explicitly selected axes", () => {
      const lines: Lines = [{
        axisName: { x: "xTop", y: "yRight" },
        points: [{ x: [100], y: [300] }],
        style: {},
      }];

      expect(() => validateDomainInclusion(makeOutput(lines))).not.toThrow();
      lines[0].points[0].x = [-1000];
      expect(() => validateDomainInclusion(makeOutput(lines))).toThrow(/not in domain.*xTop/);
      lines[0].points[0].x = [100];
      lines[0].points[0].y = [-1000];
      expect(() => validateDomainInclusion(makeOutput(lines))).toThrow(/not in domain.*yRight/);
    });
  });

  describe("validateDomainInclusion for bars", () => {
    const makeBarOutput = (): DataOutput => {
      const output = makeOutput([]);
      output.dataState.bars = [{
        baseAxis: "xBottom",
        valueAxis: "yRight",
        base: ["A", "X"],
        stack: [{ range: [300, 400], style: {} }],
      }];
      return output;
    };

    test("rejects when more nested coordinates than configured scales on the base axis", () => {
      const output = makeBarOutput();
      output.chart.x.start = [{ ...defCatAxis, domain: ["A", "B"] } as AxisConfiguration]
      output.dataState.bars[0].base = ["A", "B"]

      expect(() => validateDomainInclusion(output)).toThrow("Axis config not found for xBottom");
    });

    test("rejects a non-categorical base axis", () => {
      const output = makeBarOutput();
      output.dataState.bars[0].baseAxis = "xTop";

      expect(() => validateDomainInclusion(output)).toThrow("Expected categorical axis for xTop");
    });

    test("rejects a base coordinate not included in its domain", () => {
      const output = makeBarOutput();
      output.dataState.bars[0].base[1] = "F";

      expect(() => validateDomainInclusion(output)).toThrow(
        /Coordinate F not in domain for axis on xBottom:\s+expected one of X, Y/
      );
    });

    test("rejects a stack range without exactly two coordinates", () => {
      const output = makeBarOutput();
      output.dataState.bars[0].stack[0].range = [300];

      expect(() => validateDomainInclusion(output)).toThrow("Stack range must have exactly 2 coordinates");
    });

    test("rejects a non-numerical value axis", () => {
      const output = makeBarOutput();
      output.dataState.bars[0].valueAxis = "yLeft";

      expect(() => validateDomainInclusion(output)).toThrow("Expected numerical axis for yLeft");
    });

    test("rejects a stack range outside its domain", () => {
      const output = makeBarOutput();
      output.dataState.bars[0].stack[0].range = [300, 401];

      expect(() => validateDomainInclusion(output)).toThrow("Stack range 300,401 not in domain for axis on yRight");
    });
  });

  describe("deepAssignRecordIfDefined", () => {
    test("assigns shallow defined values and skips undefined", () => {
      const target = { a: 1, b: "keep" };
      const patch: DeepPartialRecord<typeof target> = { a: 9, b: undefined };

      deepAssignRecordIfDefined(target, patch);

      expect(target).toStrictEqual({ a: 9, b: "keep" });
    });

    test("deep merges nested plain objects", () => {
      const target = {
        title: "chart",
        axis: {
          x: { min: 0, max: 10 },
          y: { min: 1, max: 20 },
        },
      };

      const patch: DeepPartialRecord<typeof target> = {
        axis: {
          x: { min: 2 },
        },
      };

      deepAssignRecordIfDefined(target, patch);

      expect(target).toStrictEqual({
        title: "chart",
        axis: {
          x: { min: 2, max: 10 },
          y: { min: 1, max: 20 },
        },
      });
    });

    test("does not deep merge arrays", () => {
      const target = {
        points: [1, 2, 3],
        nested: { points: [4, 5] },
      };

      const patch: DeepPartialRecord<typeof target> = {
        points: [10],
        nested: { points: [99] },
      };

      deepAssignRecordIfDefined(target, patch);

      expect(target).toStrictEqual({
        points: [10],
        nested: { points: [99] },
      });
    });

    test("does not deep merge non-plain objects", () => {
      const target = {
        date: new Date("2020-01-01T00:00:00.000Z"),
        map: new Map([["a", 1]]),
      };

      const patch: DeepPartialRecord<typeof target> = {
        date: new Date("2021-01-01T00:00:00.000Z"),
        map: new Map([["b", 2]]),
      };

      deepAssignRecordIfDefined(target, patch);

      expect(target.date.toISOString()).toBe("2021-01-01T00:00:00.000Z");
      expect(Array.from(target.map.entries())).toStrictEqual([["b", 2]]);
    });

    test("deep merges null-prototype dictionaries", () => {
      const base = Object.create(null) as Record<string, unknown>;
      base.a = 1;

      const patch = Object.create(null) as Record<string, unknown>;
      patch.b = 2;

      const target: Record<string, unknown> = {
        nested: base,
      };

      deepAssignRecordIfDefined(target, {
        nested: patch,
      });

      expect((target.nested as Record<string, unknown>).a).toBe(1);
      expect((target.nested as Record<string, unknown>).b).toBe(2);
      expect(Object.getPrototypeOf(target.nested)).toBe(null);
    });
  });
});
