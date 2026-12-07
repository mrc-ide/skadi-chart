import { Axes } from "@/Chart/axes/Axes";

describe("axis tick formatting", () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.append(container);
    vi.spyOn(container, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 640, 480));
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    container.remove();
  });

  const numericalConfig = (domain: [number, number] = [0, 1]) =>
    Axes.start()
      .xBottom().numerical()
      .xTop().numerical()
      .yRight().numerical()
      .startHtml()
      .addElement(container)
      .startData()
      .startConfig()
      .configureAxes({
        x: { start: [{ drawOrigin: false }], end: [{ drawOrigin: false }] },
        y: { end: [{ drawOrigin: false }] },
      })
      .configureDomain({
        x: { start: [domain], end: [domain] },
        y: { end: [domain] },
      })
      .configureTicks({
        x: { start: [{ count: 2 }], end: [{ count: 2 }] },
        y: { end: [{ count: 2 }] },
      });

  const axisGroup = (path: string) => {
    const group = container.querySelector<SVGGElement>(`g[id^="${path}-skadiChartAxes-"]`);
    expect(group).not.toBeNull();
    return group!;
  };

  const labels = (group: SVGGElement) =>
    Array.from(group.querySelectorAll(".tick > text"), node => node.textContent);

  test("preserves default numerical formatters when only the tick count is configured", () => {
    numericalConfig([1e6, 2e6])
      .startVisual().addAxes().startInteractive().end();

    expect(labels(axisGroup("x-start"))).toStrictEqual(["1M", "1.5M", "2M"]);
    expect(labels(axisGroup("x-end"))).toStrictEqual(["1M", "1.5M", "2M"]);
    expect(labels(axisGroup("y-end"))).toStrictEqual(["1M", "1.5M", "2M"]);
  });

  test.each([
    { formatter: ".2f", domain: [-1, 1] as [number, number], expected: ["\u22121.00", "0.00", "1.00"] },
    { formatter: ".0%", domain: [0, 1] as [number, number], expected: ["0%", "50%", "100%"] },
  ])("renders numerical specifier $formatter on x and y axes", ({ formatter, domain, expected }) => {
    numericalConfig(domain)
      .configureTicks({
        x: { start: [{ formatter }] },
        y: { end: [{ formatter }] },
      })
      .startVisual().addAxes().startInteractive().end();

    expect(labels(axisGroup("x-start"))).toStrictEqual(expected);
    expect(labels(axisGroup("y-end"))).toStrictEqual(expected);
  });

  test("uses each numerical axis's custom formatter with tick values and indexes", () => {
    const xFormatter = vi.fn((value: number, index: number) => `x:${value}:${index}`);
    const yFormatter = vi.fn((value: number, index: number) => `y:${index}:${value}`);

    numericalConfig()
      .configureTicks({
        x: { start: [{ formatter: xFormatter }] },
        y: { end: [{ formatter: yFormatter }] },
      })
      .startVisual().addAxes().startInteractive().end();

    expect(xFormatter.mock.calls).toStrictEqual([[0, 0], [0.5, 1], [1, 2]]);
    expect(yFormatter.mock.calls).toStrictEqual([[0, 0], [0.5, 1], [1, 2]]);
    expect(labels(axisGroup("x-start"))).toStrictEqual(["x:0:0", "x:0.5:1", "x:1:2"]);
    expect(labels(axisGroup("y-end"))).toStrictEqual(["y:0:0", "y:1:0.5", "y:2:1"]);
  });

  test("uses categorical formatters at each nested level with local tick indexes", () => {
    const outerFormatter = vi.fn((value: string, index: number) => `${value.toLowerCase()}:${index}`);
    const innerFormatter = vi.fn((value: string, index: number) => `${index}:${value.toUpperCase()}`);

    Axes.start()
      .xBottom().categorical().categorical()
      .startHtml()
      .addElement(container)
      .startData()
      .startConfig()
      .configureDomain({ x: { start: [["A", "B"], ["one", "two"]] } })
      .configureTicks({ x: { start: [{ formatter: outerFormatter }, { formatter: innerFormatter }] } })
      .startVisual().addAxes().startInteractive().end();

    expect(labels(axisGroup("x-start"))).toStrictEqual(["a:0", "b:1"]);
    expect(labels(axisGroup("x-start-A"))).toStrictEqual(["0:ONE", "1:TWO"]);
    expect(labels(axisGroup("x-start-B"))).toStrictEqual(["0:ONE", "1:TWO"]);
  });

  test("propagates an invalid numerical specifier error during rendering", () => {
    const visual = numericalConfig()
      .configureTicks({ x: { start: [{ formatter: "not-a-format" }] } })
      .startVisual().addAxes().startInteractive();

    expect(() => visual.end()).toThrow("invalid format: not-a-format");
  });

  describe("MathJax ticks", () => {
    const foreignObjects = (group: SVGGElement) =>
      Array.from(group.querySelectorAll<SVGForeignObjectElement>(".tick > foreignObject"));

    const shimForeignObjectX = (objects: SVGForeignObjectElement[]) => {
      // jsdom does not implement the SVG animated length used after typesetting.
      objects.forEach(object => {
        Object.defineProperty(object, "x", {
          configurable: true,
          value: {
            baseVal: {
              get value() { return Number(object.getAttribute("x")); },
              set value(value: number) { object.setAttribute("x", value.toString()); },
            },
          },
        });
      });
    };

    test("renders normal labels without a MathJax global when disabled", () => {
      expect("MathJax" in globalThis).toBe(false);

      numericalConfig()
        .configureTicks({ x: { start: [{ formatter: ".2f", enableMathJax: false }] } })
        .startVisual().addAxes().startInteractive().end();

      expect(labels(axisGroup("x-start"))).toStrictEqual(["0.00", "0.50", "1.00"]);
      expect(container.querySelector(".tick-mathjax")).toBeNull();
      expect(container.querySelector(".tick > foreignObject")).toBeNull();
    });

    test.each(["start", "end"] as const)(
      "renders MathJax x-%s labels using numerical formatters",
      async position => {
        const formatter = vi.fn((value: number, index: number) => `$${value}^{${index}}$`);
        const typesetPromise = vi.fn(() => Promise.resolve());
        vi.stubGlobal("MathJax", { typesetPromise });

        numericalConfig()
          .configureTicks({
            x: {
              [position]: [{
                formatter: position === "start" ? formatter : ".2f",
                enableMathJax: true,
                translate: 12,
              }],
            },
          })
          .startVisual().addAxes().startInteractive().end();

        const group = axisGroup(`x-${position}`);
        const objects = foreignObjects(group);
        shimForeignObjectX(objects);
        await Promise.resolve();

        expect(objects).toHaveLength(3);
        expect(objects.map(object => object.querySelector("span.tick-mathjax")?.textContent))
          .toStrictEqual(position === "start" ? ["$0^{0}$", "$0.5^{1}$", "$1^{2}$"] : ["0.00", "0.50", "1.00"]);
        expect(labels(group)).toStrictEqual(["", "", ""]);
        expect(objects.map(object => object.getAttribute("y"))).toStrictEqual(["12", "12", "12"]);
        expect(typesetPromise).toHaveBeenCalledTimes(1);
        if (position === "start") {
          expect(formatter.mock.calls).toStrictEqual([[0, 0], [0.5, 1], [1, 2]]);
        }
      },
    );
  });
});
