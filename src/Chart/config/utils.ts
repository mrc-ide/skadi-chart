import { DeepPartialRecord, Prettify, XY } from "@/types";
import { doXY, doXYStartEnd } from "@/helpers";
import { AxisConfiguration, ChartSettings, StartEnd } from "../axes/types";
import { Bars, CurrOutput as PrevOutput } from "@/Chart/data/types";
import { userAxisToAxPos } from "../axes/utils";
import { defaultPos } from "../axes/defaults";

type Dict = Record<string, unknown>

const isPlainObject = (v: unknown): v is Dict =>
  !!v
  && typeof v === "object"
  && (Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null);

const assignIfDefined = <
  Obj extends Dict,
  K extends keyof Obj
>(obj: Obj,
  k: K,
  v: Obj[K] | undefined,
) => {
  obj[k] = v === undefined ? obj[k] : v;
}

export const objForEach = <
  Obj extends Dict
>(
  obj: Obj,
  fn: (k: keyof Obj, v: Obj[keyof Obj]) => void
) => {
  Object.entries(obj).forEach(([key, val]) => {
    const k = key as keyof Obj;
    const v = val as Obj[keyof Obj];
    fn(k, v);
  });
};

export const objMap = <
  Obj extends Dict,
  RetVal,
>(
  obj: Obj,
  keyFn: (k: keyof Obj, v: Obj[keyof Obj]) => string,
  valFn: (k: keyof Obj, v: Obj[keyof Obj]) => RetVal,
): Record<string, RetVal> => {
  const entries = Object.entries(obj).map(([key, val]) => {
    const k = key as keyof Obj;
    const v = val as Obj[keyof Obj];
    return [keyFn(k, v), valFn(k, v)];
  });
  return Object.fromEntries(entries);
};

export const objKeys = <Obj extends Dict>(obj: Obj): Prettify<(keyof Obj)[]> =>
  Object.keys(obj);

export const deepAssignRecordIfDefined = <Obj extends Dict>(
  obj1: Obj,
  obj2: DeepPartialRecord<Obj>,
) => {
  objForEach(obj2, k => {
    const v1 = obj1[k];
    const v2 = obj2[k];

    if (isPlainObject(v2)) {
      deepAssignRecordIfDefined<Dict>(v1 as Dict, v2);
      assignIfDefined(obj1, k, v1);
    } else {
      assignIfDefined(obj1, k, v2);
    }
  });
}

type PartialObj = Partial<XY<
  Partial<StartEnd<any[]>>
>>

export const mergeChartArgs = (
  chart: ChartSettings,
  partial: PartialObj,
) => {
  doXYStartEnd((ax, pos) => {
    const axCfg = partial[ax];
    if (!axCfg) return;
    
    const posCfg = axCfg[pos];
    if (!posCfg) return;

    posCfg.forEach((cfg, i) => {
      deepAssignRecordIfDefined(chart[ax][pos][i], cfg)
    });
  });
};

/*
Allows user interface to omit intermediate keys which are orphaned and hence redundant:

.configureTicks({ x: { start: [{ size: 10 }] } })

instead of:

.configureTicks({ x: { start: [{ tick: { size: 10 } }] } })

This saves repetition across multiple axes and positions.
*/
export const mergeChartArgsAt = (
  chart: ChartSettings,
  partial: PartialObj,
  key: keyof AxisConfiguration
) => {
  doXYStartEnd((ax, pos) => {
    const axCfg = partial[ax];
    if (!axCfg) return;

    const posCfg = axCfg[pos];
    if (!posCfg) return;

    posCfg.forEach((cfg, i) => {
      deepAssignRecordIfDefined(chart[ax][pos][i], { [key]: cfg })
    });
  });
};

export const validateDomainLog = (prevOutput: PrevOutput) => {
  doXYStartEnd((ax, pos) => {
    const cfgArr = prevOutput.chart[ax][pos];
    if (cfgArr.length === 0) return;

    // check no <= 0 domains
    const lastCfg = cfgArr.at(-1)!;
    if (lastCfg.type === "numerical" && lastCfg.log) {
      lastCfg.domain.forEach(c => {
        if (c <= 0) {
          throw new Error(
            `You have specified a log numerical ${ax}-axis in the `
            + `${pos} position but provided a non-positive domain `
            + `value of ${c}`
          );
        }
      })
    }
  });
};

// Ensure that coords lie within the configured domains
// TODO: Validate domain inclusion for scatter plots.
export const validateDomainInclusion = (prevOutput: PrevOutput) => {
  // Validate lines domains
  const lines = prevOutput.dataState.lines;
  for (const line of lines) {
    for (const point of line.points) {
      doXY((ax) => {
        const axisName = line.axisName?.[ax] ?? defaultPos[ax]
        const { position } = userAxisToAxPos(axisName);
        const coords = point[ax];
        for (let i = 0; i < coords.length; i++) {
          const axisCfg = prevOutput.chart[ax][position][i];
          if (!axisCfg) throw new Error(`Axis config not found for ${axisName}`);
          const axisType = axisCfg.type;
          if (axisType === "numerical") {
            const coord = coords[i] as number;
            if (coord < axisCfg.domain[0] || coord > axisCfg.domain[1]) {
              throw new Error(`Coordinate ${coord} not in domain for ${axisType} axis on ${axisName}`);
            }
          } else if (axisType === "categorical") {
            if (!axisCfg.domain.includes(coords[i] as string)) {
              throw new Error(`
                Coordinate ${coords[i]} not in domain for ${axisType} axis on ${axisName}:
                expected one of ${axisCfg.domain.join(", ")}
              `);
            }
          }
        }
      });
    }
  }

  // Validate bars domains
  const bars = prevOutput.dataState.bars;
  for (const bar of bars) {
    // Check base coords
    const { axis: baseAx, position: basePos } = userAxisToAxPos(bar.baseAxis);
    const baseCoords = bar.base;
    for (let i = 0; i < baseCoords.length; i++) {
      const baseAxisCfg = prevOutput.chart[baseAx][basePos][i];
      if (!baseAxisCfg) throw new Error(`Axis config not found for ${bar.baseAxis}`);
      const axisType = baseAxisCfg.type;
      if (axisType !== "categorical") throw new Error(`Expected categorical axis for ${bar.baseAxis}`);
      if (!baseAxisCfg.domain.includes(baseCoords[i])) {
        throw new Error(`
          Coordinate ${baseCoords[i]} not in domain for axis on ${bar.baseAxis}:
          expected one of ${baseAxisCfg.domain.join(", ")}
        `);
      }
    }
    // Check the stack ranges against the first-level numerical scale on the value axis
    const { axis: stackAx, position: stackPos } = userAxisToAxPos(bar.valueAxis);
    for (const stack of bar.stack) {
      const stackCoords = stack.range;
      if (stackCoords.length !== 2) {
        throw new Error(`Stack range must have exactly 2 coordinates`);
      }
      const stackAxisCfg = prevOutput.chart[stackAx][stackPos][0];
      const axisType = stackAxisCfg.type;
      if (axisType !== "numerical") throw new Error(`Expected numerical axis for ${bar.valueAxis}`);
      stackCoords.forEach((c) => {
        if (c < stackAxisCfg.domain[0] || c > stackAxisCfg.domain[1]) {
          throw new Error(`Stack range ${stackCoords} not in domain for axis on ${bar.valueAxis}`);
        }
      });
    }
  }
};
