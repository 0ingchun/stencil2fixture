// Shared by the file picker and ZIP filtering. Keep layer suffixes intact:
// .oln is a KiCad legacy PCB outline; .gpt/.gpb are alternate paste suffixes.
export const manufacturingExtensions = [
  'cam','gbr','gerber','gko','oln','gml','gbx','gbre','pho','art',
  'gtp','gbp','gpt','gpb',
  ...Array.from({length:33},(_,i)=>`gm${i}`),
];
export const fileAccept = ['zip',...manufacturingExtensions].map(e=>'.'+e).join(',');
export const isManufacturingFile = name => manufacturingExtensions.includes(name.split('.').at(-1).toLowerCase()) || /\.gm\d+$/i.test(name);
