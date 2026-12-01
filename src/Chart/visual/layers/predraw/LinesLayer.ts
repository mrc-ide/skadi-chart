import { AxisNames, Lines } from "@/Chart/data/types";
import { CurrOutput as PrevOutput } from "@/Chart/config/types";
import { PredrawLayer, ZoomProperties } from "./PredrawLayer";
import { ScalesLayer } from "./ScalesLayer";
import { StartEnd } from "@/Chart/axes/types";
import { userAxisToAxPos } from "@/Chart/axes/utils";
import { Point, ScaleNumeric, XY } from "@/types";
import { doXYStartEnd, makeObjXYStartEnd } from "@/helpers";
import { customLineGenerator } from "../helpers/lines";
import { defaultPos } from "@/Chart/axes/defaults";

// The LinesLayer class handles shared lines data depended upon by TracesLayer and AreaLayer.

// TODO: Hook into zooming lifecycle hooks for
// (1) applying RDP algorithm (probably by re-calling updateLowResLinesSC) and
// (2) filtering lines to the visible viewport.
export class LinesLayer extends PredrawLayer {
  private lines: Lines = [];

// The LinesLayer class handles shared lines data and logic depended upon by TracesLayer and AreaLayer.
  private lowResLinesSC: {
    axisNames: AxisNames,
    points: Point[],
  }[] = [];
  private getNewPoint: XY<StartEnd<null | ((coord: number, t: number) => number)>> =
    makeObjXYStartEnd(() => null);
  getNewPointInverse: XY<StartEnd<null | ((coord: number, t: number) => number)>> =
    makeObjXYStartEnd(() => null);

  // Readonly version of linesDC
  get linesDC() {
    return this.lines;
  }

  // Readonly version of lowResLinesSC
  get currLinesSC() {
    return this.lowResLinesSC;
  }

  zoom = async (_zoomProperties: ZoomProperties) => {};

  constructor(
    private prevOutput: PrevOutput,
    private scalesLayer: ScalesLayer,
  ) {
    super();
    this.lines = this.prevOutput.dataState.lines;
    this.updateLowResLinesSC();
  };

  private updateLowResLinesSC = () => {
    const linesSC = this.linesDC.map(lDC => {
      const axisNameX = lDC.axisName?.x || defaultPos.x;
      const { position: xPos } = userAxisToAxPos(axisNameX);
      const configX = this.prevOutput.chart["x"][xPos];
      const scaleX = this.scalesLayer.scale("x", xPos, ...configX.map(c => c.type));

      const axisNameY = lDC.axisName?.y || defaultPos.y;
      const { position: yPos } = userAxisToAxPos(axisNameY);
      const configY = this.prevOutput.chart["y"][yPos];
      const scaleY = this.scalesLayer.scale("y", yPos, ...configY.map(c => c.type));
      return {
        axisNames: { x: axisNameX, y: axisNameY },
        points: lDC.points.map(p => ({ x: scaleX(p.x).SC, y: scaleY(p.y).SC })),
      };
    });

    // TODO: fix RDP with new data points type
    this.lowResLinesSC = linesSC;
    // const { RDPEpsilon } = this.prevOutput.configState.lines;
    // if (RDPEpsilon === null) {
    //   this.lowResLinesSC = linesSC;
    //   return;
    // }
    // this.lowResLinesSC = linesSC.map(l => {
    //   const slice = [0, l.length - 1] as [number, number];
    //   return doRDP(l, slice, RDPEpsilon);
    // });
  };

  beforeZoom = (zoomProperties: ZoomProperties) => {
    doXYStartEnd((ax, pos) => {
      if (!zoomProperties[ax][pos]) return;
      const { scales } = this.scalesLayer;
      const scale = scales[ax][pos].scale as ScaleNumeric;

      // we have to convert the extents to SC from DC to find out what pixel
      // scaling we need
      const newExtentDC = zoomProperties[ax][pos];
      const newExtentSC = [scale(newExtentDC[0]), scale(newExtentDC[1])];

      const oldExtentDC = scale.domain();
      const oldExtentSC = [scale(oldExtentDC[0]), scale(oldExtentDC[1])];

      const scaling = (oldExtentSC[1] - oldExtentSC[0]) / (newExtentSC[1] - newExtentSC[0]);

      // translation to make sure the start of the zoomed in graph is the start of the user
      // brush selection
      const offsetSC = scaling * scale(newExtentDC[0]) - scale(oldExtentDC[0]);
      const scaleRelative = scaling - 1;
      
      // this function gives us the coordinates at any point t (between 0 and 1) of the
      // animation, t = 0 gives the coords of the original trace, t = 1 gives the zoomed
      // in line coordinates
      this.getNewPoint[ax][pos] = (c, t) => c * (t * scaleRelative + 1) - t * offsetSC;

      // this function is helpful to the area layer but convenient to define here.
      // say we start at a number x_0 for time t = 0. At time step t = T, we would
      // get an intermediate point, x_T = getNewPoint(x_0, T). we can apply
      // getNewPointInverse to this intermediate point to get the original point, i.e.
      // getNewPointInverse(x_T, T) = x_0
      this.getNewPointInverse[ax][pos] = (c, t) => (c + t * offsetSC) / (t * scaleRelative + 1);
    });
  };

  afterZoom = () => this.updateLowResLinesSC();

  // d3 feeds this function with t, which goes from 0 to 1 during the animation,
  // with variable jumps based on your ease.
  getNewLineSC = (lineIdx: number, t: number) => {
    const line = this.lowResLinesSC[lineIdx];
    const { position: posX } = userAxisToAxPos(line.axisNames.x);
    const { position: posY } = userAxisToAxPos(line.axisNames.y);
    const getNewPointX = this.getNewPoint["x"][posX];
    const getNewPointY = this.getNewPoint["y"][posY];
    
    let intermediateLineSC: Point[];
    intermediateLineSC = line.points.map(p => {
      return {
        x: getNewPointX ? getNewPointX(p.x, t) : p.x,
        y: getNewPointY ? getNewPointY(p.y, t) : p.y,
      }
    });

    return customLineGenerator(intermediateLineSC, this.prevOutput.baseState.clipPathBounds)
      .join("");
  };
}
