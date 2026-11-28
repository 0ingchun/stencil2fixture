import { readPreference } from './preferences.js';

let storage;
try {storage=globalThis.localStorage;}catch{}
const system=matchMedia('(prefers-color-scheme: dark)');
let mode=readPreference(storage,'stencil2fixture-theme',['auto','light','dark']);
function applyTheme(){
  const theme=mode==='auto'?(system.matches?'dark':'light'):mode;
  document.documentElement.dataset.theme=theme;
  document.documentElement.style.colorScheme=theme;
  document.querySelector('meta[name="theme-color"]').content=theme==='dark'?'#101820':'#f3f5f6';
}
export function initTheme(){
  const select=document.querySelector('#theme');select.value=mode;
  select.onchange=()=>{
    mode=['light','dark'].includes(select.value)?select.value:'auto';
    try{storage?.setItem('stencil2fixture-theme',mode);}catch{}
    applyTheme();
  };
  system.addEventListener('change',()=>{if(mode==='auto')applyTheme();});
  applyTheme();
}
