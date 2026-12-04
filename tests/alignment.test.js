import test from 'node:test';
import assert from 'node:assert/strict';
import { crc32 } from 'node:zlib';
import { alignmentSVG, bitmapSize, withPrintDensity } from '../src/alignment.js';

test('PNG 的物理密度唯一、单位为米、CRC 正确，保留原图像数据',()=>{
  const input=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j5ZkAAAAASUVORK5CYII=','base64');
  const output=Buffer.from(withPrintDensity(withPrintDensity(input,3780),11811));
  let count=0;const unchanged=[output.subarray(0,8)];
  for(let pos=8;pos<output.length;){
    const size=output.readUInt32BE(pos),type=output.toString('ascii',pos+4,pos+8),end=pos+size+12;
    if(type==='pHYs'){
      count++;assert.equal(size,9);assert.equal(output.readUInt32BE(pos+8),11811);assert.equal(output.readUInt32BE(pos+12),11811);assert.equal(output[pos+16],1);
      assert.equal(output.readUInt32BE(end-4),crc32(output.subarray(pos+4,end-4)));
      assert.equal(pos,33); // Before IDAT, directly after IHDR.
    }else unchanged.push(output.subarray(pos,end));
    pos=end;
  }
  assert.equal(count,1);assert.deepEqual(Buffer.concat(unchanged),input);
});

test('位图尺寸保持毫米比例，大钢片控制画布内存且不裁切',()=>{
  for(const [w,h] of [[100,112.002],[150,142],[1110,1142],[1110,44]]){
    const size=bitmapSize(w,h);
    assert.ok(size.width*size.height<=32000000);assert.ok(Math.max(size.width,size.height)<=12000);
    assert.ok(Math.abs(size.width*1000/size.pixelsPerMeter-w)<=500/size.pixelsPerMeter);
    assert.ok(Math.abs(size.height*1000/size.pixelsPerMeter-h)<=500/size.pixelsPerMeter);
  }
  assert.equal(bitmapSize(150,142).dpi,300);assert.ok(bitmapSize(1110,1142).dpi<300);
});

test('纸张图保留非居中 PCB 的方向和原轮廓，实物单位与底座圆角正确',()=>{
  const data={report:{bounds:{max:[140,100,3.6]},parameters:{margin:2}},contours:{
    pcb:[[55,33],[95,33],[95,53],[55,53]],stencil:[[10,10],[130,10],[130,90],[10,90]]}};
  const before=JSON.stringify(data),screen=alignmentSVG(data),paper=alignmentSVG(data,'en',true);
  assert.equal(paper.width,150);assert.equal(paper.height,142);assert.match(paper.svg,/width="150mm" height="142mm"/);
  assert.match(paper.svg,/<text x="75" y="57"[^>]*>PCB/);assert.match(paper.svg,/rx="1"/);
  assert.match(paper.svg,/50 mm/);assert.match(paper.svg,/10 mm/);assert.match(paper.svg,/fill="white"/);
  assert.match(paper.svg,/Solid: PCB/);assert.equal(JSON.stringify(data),before);
  const contour=/<path d="(M55\.00000[^"]+)"/;
  assert.equal(screen.svg.match(contour)[1],paper.svg.match(contour)[1]);
});
