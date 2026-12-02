import { doXY } from "@/helpers";
import { userAxisToAxPos } from "../axes/utils";
import { Lines } from "./types";
import { defaultPos } from "../axes/defaults";
import { CurrOutput as PrevOutput } from "../html/types";
import { AxisConfiguration } from "../axes/types";

const expectedTypes: Record<Pick<AxisConfiguration, "type">["type"], string> = {
  numerical: "number",
  categorical: "string"
}

// Runtime validation of types
export const validateLines = (lines: Lines, prevOutput: PrevOutput) => {
  for (const line of lines) {
    for (const point of line.points) {
      doXY((ax) => {
        const axisName = line.axisName?.[ax] ?? defaultPos[ax]
        const { position } = userAxisToAxPos(axisName);
        const coords = point[ax];
        for (let i = 0; i < coords.length; i++) {
          const axisType = prevOutput.chart[ax][position][i].type;
          const coord = coords[i];
          if (!axisType) throw new Error(`Axis type not found for ${axisName}`);
          if (typeof coord !== expectedTypes[axisType]) {
            throw new Error(`Invalid coordinate type for ${axisType} axis on ${axisName}:
            expected ${expectedTypes[axisType]}, got ${typeof coord}`);
          }
        }
      });
    }
  }
};