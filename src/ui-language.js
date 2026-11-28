import { initialLanguage, translate } from './i18n.js';
import { readPreference, systemLanguage } from './preferences.js';

let storage;
try { storage=globalThis.localStorage; }catch{}
// The previous key also stored automatically detected languages. A dedicated
// mode key avoids treating that old snapshot as an explicit user override.
export let languageMode=readPreference(storage,'stencil2fixture-language-mode',['auto','zh','en']);
export let language=initialLanguage(storage,navigator.languages?.length?navigator.languages:navigator.language);
const bindings=new Map(), attributes=new Map();
let cleanupQueued=false;
function cleanupLater(){
  if(cleanupQueued)return;cleanupQueued=true;
  queueMicrotask(()=>{cleanupQueued=false;for(const node of bindings.keys())if(!node.isConnected)bindings.delete(node);});
}
const resolve=source=>translate(typeof source==='function'?source():source,language);
export function setText(node,source) {
  if(typeof node==='string')node=document.querySelector(node);
  bindings.set(node,source);node.textContent=resolve(source);cleanupLater();
}
export function setAttribute(node,name,source) {
  if(typeof node==='string')node=document.querySelector(node);
  if(!attributes.has(node))attributes.set(node,new Map());
  attributes.get(node).set(name,source);node.setAttribute(name,resolve(source));
}
export function localizedOption(source,value) {
  const option=new Option('',value);setText(option,source);return option;
}
export function bindStaticText(root) {
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
  let node;
  while((node=walker.nextNode())) {
    if(bindings.has(node.parentNode)||!node.textContent.trim())continue;
    const original=node.textContent;bindings.set(node,original);node.textContent=resolve(original);
  }
  for(const el of root.querySelectorAll('[aria-label],[title]'))for(const attr of ['aria-label','title']) {
    if(el.hasAttribute(attr)&&!attributes.get(el)?.has(attr))setAttribute(el,attr,el.getAttribute(attr));
  }
}
export function setLanguage(value) {
  languageMode=['zh','en'].includes(value)?value:'auto';
  try {storage?.setItem('stencil2fixture-language-mode',languageMode);}catch{}
  refreshLanguage();
}
export function refreshLanguage() {
  language=languageMode==='auto'?systemLanguage(navigator.languages?.length?navigator.languages:navigator.language):languageMode;
  for(const [node,source] of bindings) {
    if(!node.isConnected){bindings.delete(node);continue;}
    node.textContent=resolve(source);
  }
  for(const [node,attrs] of attributes) {
    if(!node.isConnected){attributes.delete(node);continue;}
    for(const [name,source] of attrs)node.setAttribute(name,resolve(source));
  }
  document.documentElement.lang=language==='en'?'en':'zh-CN';
  document.title=`stencil2fixture · ${translate('钢网到夹具',language)}`;
  document.querySelector('meta[name="description"]').content=language==='en'
    ?'Convert stencil CAM / Gerber files to 3D-printable solder paste fixtures in your browser. Detect outlines and generate STL locally.'
    :'在浏览器中将钢网 CAM / Gerber 转换成可 3D 打印的刷锡膏夹具。自动识别轮廓，本地生成 STL。';
  window.dispatchEvent(new Event('stencil2fixture-languagechange'));
}
window.addEventListener('languagechange',()=>{if(languageMode==='auto')refreshLanguage();});
