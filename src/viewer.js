import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export function createViewer(host) {
  const scene=new THREE.Scene(); scene.background=new THREE.Color('#17232d');
  const camera=new THREE.PerspectiveCamera(35,1,0.1,5000); camera.up.set(0,0,1);
  const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2)); host.append(renderer.domElement);
  renderer.domElement.setAttribute('aria-label','夹具三维预览，拖动旋转，滚轮缩放');
  const controls=new OrbitControls(camera,renderer.domElement); controls.enableDamping=false;
  const hemi=new THREE.HemisphereLight('#e6f5ff','#3d5364',2.6); scene.add(hemi);
  const key=new THREE.DirectionalLight('#ffffff',3);key.position.set(-60,-100,180);scene.add(key);
  const fill=new THREE.DirectionalLight('#8bbbd4',1.5);fill.position.set(100,100,50);scene.add(fill);
  const group=new THREE.Group();scene.add(group);
  const grid=new THREE.GridHelper(1000,100,'#3c4c57','#243440');grid.rotation.x=Math.PI/2;grid.position.z=-0.15;scene.add(grid);
  let size=140, refs=[];
  const render=()=>renderer.render(scene,camera);
  controls.addEventListener('change',render);
  const observer=new ResizeObserver(()=>{
    const {width,height}=host.getBoundingClientRect();
    renderer.setSize(width,height);camera.aspect=width/height;camera.updateProjectionMatrix();render();
  }); observer.observe(host);
  function clear() {
    for(const child of [...group.children]) {group.remove(child);child.geometry.dispose();child.material.dispose();}
    refs=[];render();
  }
  function addMesh(data,color,opacity=1) {
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(data.positions,3));
    g.setIndex(new THREE.BufferAttribute(data.indices,1));
    const flat=g.toNonIndexed();g.dispose();flat.computeVertexNormals();
    const mat=new THREE.MeshStandardMaterial({color,roughness:0.65,metalness:0.08,transparent:opacity<1,opacity,depthWrite:opacity===1});
    const mesh=new THREE.Mesh(flat,mat);group.add(mesh);return mesh;
  }
  function fit() {
    camera.position.set(size*1.14,-size*1.25,size*1.32);
    controls.target.set(0,0,0);controls.update();render();
  }
  return {clear,fit,
    show(data) {
      clear(); const [w,h]=data.report.bounds.max;size=Math.max(w,h);
      group.position.set(-w/2,-h/2,0);
      addMesh(data.mesh,'#73b6bc');
      refs=[addMesh(data.pcbMesh,'#dbb069'),addMesh(data.stencilMesh,'#b8ccda',0.25)];
      refs.forEach(r=>r.visible=false);fit();
    },
    references(show) {refs.forEach(r=>r.visible=show);render();},
    top() {camera.position.set(0,-0.001,size*2.6);controls.target.set(0,0,0);controls.update();render();},
  };
}
