import { isMeadow, paint } from './watercolor-art.js';

// Split full-grown stems into two depth planes. They pivot separately
// around their attachment to the ground, keeping fine brushwork cached.
export function specimen(kind, age, seed, sheet, wilt = 0) {
  // Vines share a single continuous climbing stem, including the leaf nodes.
  const split = !wilt && age === 1 && isMeadow(kind) && kind !== 25 && kind !== 26;
  const back = paint(kind,age,seed,sheet,split ? 'back' : 'all',wilt);
  const front = split ? paint(kind,age,seed,undefined,'front') : null;
  const strength = [1.8,1.3,1.6,.8,.85,.45,1.25,.87,1.45,1.9,2.2,2.7,2.1,2.4,1.1,1.4,1.05,1.55];
  const amplitude = age < 1 || wilt ? 0 : (strength[kind-10] ?? .25) * Math.PI/180;
  const frequency = .74 + (kind*13 % 11)*.052 + (seed%19)*.008;
  const phase = seed%137;
  const layers = [back,front].filter(Boolean).map(image=>({image,angle:0}));
  return {
    back, layers,
    draw(ctx,x,y,side,seconds) {
      const shift = seconds * frequency + phase;
      for(let i=0;i<layers.length;i++){
        const layer=layers[i];
        layer.angle = seconds == null ? 0 : amplitude * (
          .36*Math.sin(seconds*.85+x*.003) + .45*Math.sin(shift+i*.93) +
          .19*Math.sin(shift*1.93+phase+i*2.3));
        ctx.save();
        ctx.translate(x+side*.5,y+side*.89);
        ctx.rotate(layer.angle);
        ctx.drawImage(layer.image,-side*.5,-side*.89,side,side);
        ctx.restore();
      }
    },
    hit(dx,dy,radius) {
      for (const {image,angle} of layers) {
        const a=Math.cos(angle), b=Math.sin(angle);
        const x = (.5+(dx-.5)*a+(dy-.89)*b)*image.width;
        const y = (.89+(dy-.89)*a-(dx-.5)*b)*image.height;
        const pixels=image.getContext('2d').getImageData(x-radius,y-radius,2*radius,2*radius).data;
        for(let j=3;j<pixels.length;j+=4) if(pixels[j]>70) return true;
      }
      return false;
    }
  };
}

// A slow breeze does not require a full-rate animation loop. Respect the
// system motion setting, including changes made while the page is open.
export function breeze(render) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let frame, last=0, enabled=false;
  function animate(now) {
    if(now-last>=60) {
      last=now;
      render(now/1000);
    }
    frame=requestAnimationFrame(animate);
  }
  function update() {
    cancelAnimationFrame(frame);
    if(!enabled)return;
    if(reduced.matches) render(null);
    else frame=requestAnimationFrame(animate);
  }
  reduced.addEventListener('change',update);
  return {
    play(value) {
      if(value!==enabled) {
        enabled=value;
        update();
      }
    },
    time: () => reduced.matches ? null : performance.now()/1000,
    dispose() {
      reduced.removeEventListener('change',update);
      cancelAnimationFrame(frame);
    }
  };
}
