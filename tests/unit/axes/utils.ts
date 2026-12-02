import { deepCopy } from "@/Chart/axes/utils";

describe("deepCopy", () => {
  test("retains callable functions while copying nested objects and arrays independently", () => {
    const formatter = (value: number) => `${value} units`;
    const original = {
      tick: { formatter, count: 10 },
      levels: [{ domain: [1, 2], formatter }, null],
      callbacks: [formatter],
    };

    const copy = deepCopy(original);

    expect(copy.tick.formatter).toBe(formatter);
    expect(copy.tick.formatter(42)).toBe("42 units");
    expect(copy.callbacks[0]).toBe(formatter);
    expect(copy.levels[0]!.formatter).toBe(formatter);
    expect(copy.levels[1]).toBeNull();
    copy.tick.count = 2;
    copy.levels[0]!.domain.push(3);
    copy.callbacks.push(formatter);
    expect(original.tick.count).toBe(10);
    expect(original.levels[0]!.domain).toStrictEqual([1, 2]);
    expect(original.callbacks).toHaveLength(1);
  });

  test("copies a root array and its nested arrays without sharing mutable objects", () => {
    const formatter = (value: number) => value.toFixed(1);
    const original = [[{ value: 1, formatter }], [{ value: 2, formatter }]];

    const copy = deepCopy(original);

    expect(copy).toStrictEqual(original);
    expect(copy[0][0].formatter(1)).toBe("1.0");
    copy[0][0].value = 3;
    copy[1].push({ value: 4, formatter });
    expect(original[0][0].value).toBe(1);
    expect(original[1]).toHaveLength(1);
  });

  test("preserves undefined properties and distinguishes null from undefined array entries", () => {
    const original = {
      tick: { formatter: undefined },
      values: [null, undefined],
    };

    const copy = deepCopy(original);

    expect(copy).toStrictEqual(original);
    expect(deepCopy(undefined)).toBeUndefined();
    expect(deepCopy(null)).toBeNull();
  });
});
