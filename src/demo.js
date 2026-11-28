function roundedRect(x,y,w,h,r) {
  const points=[];
  for(const [cx,cy,start] of [[x+w-r,y+r,-90],[x+w-r,y+h-r,0],[x+r,y+h-r,90],[x+r,y+r,180]]) {
    for(let i=0;i<=24;i++) {const a=(start+i*90/24)*Math.PI/180;points.push([cx+r*Math.cos(a),cy+r*Math.sin(a)]);}
  }
  return points;
}
export function demoCAM() {
  const line=p=>`LINE ${p.length+1} ${[...p,p[0]].flat().map(v=>Math.round(v*500000)).join(' ')} 0`;
  return '*STATUSB\nVERSION 7.5.2\n*END_STATUS\n*LAYERSWID4\n1 OutLine 4\n2 gko 4\n*END_LAYERS\n*GRAPHIC\nLAYER 1\n'+line(roundedRect(0,0,120,120,1))+'\nLAYER 2\n'+line(roundedRect(40.304554,48.3795,40.893998,23.241,2.54))+'\n*END_GRAPHIC\n';
}
