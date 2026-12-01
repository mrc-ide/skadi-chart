import { MixNewFlags } from "@/types";
import {
    Bars,
  CurrFlags,
  CurrOutput,
  CurrState,
  DefaultCurrFlags,
  Lines,
  ScatterPoints,
  This,
} from "./types";
import { Config } from "../config/Config";
import { CurrOutput as PrevOutput } from "../html/types";
import { ChartType } from "../axes/types";
import { userAxisToAxPos } from "../axes/utils";
import { doXY } from "@/helpers";
import { defaultPos } from "../axes/defaults";

export class Data<CType extends ChartType, Flags extends CurrFlags> {
  private lines: Lines = [];
  private scatterPoints: ScatterPoints = [];
  private bars: Bars = [];
  
  private constructor(private prevOutput: PrevOutput) {};

  static start = <T extends ChartType>(prevOutput: PrevOutput) => {
    return new Data<T, DefaultCurrFlags>(prevOutput) as This<T, DefaultCurrFlags>;
  };

  // TODO validate all points of lines, scatterPoints and bars for negative value
  // if log axis is on. Not sure if this is worth it
  registerLines = (lines: Lines) => {
    this.validateLines(lines);
    this.lines.push(...lines);
    type NewFlags = MixNewFlags<CurrFlags, Flags, { hasLines: true }>;
    return this as This<CType, NewFlags>;
  };

  registerPoints = (scatterPoints: ScatterPoints) => {
    this.scatterPoints.push(...scatterPoints);
    type NewFlags = MixNewFlags<CurrFlags, Flags, { hasPoints: true }>;
    return this as This<CType, NewFlags>;
  };

  registerBars = (bars: Bars) => {
    this.bars.push(...bars);
    type NewFlags = MixNewFlags<CurrFlags, Flags, { hasBars: true }>;
    return this as This<CType, NewFlags>;
  };

  startConfig = () => {
    const dataState: CurrState = {
      lines: this.lines,
      scatterPoints: this.scatterPoints,
      bars: this.bars,
    };
    const output = {
      ...this.prevOutput,
      dataState,
    } as CurrOutput;
    return Config.start<CType, Flags>(output);
  };

  // Runtime validation of types
  private validateLines = (lines: Lines) => {
    // Test the coordinate types of one representative point per line
    for (const line of lines) {
      const points = line.points;
      if (points.length === 0) continue;
      const point = points[0];

      doXY((ax) => {
        const axisName = line.axisName?.[ax] ?? defaultPos[ax]
        const { position } = userAxisToAxPos(axisName);
        const coords = point[ax];
        for (let i = 0; i < coords.length; i++) {
          const axisType = this.prevOutput.chart[ax][position][i].type
          const coordType = typeof coords[i];
          if (axisType === "numerical" && coordType !== "number") {
            throw new Error(`Invalid coordinate type for numerical axis on ${axisName}: expected number, got ${coordType}`);
          } else if (axisType === "categorical" && coordType !== "string") {
            throw new Error(`Invalid coordinate type for categorical axis on ${axisName}: expected string, got ${coordType}`);
          }
        }
      });
    }
  };
};
