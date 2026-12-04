import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { zipSync, strToU8, unzipSync } from 'fflate';
import { demoCAM } from '../src/demo.js';
import { mixedCAM, mixedLayers, rect } from './fixtures/mixed-layer-cam.js';
import { crc32 } from 'node:zlib';

async function downloadBytes(page,selector){
  const event=page.waitForEvent('download');await page.locator(selector).click();
  const stream=await(await event).createReadStream(),chunks=[];
  for await(const chunk of stream)chunks.push(chunk);
  return Buffer.concat(chunks);
}

test('自定义钢网厚度具有单位、校验和英文标签，传入模型报告并在重新导入时重置',async({page})=>{
  await page.goto('./');await page.locator('#demo').click();await expect(page.locator('#download-stl')).toBeEnabled();
  await page.locator('#stencil-mode').selectOption('custom');
  await page.locator('#customWidth').fill('120');await page.locator('#customHeight').fill('120');
  const input=page.getByLabel('钢网厚度',{exact:true});await expect(input).toHaveValue('0.12');
  await expect(input.locator('..').locator('span')).toHaveText('mm');await expect(page.locator('#download-stl')).toBeEnabled();
  const base=await downloadBytes(page,'#download-stl');
  await input.fill('0.3');await expect(page.locator('#download-stl')).toBeEnabled();await page.locator('#show-refs').check();
  const report=JSON.parse((await downloadBytes(page,'#download-report')).toString());
  expect(report.source.stencil.thickness).toBe(.3);expect(report.parameters.stencilThickness).toBe(.3);expect(report.interference).toBeLessThan(.001);
  expect((await downloadBytes(page,'#download-stl')).equals(base)).toBe(true);
  await input.fill('');await expect(input).toHaveAttribute('aria-invalid','true');await expect(page.locator('#download-png')).toBeDisabled();
  await page.locator('#language').selectOption('en');await expect(page.locator('#status')).toContainText('Stencil thickness');
  await page.getByLabel('Stencil thickness',{exact:true}).fill('0');await expect(page.locator('#status')).toContainText('0.01');
  await page.getByLabel('Stencil thickness',{exact:true}).fill('0.3');await expect(page.locator('#download-stl')).toBeEnabled();
  await page.locator('#stencil-mode').selectOption('file');await expect(page.locator('#download-stl')).toBeEnabled();
  const file=JSON.parse((await downloadBytes(page,'#download-report')).toString());expect(file.parameters.stencilThickness).toBe(.12);
  await page.locator('#demo').click();await expect(page.locator('#download-stl')).toBeEnabled();await expect(page.locator('#customThickness')).toHaveValue('0.12');
});

test('所有长度参数有 mm 后缀，错误与语言切换保留单位及准确标签',async({page})=>{
  await page.goto('./');await page.locator('#demo').click();await expect(page.locator('#download-stl')).toBeEnabled();
  for(const input of await page.locator('input[type="number"]').all()){
    await expect(input.locator('..')).toHaveClass('number-wrap');await expect(input.locator('..').locator('span')).toHaveText('mm');
  }
  for(const value of await page.locator('.dimension-value').all())await expect(value).toContainText('mm');
  await page.getByLabel('PCB 实际厚度',{exact:true}).fill('20');await expect(page.locator('#pcbThickness')).toHaveAttribute('aria-invalid','true');
  await expect(page.locator('#pcbThickness')).toHaveAttribute('aria-describedby','pcbThickness-unit pcbThickness-error');
  await page.getByLabel('PCB 实际厚度',{exact:true}).fill('1');await expect(page.locator('#download-stl')).toBeEnabled();
  await expect(page.locator('#pcbThickness')).toHaveAttribute('aria-describedby','pcbThickness-unit');
  await page.locator('#language').selectOption('en');await expect(page.getByLabel('PCB thickness',{exact:true})).toHaveValue('1');
  await page.locator('#stencil-mode').selectOption('custom');await page.getByLabel('Stencil width',{exact:true}).fill('120');await page.getByLabel('Stencil height',{exact:true}).fill('80');
  await expect(page.locator('#download-png')).toBeEnabled();await page.locator('#theme').selectOption('dark');
  await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('平面图支持滚轮、拖动、按钮和双指缩放，重置及语言切换正确且 SVG 不随视图变化',async({page})=>{
  await page.goto('./');await page.locator('#demo').click();await expect(page.locator('#download-stl')).toBeEnabled();await page.locator('#view2d').click();
  const originalSVG=await downloadBytes(page,'#download-svg'),initial=await page.locator('#plan svg').getAttribute('viewBox');
  await page.locator('#plan-in').click();await expect(page.locator('#plan-scale')).toHaveText('125%');
  await page.locator('#plan-out').click();await expect(page.locator('#plan-scale')).toHaveText('100%');
  await page.locator('#plan').scrollIntoViewIfNeeded();const box=await page.locator('#plan').boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
  await page.mouse.move(x,y);await page.mouse.wheel(0,-100);await expect(page.locator('#plan-scale')).toHaveText('128%');
  const zoomed=await page.locator('#plan svg').getAttribute('viewBox');
  await page.mouse.down();await page.mouse.move(x+60,y+30,{steps:4});await page.mouse.up();
  const panned=await page.locator('#plan svg').getAttribute('viewBox');expect(panned).not.toBe(zoomed);
  await page.locator('#language').selectOption('en');await expect(page.locator('#plan svg')).toHaveAttribute('viewBox',panned);
  await page.locator('#language').selectOption('zh');expect((await downloadBytes(page,'#download-svg')).equals(originalSVG)).toBe(true);
  await page.locator('#fit').click();await expect(page.locator('#plan svg')).toHaveAttribute('viewBox',initial);
  await page.locator('#plan').scrollIntoViewIfNeeded();const touchBox=await page.locator('#plan').boundingBox(),tx=touchBox.x+touchBox.width/2,ty=touchBox.y+touchBox.height/2;
  const cdp=await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:0,x:tx-40,y:ty},{id:1,x:tx+40,y:ty}]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{id:0,x:tx-80,y:ty},{id:1,x:tx+80,y:ty}]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await expect(page.locator('#plan-scale')).toHaveText('200%');await cdp.detach();
  await page.locator('#fit').click();await expect(page.locator('#plan svg')).toHaveAttribute('viewBox',initial);
});

test('PNG 纸张导出含真实毫米密度、白底及原比例 PCB，预览缩放不改变位图',async({page})=>{
  await page.goto('./');await expect(page.locator('#download-png')).toBeDisabled();
  const board='%FSLAX36Y36*%%MOMM*%%ADD10C,0.1*%D10*X0Y0D02*X40000000Y0D01*X40000000Y20000000D01*X0Y20000000D01*X0Y0D01*M02*';
  await page.locator('#files').setInputFiles({name:'board.gko',mimeType:'text/plain',buffer:Buffer.from(board)});
  await page.locator('#use-custom-stencil').click();
  for(const [id,value] of Object.entries({customWidth:120,customHeight:80,customRadius:5,customOffsetX:5,customOffsetY:-7}))await page.locator('#'+id).fill(String(value));
  await expect(page.locator('#download-png')).toBeEnabled();await expect(page.locator('#paper-size')).toContainText('150 × 142 mm · 300 dpi');
  const png=await downloadBytes(page,'#download-png');expect(png.subarray(0,8).toString('hex')).toBe('89504e470d0a1a0a');
  const width=png.readUInt32BE(16),height=png.readUInt32BE(20);let ppm,count=0;
  for(let pos=8;pos<png.length;){const size=png.readUInt32BE(pos),end=pos+size+12,type=png.toString('ascii',pos+4,pos+8);
    if(type==='pHYs'){count++;ppm=png.readUInt32BE(pos+8);expect(png.readUInt32BE(pos+12)).toBe(ppm);expect(png[pos+16]).toBe(1);expect(png.readUInt32BE(end-4)).toBe(crc32(png.subarray(pos+4,end-4)));}pos=end;
  }
  expect(count).toBe(1);expect(ppm).toBe(11811);expect(Math.abs(width*1000/ppm-150)).toBeLessThan(.05);expect(Math.abs(height*1000/ppm-142)).toBeLessThan(.05);
  const pixels=await page.evaluate(async({base64,ppm})=>{
    const img=new Image();img.src='data:image/png;base64,'+base64;await img.decode();
    const c=document.createElement('canvas');c.width=img.width;c.height=img.height;const ctx=c.getContext('2d');ctx.drawImage(img,0,0);
    const white=Array.from(ctx.getImageData(0,0,1,1).data);
    // The 40 x 20 mm PCB starts at (60,57) mm in the full page; read its top edge.
    const y=Math.round(57*ppm/1000),row=ctx.getImageData(0,y,c.width,1).data,hits=[];
    for(let x=Math.round(58*ppm/1000);x<Math.round(102*ppm/1000);x++)if(row[x*4]<80&&row[x*4+1]<80&&row[x*4+2]<80)hits.push(x);
    return {white,edge:(Math.max(...hits)-Math.min(...hits))*1000/ppm};
  },{base64:png.toString('base64'),ppm});
  expect(pixels.white).toEqual([255,255,255,255]);expect(Math.abs(pixels.edge-40)).toBeLessThan(.3);
  await page.locator('#view2d').click();await page.locator('#plan-in').click();await page.locator('#plan-in').click();
  expect((await downloadBytes(page,'#download-png')).equals(png)).toBe(true);
  await page.locator('#language').selectOption('en');await expect(page.locator('#paper-size')).toContainText('Full print size');await expect(page.locator('#download-png')).toHaveText('Export alignment PNG');
  await page.locator('#customRadius').fill('60');await expect(page.locator('#download-png')).toBeDisabled();
});

test('载入示例与上传同一公开 ZIP 的 STL 字节和几何报告一致',async({page})=>{
  await page.goto('./');
  const responseEvent=page.waitForResponse(r=>r.url().endsWith('/examples/sample-stencil.zip'));
  await page.locator('#demo').click();const response=await responseEvent;
  expect(response.status()).toBe(200);expect((await response.body()).equals(readFileSync('public/examples/sample-stencil.zip'))).toBe(true);
  await expect(page.locator('#status')).toContainText('示例模型已生成');
  await expect(page.locator('#file-summary')).toContainText('sample-stencil.zip');
  await expect(page.locator('#pcb-size')).toHaveText('17.78 × 17.78');
  const demoSTL=await downloadBytes(page,'#download-stl');
  const demoReport=JSON.parse((await downloadBytes(page,'#download-report')).toString());
  await page.locator('#files').setInputFiles('public/examples/sample-stencil.zip');
  await expect(page.locator('#status')).toContainText('夹具已生成');
  const uploadedSTL=await downloadBytes(page,'#download-stl');
  const uploadedReport=JSON.parse((await downloadBytes(page,'#download-report')).toString());
  expect(uploadedSTL.equals(demoSTL)).toBe(true);
  expect(demoReport.source.demo).toBe(true);expect(uploadedReport.source.demo).toBe(false);
  demoReport.source.demo=false;expect(uploadedReport).toEqual(demoReport);
});

test('公开示例下载失败可重试，延迟响应不会覆盖后来上传的文件',async({page})=>{
  const url='**/examples/sample-stencil.zip';
  await page.route(url,route=>route.fulfill({status:503,body:'unavailable'}));
  await page.goto('./');await page.locator('#demo').click();
  await expect(page.locator('#status')).toContainText('HTTP 503');await expect(page.locator('#download-stl')).toBeDisabled();
  await page.unroute(url);
  let release,entered;
  const pending=new Promise(resolve=>release=resolve),requested=new Promise(resolve=>entered=resolve);
  await page.route(url,async route=>{entered();await pending;await route.fulfill({status:200,contentType:'application/zip',body:readFileSync('public/examples/sample-stencil.zip')});});
  await page.locator('#demo').click();await requested;
  await page.locator('#files').setInputFiles({name:'user.cam',mimeType:'text/plain',buffer:Buffer.from(demoCAM())});
  await expect(page.locator('#status')).toContainText('夹具已生成');
  release();await page.waitForLoadState('networkidle');
  await expect(page.locator('#stencil-size')).toHaveText('120 × 120');await expect(page.locator('#file-summary')).toContainText('user.cam');
  await page.unroute(url);await page.locator('#demo').click();
  await expect(page.locator('#status')).toContainText('示例模型已生成');await expect(page.locator('#stencil-size')).toHaveText('50.002 × 50.002');
});

test('旧 Gerber ZIP 自动读取 oln 板框；不完整文件保留诊断并禁止导出',async({page})=>{
  const outline=(x,y,w,h)=>'%FSLAX36Y36*MOMM*%G71*%ADD10C,0.1*%D10*'+
    [[x,y],[x+w,y],[x+w,y+h],[x,y+h],[x,y]].map((p,i)=>`X${p[0]*1e6}Y${p[1]*1e6}D0${i===0?2:1}*`).join('')+'M02*';
  const upload=async entries=>page.locator('#files').setInputFiles({name:'legacy.zip',mimeType:'application/zip',buffer:Buffer.from(zipSync(Object.fromEntries(Object.entries(entries).map(([k,v])=>[k,strToU8(v)]))))});
  await page.goto('./');
  await upload({'StencilProject-PCB_Edges.oln':outline(20,30,40,20),'steel-outline.gbr':outline(0,0,100,100)});
  await expect(page.locator('#recognition')).toHaveText('已自动识别');await expect(page.locator('#status')).toContainText('夹具已生成');
  await expect(page.locator('#pcb-size')).toHaveText('40 × 20');await expect(page.locator('#download-stl')).toBeEnabled();
  await upload({'StencilProject-PCB_Edges.oln':outline(20,30,40,20)});
  await expect(page.locator('#status')).toContainText('尚未识别钢网外框');await expect(page.locator('#pcb-size')).toHaveText('40 × 20');await expect(page.locator('#download-stl')).toBeDisabled();
  await upload({'paste.GPT':'%FSLAX36Y36*%%MOMM*%%ADD10C,0.5*%D10*X0Y0D03*M02*'});
  await expect(page.locator('#recognition')).toHaveText('缺少外框');await expect(page.locator('#status')).toContainText('焊盘开口');
  await page.locator('.diagnostics').evaluate(el=>el.open=true);await expect(page.locator('#messages')).toContainText('1 个闪光焊盘');
  await expect(page.locator('#pcb-size')).toHaveText('—');await expect(page.locator('#download-stl')).toBeDisabled();
  await upload({'board.gko':outline(0,0,30,20).replace('G71*','G71*%LR90*%')});
  await expect(page.locator('#status')).toContainText('未支持');await expect(page.locator('#messages')).toContainText('LR90');await expect(page.locator('#download-stl')).toBeDisabled();
});

test('生产构建 /fixture/ 子路径：示例、3D、参数、下载、错误恢复',async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const requests=[];page.on('request',r=>requests.push(r.url()));
  await page.goto('./');await page.getByRole('button',{name:'载入示例'}).click();
  await expect(page.locator('#status')).toContainText('示例模型已生成');
  await expect(page.locator('#stencil-size')).toHaveText('50.002 × 50.002');
  const svgDownload=page.waitForEvent('download');await page.locator('#download-svg').click();await(await svgDownload).saveAs('tmp/browser-alignment.svg');
  const svg=readFileSync('tmp/browser-alignment.svg','utf8');
  expect(Number(svg.match(/width="([\d.]+)mm"/)[1])).toBeCloseTo(80.002,3);
  expect(svg).toContain('viewBox="-5 -5 ');
  await expect(page.locator('#viewer canvas')).toBeVisible();
  await page.screenshot({path:'tmp/web-desktop.png',fullPage:true});
  const dl=page.waitForEvent('download');await page.locator('#download-stl').click();const download=await dl;
  await download.saveAs('tmp/browser-fixture.stl');const stl=readFileSync('tmp/browser-fixture.stl');
  expect(stl.length).toBe(84+50*stl.readUInt32LE(80));
  await page.locator('#pcbThickness').fill('1.6');await expect(page.locator('#download-stl')).toBeDisabled();
  await expect(page.locator('#status')).toContainText('至少 0.8');
  await page.locator('#advanced').evaluate(el=>el.open=true);
  await page.locator('#baseThickness').fill('4');await expect(page.locator('#status')).toContainText('已生成');
  await expect(page.locator('#output-summary')).toContainText('4.6 mm');
  await page.locator('#view2d').click();await expect(page.locator('#plan svg')).toBeVisible();
  await page.locator('#pcb-select').selectOption(await page.locator('#stencil-select').inputValue());
  await expect(page.locator('#status')).toContainText('不能选择同一条轮廓');await expect(page.locator('#download-stl')).toBeDisabled();
  await page.getByRole('button',{name:'载入示例'}).click();await expect(page.locator('#status')).toContainText('已生成');
  expect(errors).toEqual([]);expect(requests.filter(u=>!u.startsWith('http://127.0.0.1:4173/fixture/')&&!u.startsWith('blob:'))).toEqual([]);
});

test('手机布局无横向溢出，可用平面预览',async({page})=>{
  await page.setViewportSize({width:390,height:844});await page.goto('./');await page.locator('#demo').click();
  await expect(page.locator('#status')).toContainText('已生成');await page.locator('#view2d').click();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.screenshot({path:'tmp/web-mobile.png',fullPage:true});
});

test('上传钢网 ZIP，无需手动输入几何尺寸',async({page})=>{
  const zip=zipSync({'fixture-350.cam':strToU8(demoCAM()),'unsupported.cam':strToU8('BE == Binary EDIF File\x1a')});
  await page.goto('./');await page.locator('#files').setInputFiles({name:'fixture.zip',mimeType:'application/zip',buffer:Buffer.from(zip)});
  await expect(page.locator('#status')).toContainText('夹具已生成',{timeout:30000});
  await expect(page.locator('#pcb-size')).toHaveText('40.894 × 23.241');
  await expect(page.locator('#file-summary')).toContainText('fixture.zip');
  await expect(page.locator('#stencil-size')).toHaveText('120 × 120');
  const dl=page.waitForEvent('download');await page.locator('#download-report').click();await(await dl).saveAs('tmp/browser-report.json');
  const report=JSON.parse(readFileSync('tmp/browser-report.json','utf8'));
  expect(report.source.demo).toBe(false);expect(report.source.pcb.layer).toBe('gko');expect(report.source.stencil.layer).toBe('OutLine');
  expect(report.bounds.max[0]).toBeCloseTo(140,3);expect(report.interference).toBeLessThan(0.001);
  await page.screenshot({path:'tmp/web-upload.png',fullPage:true});
});

test('无 WebGL 时仍能导入多文件 Gerber 并导出夹具',async({page})=>{
  await page.addInitScript(()=>{
    const original=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(type,...args){return type.startsWith('webgl')?null:original.call(this,type,...args);};
  });
  await page.goto('./');
  const outline=(x,y,w,h)=>'%FSLAX36Y36*%%MOMM*%%ADD10C,0.1*%D10*'+
    [[x,y],[x+w,y],[x+w,y+h],[x,y+h],[x,y]].map((p,i)=>`X${p[0]*1e6}Y${p[1]*1e6}D0${i===0?2:1}*`).join('')+'M02*';
  await page.locator('#files').setInputFiles([
    {name:'stencil-outline.gbr',mimeType:'text/plain',buffer:Buffer.from(outline(-10,-10,120,120))},
    {name:'board.gko',mimeType:'text/plain',buffer:Buffer.from(outline(30,40,40,23))},
  ]);
  await expect(page.locator('#status')).toContainText('夹具已生成');
  await expect(page.locator('#plan svg')).toBeVisible();await expect(page.locator('#view3d')).toBeDisabled();
  await expect(page.locator('#pcb-offset')).toHaveText('0 / 1.5');
  await expect(page.locator('#download-stl')).toBeEnabled();
  await page.locator('#files').setInputFiles({name:'invalid.cam',mimeType:'text/plain',buffer:Buffer.from('invalid')});
  await expect(page.locator('#status')).toContainText('不是支持的 CAM350');await expect(page.locator('#download-stl')).toBeDisabled();
});

test('公开二进制 CAM ZIP 在 Pages 子路径自动识别并导出 STL',async({page})=>{
  await page.goto('./');
  const sampleURL=await page.locator('#sample-download').evaluate(el=>el.href);
  const response=await page.request.get(sampleURL);expect(response.status()).toBe(200);
  const bytes=await response.body();
  expect(bytes.equals(readFileSync('public/examples/sample-stencil.zip'))).toBe(true);
  await expect(page.locator('#sample-download')).toHaveAttribute('download','sample-stencil.zip');
  // Test exact hosted bytes separately from browser/OS download handling.
  await page.locator('#files').setInputFiles({name:'sample-stencil.zip',mimeType:'application/zip',buffer:bytes});
  await expect(page.locator('#recognition')).toHaveText('已自动识别');
  await expect(page.locator('#status')).toContainText('夹具已生成');
  await expect(page.locator('#pcb-size')).toHaveText('17.78 × 17.78');
  await expect(page.locator('#stencil-size')).toHaveText('50.002 × 50.002');
  await expect(page.locator('#output-summary')).toContainText('70.002 × 70.002 × 3.6');
  const reportEvent=page.waitForEvent('download');await page.locator('#download-report').click();await(await reportEvent).saveAs('tmp/binary-browser-report.json');
  const report=JSON.parse(readFileSync('tmp/binary-browser-report.json','utf8'));
  expect(report.source.pcb.layer).toBe('BoardOutline');expect(report.source.stencil.layer).toBe('CuttingOutside');
  expect(report.interference).toBeLessThan(0.001);expect(report.components).toBe(1);
  const stlEvent=page.waitForEvent('download');await page.locator('#download-stl').click();await(await stlEvent).saveAs('tmp/binary-browser.stl');
  const stl=readFileSync('tmp/binary-browser.stl'), count=stl.readUInt32LE(80), max=[-Infinity,-Infinity,-Infinity];
  expect(stl.length).toBe(84+50*count);
  for(let t=0;t<count;t++)for(let v=0;v<3;v++)for(let a=0;a<3;a++)max[a]=Math.max(max[a],stl.readFloatLE(84+50*t+12+12*v+4*a));
  expect(max[0]).toBeCloseTo(70.002,3);expect(max[1]).toBeCloseTo(70.002,3);expect(max[2]).toBeCloseTo(3.6,3);
  await page.screenshot({path:'tmp/web-public-sample.png',fullPage:true});
});

test('单独上传二进制 CAM，不依赖同包 Gerber',async({page})=>{
  const entries=unzipSync(readFileSync('public/examples/sample-stencil.zip'));
  const [name,data]=Object.entries(entries).find(([name])=>name.toLowerCase().endsWith('.cam'));
  await page.goto('./');await page.locator('#files').setInputFiles({name,mimeType:'application/octet-stream',buffer:Buffer.from(data)});
  await expect(page.locator('#status')).toContainText('夹具已生成');
  await expect(page.locator('#pcb-size')).toHaveText('17.78 × 17.78');
  await expect(page.locator('#stencil-size')).toHaveText('50.002 × 50.002');
});

test('混层板框自动生成、提示推测、报告溯源和歧义恢复',async({page})=>{
  await page.goto('./');
  const upload=layers=>page.locator('#files').setInputFiles({name:'mixed.cam',mimeType:'text/plain',buffer:Buffer.from(mixedCAM(layers))});
  await upload();await expect(page.locator('#recognition')).toHaveText('已推测板框');
  await expect(page.locator('#status')).toContainText('夹具已生成');
  await expect(page.locator('#status')).toContainText('PCB 板框为自动推测');
  await expect(page.locator('#pcb-size')).toHaveText('52 × 24');
  await expect(page.locator('#recognition-hint')).toContainText('4 阻焊');
  const event=page.waitForEvent('download');await page.locator('#download-report').click();
  await(await event).saveAs('tmp/inferred-report.json');const report=JSON.parse(readFileSync('tmp/inferred-report.json','utf8'));
  expect(report.source.pcb.inferred).toBe(true);expect(report.source.pcb.inference.padCount).toBe(3);
  const layers=mixedLayers();layers[1].loops.push(rect(-25,-11,50,22));await upload(layers);
  await expect(page.locator('#recognition')).toHaveText('待补全轮廓');await expect(page.locator('#download-stl')).toBeDisabled();
  const option=page.locator('#pcb-select option').filter({hasText:'4 阻焊 · #1'});
  await page.locator('#pcb-select').selectOption(await option.getAttribute('value'));
  await expect(page.locator('#recognition')).toHaveText('已手动选择');await expect(page.locator('#status')).toContainText('夹具已生成');
  await expect(page.locator('#recognition-hint')).not.toContainText('推测');
});



test('错误定位与中英切换：标签一致、展开高级设置、保留参数并恢复导出',async({page})=>{
  await page.goto('./');await page.locator('#demo').click();await expect(page.locator('#download-stl')).toBeEnabled();
  const original=await downloadBytes(page,'#download-stl');
  await page.getByLabel('PCB 实际厚度',{exact:true}).fill('1.6');
  await expect(page.locator('#status')).toContainText('“支撑面高度”增加至至少 3.4 mm');
  await expect(page.locator('#advanced')).toHaveAttribute('open','');
  await expect(page.locator('#baseThickness')).toHaveAttribute('aria-invalid','true');
  await expect(page.locator('#pcbThickness')).not.toHaveAttribute('aria-invalid','true');
  await expect(page.locator('#stencilEarDepth')).not.toHaveAttribute('aria-invalid','true');
  await page.getByRole('button',{name:'跳转到选项 · 支撑面高度',exact:true}).click();await expect(page.locator('#baseThickness')).toBeFocused();
  const selected=await page.locator('#pcb-select').inputValue();
  await page.locator('#language').selectOption('en');
  await expect(page.locator('html')).toHaveAttribute('lang','en');
  await expect(page.getByLabel('Support height',{exact:true})).toHaveValue('3');
  await expect(page.locator('#status')).toContainText('Increase “Support height” to at least 3.4 mm');
  await expect(page.locator('#baseThickness-error')).toHaveText('Increase Support height to at least 3.4 mm.');
  await expect(page.locator('#pcbThickness')).toHaveValue('1.6');await expect(page.locator('#pcb-select')).toHaveValue(selected);
  await page.getByRole('button',{name:'Go to setting · Support height',exact:true}).click();await expect(page.locator('#baseThickness')).toBeFocused();
  await page.getByLabel('Support height',{exact:true}).fill('3.4');await expect(page.locator('#status')).toContainText('Example generated');
  await expect(page.locator('[aria-invalid="true"]')).toHaveCount(0);await expect(page.locator('.field-error')).toHaveCount(0);
  await page.locator('#reset').click();await expect(page.locator('#download-stl')).toBeEnabled();
  expect((await downloadBytes(page,'#download-stl')).equals(original)).toBe(true);
  const svg=(await downloadBytes(page,'#download-svg')).toString();expect(svg).toContain('Stencil and PCB alignment');
  const uiText=await page.locator('#app').evaluate(root=>{const copy=root.cloneNode(true);copy.querySelector('#language').remove();return copy.textContent;});
  expect(uiText).not.toMatch(/[\p{Script=Han}]/u);
  await page.locator('#language').selectOption('zh');await expect(page.getByLabel('支撑面高度',{exact:true})).toHaveValue('3');
  await expect(page.locator('#status')).toContainText('示例模型已生成');
  await page.locator('#language').selectOption('en');await page.reload();await expect(page.locator('#demo')).toHaveText('Load example');
});

test('范围与轮廓报错只标记对应选项，英文解析诊断可切回中文',async({page})=>{
  await page.goto('./');await page.locator('#language').selectOption('en');await page.locator('#demo').click();await expect(page.locator('#download-stl')).toBeEnabled();
  await page.locator('#advanced').evaluate(el=>el.open=true);
  await page.getByLabel('Rim height',{exact:true}).fill('0.1');await expect(page.locator('#status')).toContainText('“Rim height” is invalid');
  await expect(page.locator('[aria-invalid="true"]')).toHaveCount(1);await expect(page.locator('#rimHeight')).toHaveAttribute('aria-invalid','true');
  await page.getByLabel('Rim height',{exact:true}).fill('0.6');await expect(page.locator('#download-stl')).toBeEnabled();
  await page.getByLabel('PCB clearance',{exact:true}).fill('3');await expect(page.locator('#status')).toContainText('“PCB clearance” is invalid');
  await expect(page.locator('[aria-invalid="true"]')).toHaveCount(1);
  await page.locator('#reset').click();await expect(page.locator('#download-stl')).toBeEnabled();
  await page.locator('#pcb-select').selectOption(await page.locator('#stencil-select').inputValue());
  await expect(page.locator('#status')).toContainText('cannot use the same contour');await expect(page.locator('#pcb-select')).toHaveAttribute('aria-invalid','true');
  await page.locator('#files').setInputFiles({name:'invalid.cam',mimeType:'text/plain',buffer:Buffer.from('invalid')});
  await expect(page.locator('#status')).toContainText('not a supported CAM350 ASCII');await expect(page.locator('#messages')).toContainText('not a supported CAM350 ASCII');
  await page.locator('#language').selectOption('zh');await expect(page.locator('#status')).toContainText('不是支持的 CAM350');
});

test('英文手机布局和禁用语言存储仍可导入、切换和导出',async({page})=>{
  await page.addInitScript(()=>{Object.defineProperty(window,'localStorage',{get(){throw new Error('storage disabled');}});});
  await page.setViewportSize({width:390,height:844});await page.goto('./');await page.locator('#language').selectOption('en');
  await page.locator('#demo').click();await expect(page.locator('#status')).toContainText('Example generated');
  await page.locator('#view2d').click();await expect(page.locator('#plan svg')).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.screenshot({path:'tmp/web-mobile-en.png',fullPage:true});
  await page.locator('#language').selectOption('zh');await expect(page.locator('#status')).toContainText('示例模型已生成');
  await expect(page.locator('#download-stl')).toBeEnabled();
});


test('自动语言随浏览器偏好变化，手动选择优先且可恢复自动',async({page})=>{
  // The old release saved automatic detection too; do not lock that snapshot in.
  await page.addInitScript(()=>localStorage.setItem('stencil2fixture-language','en'));
  await page.goto('./');await expect(page.locator('#language')).toHaveValue('auto');await expect(page.locator('html')).toHaveAttribute('lang','zh-CN');
  await page.locator('#demo').click();await expect(page.locator('#download-stl')).toBeEnabled();
  const original=await downloadBytes(page,'#download-stl');
  const changeLanguages=values=>page.evaluate(values=>{Object.defineProperty(navigator,'languages',{configurable:true,get:()=>values});window.dispatchEvent(new Event('languagechange'));},values);
  await changeLanguages(['en-US','zh-CN']);await expect(page.locator('#demo')).toHaveText('Load example');
  await expect(page.locator('#language')).toHaveValue('auto');await expect(page.locator('#status')).toContainText('Example generated');
  await page.locator('#language').selectOption('zh');await changeLanguages(['en-GB']);await expect(page.locator('html')).toHaveAttribute('lang','zh-CN');
  await page.locator('#language').selectOption('auto');await expect(page.locator('html')).toHaveAttribute('lang','en');
  await changeLanguages(['fr-FR','zh-TW']);await expect(page.locator('html')).toHaveAttribute('lang','zh-CN');
  expect((await downloadBytes(page,'#download-stl')).equals(original)).toBe(true);
  await page.reload();await expect(page.locator('#language')).toHaveValue('auto');
});

test('默认深色跟随系统、手动覆盖可记住，主题切换不改变模型和报错',async({page})=>{
  await page.emulateMedia({colorScheme:'dark'});await page.goto('./');
  await expect(page.locator('#theme')).toHaveValue('auto');await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
  await expect(page.locator('.panel').first()).toHaveCSS('background-color','rgb(25, 38, 48)');
  await page.locator('#demo').click();await expect(page.locator('#download-stl')).toBeEnabled();const original=await downloadBytes(page,'#download-stl');
  await page.emulateMedia({colorScheme:'light'});await expect(page.locator('html')).toHaveAttribute('data-theme','light');
  await page.locator('#theme').selectOption('dark');await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
  expect((await downloadBytes(page,'#download-stl')).equals(original)).toBe(true);
  await page.locator('#pcbThickness').fill('1.6');await expect(page.locator('#status')).toContainText('3.4 mm');
  await page.locator('#theme').selectOption('light');await expect(page.locator('#baseThickness')).toHaveAttribute('aria-invalid','true');
  await page.emulateMedia({colorScheme:'dark'});await expect(page.locator('html')).toHaveAttribute('data-theme','light');
  await page.reload();await expect(page.locator('#theme')).toHaveValue('light');await expect(page.locator('html')).toHaveAttribute('data-theme','light');
  await page.locator('#theme').selectOption('auto');await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
  await page.reload();await expect(page.locator('#theme')).toHaveValue('auto');await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
  await page.locator('#language').selectOption('en');await page.setViewportSize({width:390,height:844});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.screenshot({path:'tmp/web-dark-mobile.png',fullPage:true});
});

test('禁用存储时语言和深色仍能跟随系统',async({page})=>{
  await page.addInitScript(()=>{Object.defineProperty(window,'localStorage',{get(){throw new Error('disabled');}});});
  await page.emulateMedia({colorScheme:'dark'});await page.goto('./');await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
  await page.emulateMedia({colorScheme:'light'});await expect(page.locator('html')).toHaveAttribute('data-theme','light');
  await page.locator('#theme').selectOption('dark');await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
  await page.locator('#theme').selectOption('auto');await expect(page.locator('html')).toHaveAttribute('data-theme','light');
  await page.evaluate(()=>{Object.defineProperty(navigator,'languages',{get:()=>['en-US']});window.dispatchEvent(new Event('languagechange'));});
  await expect(page.locator('#demo')).toHaveText('Load example');
});


test('生产页面读取嵌套 ZIP，显示 PCB 尺寸和缺钢网原因，补齐外框后可导出',async({page})=>{
  const outline=(x,y,w,h)=>'%FSLAX36Y36*%%MOMM*%%ADD10C,0.1*%D10*'+
    [[x,y],[x+w,y],[x+w,y+h],[x,y+h],[x,y]].map((p,i)=>`X${p[0]*1e6}Y${p[1]*1e6}D0${i?1:2}*`).join('')+'M02*';
  const inner=zipSync({'Gerber_BoardOutlineLayer.GKO':strToU8(outline(0,-87,93,87))});
  const buffer=Buffer.from(zipSync({'source/board.zip':inner,'source/copy.zip':inner}));
  await page.goto('./');await page.locator('#files').setInputFiles({name:'nested.zip',mimeType:'application/zip',buffer});
  await expect(page.locator('#pcb-size')).toHaveText('93 × 87');await expect(page.locator('#status')).toContainText('尚未识别钢网外框');
  await expect(page.locator('#download-stl')).toBeDisabled();
  await page.locator('#language').selectOption('en');await expect(page.locator('#status')).toContainText('Stencil outline was not detected');
  await page.locator('#files').setInputFiles([{name:'nested.zip',mimeType:'application/zip',buffer},
    {name:'stencil.gbr',mimeType:'text/plain',buffer:Buffer.from(outline(-10,-97,113,107))}]);
  await expect(page.locator('#status')).toContainText('Fixture generated');await expect(page.locator('#download-stl')).toBeEnabled();
});


test('只有 PCB 的嵌套 ZIP 可自定义圆角钢网，默认居中、偏移与报告一致',async({page})=>{
  const board='%FSLAX36Y36*%%MOMM*%%ADD10C,0.1*%D10*X0Y-87000000D02*X93000000Y-87000000D01*X93000000Y0D01*X0Y0D01*X0Y-87000000D01*M02*';
  const buffer=Buffer.from(zipSync({'original/board.zip':zipSync({'board.gko':strToU8(board)})}));
  await page.goto('./');await page.locator('#files').setInputFiles({name:'nested.zip',mimeType:'application/zip',buffer});
  await expect(page.locator('#use-custom-stencil')).toBeVisible();await page.locator('#use-custom-stencil').click();
  await expect(page.locator('#customWidth')).toHaveAttribute('aria-invalid','true');await expect(page.locator('#download-stl')).toBeDisabled();
  await page.getByLabel('钢网宽度',{exact:true}).fill('120');await page.getByLabel('钢网高度',{exact:true}).fill('120');
  await page.getByLabel('钢网圆角半径',{exact:true}).fill('3');await expect(page.locator('#status')).toContainText('夹具已生成');
  await expect(page.locator('#recognition')).toHaveText('自定义钢网');await expect(page.locator('#stencil-size')).toHaveText('120 × 120');
  await expect(page.locator('#pcb-offset')).toHaveText('0 / 0');
  const centered=await downloadBytes(page,'#download-stl');
  const initial=JSON.parse((await downloadBytes(page,'#download-report')).toString());
  expect(initial.source.stencil).toMatchObject({type:'custom',width:120,height:120,radius:3,offsetX:0,offsetY:0,center:[46.5,-43.5]});
  expect(initial.source.pcb.file).toContain('nested.zip/original/board.zip/board.gko');
  await page.locator('#customOffsetX').fill('5');await page.locator('#customOffsetY').fill('-7');await expect(page.locator('#download-stl')).toBeEnabled();
  await expect(page.locator('#pcb-offset')).toHaveText('5 / -7');expect((await downloadBytes(page,'#download-stl')).equals(centered)).toBe(false);
  const shifted=JSON.parse((await downloadBytes(page,'#download-report')).toString());expect(shifted.pcbOffset).toEqual([5,-7]);
  expect(shifted.source.stencil).toMatchObject({offsetX:5,offsetY:-7,center:[41.5,-36.5]});
  await page.locator('#view2d').click();const label=page.locator('#plan text').filter({hasText:/^PCB$/});
  expect(Number(await label.getAttribute('x'))).toBeCloseTo(75,4);expect(Number(await label.getAttribute('y'))).toBeCloseTo(77,4);
  await page.locator('#language').selectOption('en');await expect(page.getByLabel('Stencil width',{exact:true})).toHaveValue('120');
  await expect(page.locator('#status')).toContainText('custom stencil outline');await page.locator('#center-pcb').click();
  await expect(page.locator('#download-stl')).toBeEnabled();expect((await downloadBytes(page,'#download-stl')).equals(centered)).toBe(true);
  await page.locator('#customRadius').fill('61');await expect(page.locator('#status')).toContainText('half the shorter stencil side');
  await expect(page.locator('#download-stl')).toBeDisabled();await page.locator('#customRadius').fill('3');
  await page.locator('#customOffsetX').fill('80');await expect(page.locator('#status')).toContainText('not inside the custom stencil outline');
  await expect(page.locator('#customOffsetX')).toHaveAttribute('aria-invalid','true');await expect(page.locator('#download-stl')).toBeDisabled();
  await page.locator('#center-pcb').click();await expect(page.locator('#download-stl')).toBeEnabled();
  await page.locator('#theme').selectOption('dark');await page.setViewportSize({width:390,height:844});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.screenshot({path:'tmp/custom-stencil-mobile.png',fullPage:true});
});

test('自定义模式可退回文件坐标，新导入不会沿用旧钢网设置，快速修改不导出旧模型',async({page})=>{
  await page.goto('./');await page.locator('#demo').click();await expect(page.locator('#download-stl')).toBeEnabled();
  const original=await downloadBytes(page,'#download-stl');const selected=await page.locator('#stencil-select').inputValue();
  await page.locator('#stencil-mode').selectOption('custom');await page.locator('#customWidth').fill('100');await page.locator('#customHeight').fill('80');
  await expect(page.locator('#stencil-size')).toHaveText('100 × 80');await expect(page.locator('#download-stl')).toBeEnabled();
  await page.locator('#customWidth').fill('');await expect(page.locator('#download-stl')).toBeDisabled();
  await page.locator('#stencil-mode').selectOption('file');await expect(page.locator('#stencil-select')).toHaveValue(selected);
  await expect(page.locator('#download-stl')).toBeEnabled();expect((await downloadBytes(page,'#download-stl')).equals(original)).toBe(true);
  await page.locator('#stencil-mode').selectOption('custom');await page.locator('#customWidth').fill('100');await page.locator('#customOffsetX').fill('5');
  await page.locator('#demo').click();await expect(page.locator('#status')).toContainText('示例模型已生成');
  await expect(page.locator('#stencil-mode')).toHaveValue('file');await expect(page.locator('#customWidth')).toHaveValue('');
  await expect(page.locator('#customOffsetX')).toHaveValue('0');await expect(page.locator('#custom-stencil-panel')).toBeHidden();
  expect((await downloadBytes(page,'#download-stl')).equals(original)).toBe(true);
});
