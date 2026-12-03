function createLiquidArt(palette) {
  const {glass, angleStep, volumeSteps, surfaceTable, tiltTable, flows, settle: settleFrames} = LIQUID_FRAMES;
  const {width, height, pivotX, pivotY, lipX, lipY} = glass;
  const radians = Math.PI/180;
  const mix = (a,b,t) => a + (b-a)*t;
  const clamp = (n, low, high) => Math.max(low,Math.min(high,n));
  const bottle = new Path2D('M15 14H69V99C69 114 57 124 42 124S15 114 15 99Z');
  const rim = new Path2D('M14 8H70Q74 8 74 12V15Q74 20 70 20H14Q10 20 10 15V12Q10 8 14 8Z');
  const cavity = new Path2D();
  glass.inner.forEach(([x,y], i) => i ? cavity.lineTo(x,y) : cavity.moveTo(x,y));
  cavity.closePath();
  const tiles = palette.map((_, index) => {
    const tile = document.createElement('canvas');
    tile.width = tile.height = 8;
    const ctx = tile.getContext('2d');
    ctx.strokeStyle = ctx.fillStyle = '#3928568a';
    ctx.lineWidth = 1;
    const marks = [
      'M4 2a2 2 0 1 0 0 4 2 2 0 1 0 0-4', 'M0 4H8', 'M-2 6L6-2M2 10L10 2', 'M4 0V8',
      'M2 2L6 6M6 2L2 6', 'M1 4L4 1L7 4L4 7Z', 'M1 4H7M4 1V7', 'M1 6L4 2L7 6'
    ];
    ctx.stroke(new Path2D(marks[index]));
    return tile;
  });
  let finishActive = null;
  let settleFrame = 0;
  let restoreSurface = null;

  function lookup(values, index) {
    const step = clamp(index,0,values.length-1);
    const lo = Math.floor(step);
    return mix(values[lo], values[Math.min(lo+1,values.length-1)],step-lo);
  }

  function surface(volume, angle) {
    const row = clamp(Math.abs(angle)/angleStep,0,surfaceTable.length-1);
    const lo = Math.floor(row);
    return mix(lookup(surfaceTable[lo],volume*volumeSteps),
      lookup(surfaceTable[Math.min(lo+1,surfaceTable.length-1)],volume*volumeSteps),row-lo);
  }

  function paintGlass(ctx) {
    const shade = ctx.createLinearGradient(13,0,72,0);
    shade.addColorStop(0,'#84699e62');
    shade.addColorStop(.13,'#fff9ffff');
    shade.addColorStop(.40,'#fff7ffa3');
    shade.addColorStop(.73,'#f1dfff75');
    shade.addColorStop(1,'#8c6b9c91');
    ctx.fillStyle = shade;
    ctx.fill(bottle);
    ctx.fillStyle = '#fffaff6c';
    ctx.fill(cavity);
  }

  function finishGlass(ctx) {
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#81658e9c';
    ctx.lineWidth = 1.3;
    ctx.stroke(bottle);
    ctx.strokeStyle = '#fffaffed';
    ctx.lineWidth = 2.5;
    ctx.stroke(new Path2D('M19.2 22V98Q19.2 111 29 116M64.3 24V94'));
    ctx.strokeStyle = '#fffaff9b';
    ctx.lineWidth = 1.1;
    ctx.stroke(new Path2D('M32 119Q43 123 53 118M24 28V54'));
    const lip = ctx.createLinearGradient(0,8,0,20);
    lip.addColorStop(0,'#fffaff');
    lip.addColorStop(.52,'#e9d7f2');
    lip.addColorStop(1,'#ba9bc9');
    ctx.fillStyle = lip;
    ctx.fill(rim);
    ctx.strokeStyle = '#8b6a9e';
    ctx.lineWidth = 1.05;
    ctx.stroke(rim);
    ctx.strokeStyle = '#fffbffd9';
    ctx.lineWidth = 1.5;
    ctx.stroke(new Path2D('M15 11H69'));
    ctx.strokeStyle = '#7e608a57';
    ctx.lineWidth = 1.2;
    ctx.stroke(new Path2D('M20 15H64'));
  }

  function glassSprite(paint) {
    const canvas = document.createElement('canvas');
    canvas.width = width*2;
    canvas.height = height*2;
    const ctx = canvas.getContext('2d');
    ctx.scale(2,2);
    paint(ctx);
    return canvas;
  }

  const glassBack = glassSprite(paintGlass);
  const glassFront = glassSprite(finishGlass);

  function layers(tube, delta, color) {
    const result = [];
    for (const item of tube) {
      const last = result[result.length-1];
      if (last?.color === item) last.volume++;
      else result.push({color:item,volume:1});
    }
    const top = result[result.length-1];
    if (top && (delta < 0 || top.color === color)) top.volume += delta;
    else if (delta > 0) result.push({volume:delta,color});
    return result.filter(layer => layer.volume > .001);
  }

  function surfacePath(ctx, y, wave, close) {
    const rimRadius = 23;
    ctx.beginPath();
    ctx.moveTo(-175,y);
    ctx.lineTo(-rimRadius,y);
    ctx.bezierCurveTo(-13,y + 3 + wave,10,y + 3 - wave,rimRadius,y);
    ctx.lineTo(175,y);
    if (close) {
      ctx.lineTo(175,160);
      ctx.lineTo(-175,160);
      ctx.closePath();
    }
  }

  function paintWater(ctx, stack, {angle, wave, patterned, falling, fallColor}) {
    ctx.save();
    ctx.clip(cavity);
    ctx.translate(pivotX,pivotY);
    ctx.rotate(-angle*radians);
    let volume = stack.reduce((sum, group) => sum + group.volume, 0);
    const waterline = surface(volume,angle);
    for (let i = stack.length-1; i >= 0; i--) {
      const group = stack[i];
      const [,body,light,dark] = palette[group.color];
      const y = surface(volume,angle);
      const slosh = i === stack.length-1 ? wave : 0;
      const dye = ctx.createLinearGradient(-25,0,26,0);
      dye.addColorStop(0,dark);
      dye.addColorStop(.18,body);
      dye.addColorStop(.40,light);
      dye.addColorStop(.64,body);
      dye.addColorStop(1,dark);
      surfacePath(ctx,y,slosh,true);
      ctx.fillStyle = dye;
      ctx.fill();
      if (patterned) {
        ctx.fillStyle = ctx.createPattern(tiles[group.color],'repeat');
        ctx.fill();
      }
      surfacePath(ctx,y,slosh,false);
      ctx.strokeStyle = light;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      if (group.volume >= .62 && Math.abs(angle) < 1) {
        ctx.fillStyle = '#fff8';
        ctx.beginPath();
        ctx.arc(12,y+8,1.6,0,2*Math.PI);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(8,y+14,.8,0,2*Math.PI);
        ctx.fill();
      }
      volume -= group.volume;
    }
    if (falling > 0 && angle === 0) {
      ctx.globalAlpha = falling;
      ctx.strokeStyle = palette[fallColor][1];
      ctx.lineWidth = 4.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0,0);
      ctx.quadraticCurveTo(-2,waterline*.60,0,waterline+2);
      ctx.stroke();
      ctx.strokeStyle = '#fff9df95';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-.8,1);
      ctx.quadraticCurveTo(-2.4,waterline*.60,-.7,waterline);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  function vessel(ctx, stack, options) {
    ctx.drawImage(glassBack,0,0,width,height);
    if (stack.length || options.falling) paintWater(ctx,stack,options);
    ctx.drawImage(glassFront,0,0,width,height);
  }

  function draw(canvas, tube, {patterned=false, wave=0, delta=0, color, falling=0} = {}) {
    const ctx = canvas.getContext('2d');
    ctx.setTransform(canvas.width/width,0,0,canvas.height/height,0,0);
    ctx.clearRect(0,0,width,height);
    vessel(ctx,layers(tube,delta,color),{angle:0,patterned,wave,falling,fallColor:color});
  }

  function presetFrame(frames, elapsed) {
    const position = clamp(elapsed/8,0,frames.length-1);
    const step = Math.floor(position);
    const a = frames[step], b = frames[Math.min(step+1,frames.length-1)];
    return a.map((n,i) => mix(n,b[i],position-step));
  }

  function waterStream(ctx, color, head, tail, start, end, size) {
    if (head <= tail || !head) return;
    const at = t => [mix(start.x,end.x,t), mix(start.y,end.y,t*t)];
    const [ax,ay] = at(tail), [bx,by] = at(head);
    const mid = at((head+tail)/2);
    ctx.lineCap = 'round';
    ctx.strokeStyle = palette[color][1];
    ctx.lineWidth = size;
    ctx.beginPath();
    ctx.moveTo(ax,ay);
    ctx.quadraticCurveTo(mid[0], 2*mid[1]-(ay+by)/2, bx,by);
    ctx.stroke();
    ctx.lineWidth = size*.29;
    ctx.strokeStyle = '#fff7e3bb';
    ctx.beginPath();
    ctx.moveTo(ax-.7,ay);
    ctx.quadraticCurveTo(mid[0]-.7,2*mid[1]-(ay+by)/2,bx-.7,by);
    ctx.stroke();
  }

  function transfer({stage, overlay, sourceButton, targetButton, source, target, quantity, patterned, sound}) {
    const sourceCanvas = sourceButton.querySelector('canvas'), targetCanvas = targetButton.querySelector('canvas');
    const rect = stage.getBoundingClientRect();
    function position(element) {
      const box = element.getBoundingClientRect();
      const scale = box.width/width;
      return {x:box.left-rect.left+pivotX*scale, y:box.top-rect.top+pivotY*scale, scale};
    }
    const start = position(sourceCanvas);
    const home = position(sourceButton.querySelector('.tube-well'));
    const end = position(targetCanvas);
    const ctx = overlay.getContext('2d');
    const ratio = clamp(devicePixelRatio,1,2);
    const pixelWidth = Math.ceil(rect.width*ratio);
    const pixelHeight = Math.ceil(rect.height*ratio);
    if (overlay.width !== pixelWidth) overlay.width = pixelWidth;
    if (overlay.height !== pixelHeight) overlay.height = pixelHeight;
    ctx.setTransform(ratio,0,0,ratio,0,0);
    ctx.clearRect(0,0,rect.width,rect.height);
    overlay.hidden = false;
    sourceCanvas.classList.add('flying');
    targetButton.classList.add('receiving');
    const color = source[source.length-1];
    const profile = flows[quantity];
    const bodyReach = height*start.scale + 10;
    let side = end.x >= start.x ? 1 : -1;
    if (end.x < bodyReach) side = -1;
    else if (rect.width-end.x < bodyReach) side = 1;
    const outlet = {x:end.x-side*end.scale*5,y:end.y-end.scale*28};
    const started = performance.now();
    let frame = 0, sounded = false;
    return new Promise(resolve => {
      const finish = settled => {
        cancelAnimationFrame(frame);
        overlay.hidden = true;
        sourceCanvas.classList.remove('flying');
        targetButton.classList.remove('receiving');
        finishActive = null;
        resolve(settled);
      };
      finishActive = () => finish(false);
      function paintFrame(now) {
        const elapsed = now-started;
        if (elapsed >= profile.duration) { finish(true); return; }
        const [flight,arc,drain,rise,head,tail,ripple] = presetFrame(profile.frames,elapsed);
        const pourAngle = lookup(tiltTable,(source.length-quantity*drain)*volumeSteps);
        const tilt = side*(pourAngle - tail*11)*flight;
        const sine = Math.sin(tilt*radians), cosine = Math.cos(tilt*radians);
        const liftX = start.scale * (side*lipX*cosine - lipY*sine);
        const liftY = start.scale * (side*lipX*sine + lipY*cosine);
        const base = elapsed < profile.liftTime ? start : home;
        const x = mix(base.x,outlet.x-liftX,flight);
        const y = mix(base.y,outlet.y-liftY,flight) - arc*start.scale*9;
        ctx.setTransform(ratio,0,0,ratio,0,0);
        ctx.clearRect(0,0,rect.width,rect.height);
        if (head > 0 && !sounded) { sound(); sounded = true; }
        const falling = clamp((head-.55)*2.2,0,1) * (1-tail);
        if (head > 0) draw(targetCanvas,target,{patterned,delta:quantity*rise,color,wave:ripple*6,falling});
        waterStream(ctx,color,head,tail,{x:x+liftX,y:y+liftY},end,clamp(start.scale*6.3,3,7));
        ctx.save();
        ctx.translate(x,y);
        ctx.rotate(tilt*radians);
        ctx.scale(start.scale,start.scale);
        ctx.translate(-pivotX,-pivotY);
        vessel(ctx,layers(source,-quantity*drain,color),{angle:tilt,patterned,wave:0,falling:0,fallColor:color});
        ctx.restore();
        frame = requestAnimationFrame(tick);
      }
      function tick(now) {
        try { paintFrame(now); }
        catch { finish(false); }
      }
      frame = requestAnimationFrame(tick);
    });
  }

  function stopSettling() {
    if (!settleFrame) return;
    cancelAnimationFrame(settleFrame);
    settleFrame = 0;
    restoreSurface?.();
    restoreSurface = null;
  }

  function ripple(canvas,tube,patterned) {
    const started = performance.now();
    restoreSurface = () => draw(canvas,tube,{patterned});
    function tick(now) {
      const elapsed = now-started;
      draw(canvas,tube,{patterned,wave:4*lookup(settleFrames,elapsed/8)});
      settleFrame = elapsed < 224 ? requestAnimationFrame(tick) : 0;
      if (!settleFrame) restoreSurface = null;
    }
    settleFrame = requestAnimationFrame(tick);
  }

  return {draw, transfer, ripple, stopSettling, cancel:() => finishActive?.()};
}
