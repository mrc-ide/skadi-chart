# FreeDraw

## General idea and motivation

Odin2 has an interpolate function where you give it the time coords of a variable and the
y coords of a variable as two separate inputs and interpolate will interpolate between the
nearest two values at a given time.

We want FreeDraw to take a curve the user draws, sample points along the curve (say about
1000) and feed the x and y coordinates into Odin2 variables.

The current freedraw implementation does a little bit more than this. It also draws an SVG
line on the graph that is equivalent to your hand drawn graph (which is a canvas line).
The motivation for this is so you can draw another line on the graph with your previously
drawn line in the background as reference.

Since we ultimately want these points to go into Odin2, even if a user draws a line segment
(that doesn't extend to all time points), we still extrapolate the line to the start time
and end time so that the Odin2 model gets a complete curve at all times.

## Outline of how it works

This is a timeline of how a line gets drawn when the user interacts with the canvas:

1. When freedraw is drawn we create a blank skadi chart and then add a canvas that is
   overlayed on top of it.
1. When user "mousedown"s on the canvas we get the coordinates of the point and process
   it (what "process" means depends on the mode, more details below). The freedraw
   class holds the drawn points array which is all the points that will be drawn on the
   canvas (the coordinates of the trace). These are not the same as the points that the
   user has clicked on with the mouse since the user may click outside the bounds of the
   drawable region on the graph, for example if they click on the axes ticks instead of
   within the graph
1. We then filter these drawn points. What "filter" means also depends on the mode but
   for the smooth mode for example, filter is smoothing out the points by only taking the
   8th points to avoid a line that has too many shaky points from the user's hand.
1. We extrapolate the points (extend the line to the start time and end time). This also
   depends on the mode.
1. Lastly, we draw this line on the canvas.

We also need a get points function because we once we have the line on the canvas we need
to get 1000 evenly spaced points (not necessarily the points that the user has drawn).
This means we need to effectively get the length of the line, divide this by 1000 and get
the coordinates along the line at those divisions. SVG has a way to do this already but
this is too slow for us so instead we use a package "svg-path-properties" that is much
more optimised to do this.

## Modes

Freedraw is written in a configurable way. There are modes that change the way we draw the
line on the canvas. These modes have to follow a type interface with some hooks. Below is
an explanation for these hooks and how they may be used in the future.

* `canvasLine` - this is just a d3 line, however the difference is that for the smooth
  mode, we are using `d3.curveBasis`. See https://d3js.org/d3-shape/curve for more info.
  For a more discrete type of line we may use something like `d3.curveStep`
* `svgLine` - this is the same thing as the `canvasLine` however it is without the canvas
  context
* `processDrawnPoint` - this executes every time the mouse moves while it is down and
  processes the point. It is intended to be a guard against drawn points that don't make
  sense. For example, for smooth mode, if the drawn point is less than all the drawn points
  added previously, then it should be put at the start of the array as we want a function
  (functions can't loop back on themselves). If the drawn point is in the middle of the
  line, it won't be added to the drawn points array. Another idea would be a monotonic
  function: let's say it is an increasing function then the drawn point would not be added
  in if it is less than the previous point that was drawn (assuming it is drawn at the end
  of the line). Yet another idea is a snap mode, where the line can take a set of
  predefined values, say -1, 0 and 1. Then this function would take the point the user has
  clicked on and find the closest value out of -1, 0 and 1 and add one of these to the
  array of drawn points
* `filterDrawnPointsBeforePaint` - we have our valid points, however we may want to process
  these points before we draw them. For example, for the smooth mode, we filter and only use
  every 8th point (to get a smooth line as if we used every point, the line would be shaky),
  unless the point is where the user put their mousedown, in that case we always include that
  point. We also always include the first and last point. A valid question you may ask is,
  why are these not stored as the drawn points, i.e. why don't we just merge this hook with
  the `processDrawnPoint` hook? Take the smooth mode for example. Every 8th point (and
  mousedown and start and end points) are actually dependent on the start of the drawn
  points. If we just filtered out every 8th point while the user draws the line and don't
  store it anywhere, we lose the "8th point from the start" information completely (as the
  start point may keep moving back)
* `extrapolate` - this is logic to fill in the rest of the line that the user hasn't drawn
  based on the mode. For example, the smooth mode continues the line in a smooth way with the
  last drawn point to the end time. It does the same with the start point. Some ideas for
  different extrapolation functions. If you had an increasing function mode, then you could
  extrapolate 45 degrees upwards from the last point of the drawn segment. If you instead had
  a snap mode you could just do a constant continuation of the line. If you had some sort of
  distribution mode, distributions need the area under the curve to be finite and so their
  tails have to tend to 0 (imagine a bell curve). So your extrapolation function could bring
  the two ends of the drawn segment to 0 at the start and end time
* `getPoints` - this is the function that is called when someone wants the coords of the line
  drawn (in most cases so they can put this into the Odin2 runner as parameters). It should
  return an array of points. The freedraw class applies the `filterDrawnPointsBeforePaint`
  and `extrapolate` hooks before giving the line to this function (so that this array of
  points would be based off of the visual that the user is seeing). This function's job is to
  transform the line into an array of points. For the smooth function, it just takes 200
  evenly spaced points. You may ask, why not just do that for all modes? For some modes, like
  snap mode, we don't need evenly spaced 200 points for interpolating the line in Odin2.
  Instead we can just return the values at which the points change. i.e. value at which -1
  changes to 0 in the snap example above in `processDrawnPoint`

The current freedraw is based off the old interface of skadi chart and so to revive this, we
need to refactor for the new skadi chart interface. I also somewhat regret the responsive part
of the chart, as the simpler strategy is to just redraw the whole thing which is the one we
have been going for in skadi chart. The only problem is that for redrawing freedraw, we need to
remember the user's drawn points. This can be solved by letting the user of freedraw input an
initial set of drawn points and then it is their responsibility to extract drawn points from
freedraw and redraw the freedraw with the stored drawn points when the resize observer triggers.
