const glass = {width:84, height:132, pivotX:42, pivotY:13, lipX:23, lipY:2};
const {pivotX, pivotY} = glass;
const angleStep = 2;
const volumeSteps = 16;

function bowlEdge(angle) {
  return [42 + 22 * Math.cos(angle), 99 + 20 * Math.sin(angle)];
}

// Sample the same rounded inner wall the renderer uses for its clipping mask.
glass.inner = [[20,15],[64,15], ...Array.from({length:25}, (_,i) =>
  bowlEdge(Math.PI * i/24).map(n => Math.round(n*100)/100))];

function area(polygon) {
  let twice = 0;
  for (let i = 0; i < polygon.length; i++) {
    const [x,y] = polygon[i];
    const [nextX,nextY] = polygon[(i+1) % polygon.length];
    twice += x*nextY - nextX*y;
  }
  return Math.abs(twice) / 2;
}

function below(polygon, cutoff) {
  const clipped = [];
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i], b = polygon[(i+1) % polygon.length];
    const aInside = a[1] >= cutoff, bInside = b[1] >= cutoff;
    if (aInside) clipped.push(a);
    if (aInside !== bInside) {
      const f = (cutoff-a[1]) / (b[1]-a[1]);
      clipped.push([a[0] + (b[0]-a[0])*f, cutoff]);
    }
  }
  return clipped;
}

// Four units leave headspace when upright. Find a horizontal slice of the
// same area for each tilt and fill amount at build time.
const unitArea = area(below(glass.inner, 28)) / 4;
const surfaceTable = [];
const spillVolumes = [];
for (let degrees = 0; degrees <= 154; degrees += angleStep) {
  const r = degrees * Math.PI/180, sin = Math.sin(r), cos = Math.cos(r);
  const rotated = glass.inner.map(([x,y]) => [
    (x-pivotX)*cos - (y-pivotY)*sin,
    (x-pivotX)*sin + (y-pivotY)*cos
  ]);
  const ys = rotated.map(point => point[1]);
  const minY = Math.min(...ys), maxY = Math.max(...ys);
  const lip = glass.lipX*sin + glass.lipY*cos;
  spillVolumes.push(area(below(rotated, lip))/unitArea);
  surfaceTable.push(Array.from({length:4*volumeSteps+1}, (_,i) => {
    let low = minY, high = maxY;
    const target = i/volumeSteps * unitArea;
    for (let j = 0; j < 15; j++) {
      const guess = (low+high)/2;
      if (area(below(rotated, guess)) > target) low = guess;
      else high = guess;
    }
    return Math.round((low+high)*50)/100;
  }));
}

const tiltTable = Array.from({length:4*volumeSteps+1}, (_,i) => {
  const first = spillVolumes.findIndex(volume => volume <= i/volumeSteps);
  return Math.max(65, Math.min(152, first < 0 ? 152 : first*angleStep + 2));
});

function smooth(t) {
  const x = Math.max(0, Math.min(1,t));
  return x*x*(3 - 2*x);
}

const round = x => Math.round(x*10000)/10000;
const flows = [null];
for (let quantity = 1; quantity <= 4; quantity++) {
  const liftTime = 94;
  const flowTime = 92 + 23*quantity;
  const returnTime = 94;
  const duration = liftTime + flowTime + returnTime;
  const frames = [];
  for (let millisecond = 0; millisecond <= Math.ceil(duration/8)*8; millisecond += 8) {
    const out = smooth(millisecond/liftTime);
    const back = smooth((millisecond-liftTime-flowTime+6)/(returnTime+6));
    const flight = out*(1-back);
    const flow = (millisecond-liftTime)/flowTime;
    frames.push([
      round(flight),
      round(Math.sin(flight*Math.PI)),
      round(smooth((flow+.04)/.99)),
      round(smooth((flow-.13)/.92)),
      round(smooth(flow/.19)),
      round(smooth((flow-.80)/.24)),
      round(Math.sin(flow*26)*smooth(flow/.21)*(1-smooth((flow-.70)/.39)))
    ]);
  }
  flows.push({duration,liftTime,frames});
}

const settle = Array.from({length:29}, (_,i) => {
  const t = i / 28;
  return round((1-t)**2 * Math.sin(t*5.6*Math.PI));
});

process.stdout.write('const LIQUID_FRAMES = ' + JSON.stringify({
  glass, angleStep, volumeSteps, surfaceTable, tiltTable, flows, settle
}) + ';');
