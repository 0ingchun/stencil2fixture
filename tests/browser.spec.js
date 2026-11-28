import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { zipSync, strToU8, unzipSync } from 'fflate';
import { demoCAM } from '../src/demo.js';
import { mixedCAM, mixedLayers, rect } from './fixtures/mixed-layer-cam.js';

async function downloadBytes(page,selector){
  const event=page.waitForEvent('download');await page.locator(selector).click();
  const stream=await(await event).createReadStream(),chunks=[];
  for await(const chunk of stream)chunks.push(chunk);
  return Buffer.concat(chunks);
}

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

