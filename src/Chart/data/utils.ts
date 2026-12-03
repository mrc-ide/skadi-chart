import { doXY } from "@/helpers";
import { userAxisToAxPos } from "../axes/utils";
import { Bars, Lines, ScatterPoints } from "./types";
import { defaultPos } from "../axes/defaults";
import { CurrOutput as PrevOutput } from "../html/types";
import { AxisConfiguration } from "../axes/types";

const expectedTypes: Record<Pick<AxisConfiguration, "type">["type"], string> = {
  numerical: "number",
  categorical: "string"
}

// Runtime validation of types.
// For each line, validate that its first point has a type compatible with the axes,
// and that all subsequent points have the same type as the first point.
// It's permissible for a point to have coordinates that don't map one-to-one with
// axes, e.g. for an axis containing a numerical scale nested in a categorical one,
// a line may validly consist of points that refer to the outer scale only.
export const validateLines = (lines: Lines, prevOutput: PrevOutput) => {
  for (const line of lines) {
    for (let i = 0; i < line.points.length; i++) {
      const point = line.points[i];
      doXY((ax) => {
        const axisName = line.axisName?.[ax] ?? defaultPos[ax]
        const { position } = userAxisToAxPos(axisName);
        const coords = point[ax];
        if (i === 0) {
          for (let j = 0; j < coords.length; j++) {
            const axisType = prevOutput.chart[ax][position][j].type;
            const coord = coords[j];
            if (!axisType) throw new Error(`Axis type not found for ${axisName}`);
            if (typeof coord !== expectedTypes[axisType]) {
              throw new Error(`Invalid coordinate type for ${axisType} axis on ${axisName}:
              expected ${expectedTypes[axisType]}, got ${typeof coord}`);
            }
          }
        } else {
          const prevCoords = line.points[i - 1][ax];
          if (prevCoords.map(c => typeof c).join(",") !== coords.map(c => typeof c).join(",")) {
            throw new Error(`Mismatch in coordinates for ${axisName}.
              All points in a line must have consistent coordinate types.`);
          }
        }
      });
    }
  }
};
