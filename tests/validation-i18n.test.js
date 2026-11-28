import test from 'node:test';
import assert from 'node:assert/strict';
import { parameters, defaults, validateParameters, validationMessage, fieldLabel } from '../src/parameters.js';
import { translate, initialLanguage } from '../src/i18n.js';
import { importFiles } from '../src/importer.js';
import { strToU8 } from 'fflate';

function issue(options){try{validateParameters({...defaults,...options});assert.fail('Expected validation error');}catch(error){assert.ok(error.code);return error;}}
test('每个输入项的范围错误对应同一字段，中文和英文均使用界面标签',()=>{
  for(const [id,p] of Object.entries(parameters))for(const value of [NaN,p.min-0.01,p.max+0.01]){
    const error=issue({[id]:value});assert.equal(error.code,'range');assert.deepEqual(error.fields,[id]);
    for(const lang of ['zh','en']){const text=validationMessage(error,lang);assert.ok(text.includes(fieldLabel(id,lang)));assert.ok(!text.includes('undefined'));}
  }
});
test('槽底错误给出可通过校验的高度，并仅定位实际需要调整的槽深',()=>{
  for(const [options,fields,height] of [
    [{pcbThickness:1.6},['baseThickness','earExtra'],3.4],
    [{stencilEarDepth:2.5},['baseThickness','stencilEarDepth'],3.3],
    [{pcbThickness:1.6,stencilEarDepth:2.6},['baseThickness','earExtra','stencilEarDepth'],3.4],
  ]){
    const error=issue(options);assert.equal(error.code,'floor');assert.deepEqual(error.fields,fields);assert.equal(error.params.required,height);
    assert.doesNotThrow(()=>validateParameters({...defaults,...options,baseThickness:height}));
    assert.ok(!error.fields.includes('pcbThickness'));assert.match(validationMessage(error,'en'),/measured board thickness/);
  }
});
test('挡边与边距错误分开定位，边距要求严格大于提示值',()=>{
  assert.deepEqual(issue({rimHeight:0.1}).fields,['rimHeight']);
  const error=issue({margin:9.2});assert.equal(error.code,'margin');assert.equal(error.params.required,9.2);
  assert.deepEqual(error.fields,['margin','stencilEarRadius','stencilGap']);
  assert.doesNotThrow(()=>validateParameters({...defaults,margin:9.3}));
});
test('关闭取件槽后不再要求修改无效槽深，PCB 定位槽仍保留底厚',()=>{
  const cfg={...defaults,pcbEarRadius:0,stencilEarRadius:0,earExtra:10,stencilEarDepth:10,baseThickness:1.8};
  assert.doesNotThrow(()=>validateParameters(cfg));
  const error=issue({...cfg,baseThickness:1.7});
  assert.equal(error.params.required,1.8);assert.deepEqual(error.fields,['baseThickness']);
  assert.ok(!validationMessage(error,'en').includes('or reduce'));
});
test('解析错误和嵌套二进制诊断翻译为英文，同时保留原始文件名与图层名',()=>{
  const file='钢网未识别.cam';let error;
  try{importFiles([{name:file,data:strToU8('invalid')}]);}catch(e){error=e;}
  const text=translate(error.message,'en');assert.ok(text.startsWith(file+': '));assert.match(text,/not a supported CAM350 ASCII/);
  assert.equal(translate('二进制 CAM：文件截断（字节 23）','en'),'Binary CAM: File truncated (byte 23)');
  assert.equal(translate('图层未识别（推测板框） · #1 · 52 × 24 mm · 钢网.cam','en'),'图层未识别 (inferred PCB outline) · #1 · 52 × 24 mm · 钢网.cam');
  assert.equal(translate('2 个闪光焊盘不作为板框；只提取闭合线轮廓。','en'),'2 flashed pads are excluded from board outlines; only closed line contours are extracted.');
});
test('语言设置优先于浏览器语言，禁用存储时仍能选用语言',()=>{
  assert.equal(initialLanguage({getItem:()=> 'en'},'zh-CN'),'en');
  assert.equal(initialLanguage({getItem:()=> 'zh'},'en-US'),'zh');
  assert.equal(initialLanguage({getItem:()=> 'invalid'},'en-US'),'en');
  assert.equal(initialLanguage({getItem:()=>{throw new Error('blocked');}},'zh-TW'),'zh');
  assert.equal(initialLanguage({getItem:()=> 'auto'},['fr-FR','zh-HK','en-US']),'zh');
  assert.equal(initialLanguage({getItem:()=> null},['ja-JP','en-GB','zh-CN']),'en');
  assert.equal(initialLanguage({getItem:()=> null},['ja-JP']),'en');
});
