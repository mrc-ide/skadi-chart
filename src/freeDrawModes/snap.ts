import * as d3 from "@/d3";
import { FreeDrawModeConfig } from "./mode";

export const snapMode: FreeDrawModeConfig = {
  canvasLine: context => d3.line()
    .x(d => d[0])
    .y(d => d[1])
    .context(context),

  svgLine: d3.line()
    .x(d => d[0])
    .y(d => d[1]),

  // todo continue, implement same hooks as smooth mode but for
  // snapping to pre defined values
};
