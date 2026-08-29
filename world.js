import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js";

const scene=new THREE.Scene();scene.background=new THREE.Color(0x79c9ff);scene.fog=new THREE.Fog(0x79c9ff,80,550);
const camera=new THREE.PerspectiveCamera(70,innerWidth/innerHeight,.1,1000);
const renderer=new THREE.WebGLRenderer({antialias:true});renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.shadowMap.enabled=true;document.body.append(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xffffff,0x406b32,2.2));const sun=new THREE.DirectionalLight(0xffffff,2.5);sun.position.set(100,150,50);sun.castShadow=true;scene.add(sun);
const ground=new THREE.Mesh(new THREE.PlaneGeometry(2000,2000),new THREE.MeshStandardMaterial({color:0x5e9b4e,roughness:1}));ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;scene.add(ground);

const CHUNK=80, chunks=new Map(), objects3=new Map(), players3=new Map();
function makeChunk(cx,cz){const key=`${cx},${cz}`;if(chunks.has(key))return;const g=new THREE.Group();const seed=Math.abs((cx*73856093)^(cz*19349663));
 for(let i=0;i<18;i++){const n=(seed*(i+3)*9301)%233280;const x=(n%CHUNK)-CHUNK/2+cx*CHUNK,z=((n/97)%CHUNK)-CHUNK/2+cz*CHUNK;if(Math.abs(x-cx*CHUNK)<8&&Math.abs(z-cz*CHUNK)<8)continue;
 const h=3+(n%12), tree=new THREE.Group();const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.35,.5,h*.45,7),new THREE.MeshStandardMaterial({color:0x704321}));trunk.position.y=h*.22;const crown=new THREE.Mesh(new THREE.SphereGeometry(1.8+(n%3),8,7),new THREE.MeshStandardMaterial({color:0x2d7b38}));crown.position.y=h*.55+1;tree.position.set(x,0,z);tree.add(trunk,crown);g.add(tree)}
 scene.add(g);chunks.set(key,g)}
function updateChunks(){if(!self)return;let cx=Math.floor(self.position.x/CHUNK),cz=Math.floor(self.position.z/CHUNK);for(let x=cx-2;x<=cx+2;x++)for(let z=cz-2;z<=cz+2;z++)makeChunk(x,z)}

const raycaster=new THREE.Raycaster(),mouse=new THREE.Vector2();let self=null,ws;const keys=new Set(),vel=new THREE.Vector3(),look={yaw:0,pitch:.35},distance=12;
const status=document.getElementById("status"),input=document.getElementById("input"),msgs=document.getElementById("msgs");
function log(t){const d=document.createElement("div");d.textContent=t;msgs.append(d);msgs.scrollTop=msgs.scrollHeight}
function send(m){if(ws?.readyState===1)ws.send(JSON.stringify(m))}
function playerMesh(color=0xffd22e){const g=new THREE.Group();const body=new THREE.Mesh(new THREE.CapsuleGeometry(.6,1.4,5,10),new THREE.MeshStandardMaterial({color}));body.position.y=1.3;body.castShadow=true;g.add(body);scene.add(g);return g}
function cube(o){const m=new THREE.Mesh(new THREE.BoxGeometry(2,2,2),new THREE.MeshStandardMaterial({color:0x8b4cff}));m.position.set(o.position.x,o.position.y+1,o.position.z);m.castShadow=true;m.receiveShadow=true;scene.add(m);objects3.set(o.id,m)}
function connect(){let name=localStorage.owname||prompt("Player name","Explorer")||"Explorer";localStorage.owname=name;ws=new WebSocket((location.protocol==="https:"?"wss":"ws")+"://"+location.host+"/ws?name="+encodeURIComponent(name));
 ws.onopen=()=>status.textContent="Connected · Public";ws.onclose=()=>{status.textContent="Reconnecting";setTimeout(connect,1500)};
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.type==="welcome"){self=m.self;m.players.forEach(addPlayer);m.objects.forEach(cube)}
 if(m.type==="player_joined")addPlayer(m.player);if(m.type==="player_left"){players3.get(m.id)?.removeFromParent();players3.delete(m.id)}
 if(m.type==="player_moved"){let a=players3.get(m.player.id);if(a){a.userData.target.set(m.player.position.x,m.player.position.y,m.player.position.z);a.userData.rotation=m.player.rotation}}
 if(m.type==="object_added")cube(m.object);if(m.type==="chat")log(`${m.name}: ${m.text}`)}}function addPlayer(p){if(players3.has(p.id))return;const a=playerMesh();a.position.set(p.position.x,p.position.y,p.position.z);a.userData.target=a.position.clone();players3.set(p.id,a)}
connect();

addEventListener("keydown",e=>{if(e.target===input)return;keys.add(e.key.toLowerCase())});addEventListener("keyup",e=>keys.delete(e.key.toLowerCase()));
renderer.domElement.addEventListener("click",e=>{if(!self)return;mouse.set(e.clientX/innerWidth*2-1,-(e.clientY/innerHeight)*2+1);raycaster.setFromCamera(mouse,camera);const hit=raycaster.intersectObject(ground)[0];if(hit){const p=hit.point;send({type:"place",position:{x:Math.round(p.x/2)*2,y:0,z:Math.round(p.z/2)*2}})}});
addEventListener("mousemove",e=>{if(document.pointerLockElement===renderer.domElement){look.yaw-=e.movementX*.003;look.pitch=Math.max(-.15,Math.min(1.1,look.pitch-e.movementY*.003))}});renderer.domElement.addEventListener("dblclick",()=>renderer.domElement.requestPointerLock());
input.onkeydown=e=>{if(e.key==="Enter"&&input.value.trim()){send({type:"chat",text:input.value});input.value="";input.blur()}};
let last=0,lastSend=0;
function tick(t){requestAnimationFrame(tick);const dt=Math.min((t-last)/1000,.05);last=t;if(self&&document.activeElement!==input){const forward=new THREE.Vector3(Math.sin(look.yaw),0,-Math.cos(look.yaw)),right=new THREE.Vector3(forward.z,0,-forward.x);vel.set(0,0,0);if(keys.has("w"))vel.add(forward);if(keys.has("s"))vel.sub(forward);if(keys.has("a"))vel.sub(right);if(keys.has("d"))vel.add(right);if(vel.lengthSq())vel.normalize().multiplyScalar(keys.has("shift")?14:7).multiplyScalar(dt);self.position.x+=vel.x;self.position.z+=vel.z;if(t-lastSend>50){lastSend=t;send({type:"move",position:self.position,rotation:look.yaw})}}
updateChunks();for(const a of players3.values()){a.position.lerp(a.userData.target,.18);a.rotation.y=a.userData.rotation||0}
if(self){const target=new THREE.Vector3(self.position.x,1.5,self.position.z),offset=new THREE.Vector3(Math.sin(look.yaw)*Math.cos(look.pitch),Math.sin(look.pitch)+.35,Math.cos(look.yaw)*Math.cos(look.pitch)).multiplyScalar(distance);camera.position.copy(target).add(offset);camera.lookAt(target)}
renderer.render(scene,camera)}requestAnimationFrame(tick);
addEventListener("resize",()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight)});