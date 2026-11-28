export function readPreference(storage,key,choices) {
  try {const value=storage?.getItem(key);if(choices.includes(value))return value;}catch{}
  return 'auto';
}
export function systemLanguage(languages) {
  for(const value of Array.isArray(languages)?languages:[languages]) {
    const code=String(value).toLowerCase().split('-')[0];
    if(code==='zh'||code==='en')return code;
  }
  return 'en';
}
