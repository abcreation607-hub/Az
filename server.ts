import { createClient } from "@libsql/client";

type V={x:number;y:number;z:number}; type Player={id:string;name:string;position:V;rotation:number};
type Obj={id:string;position:V;ownerId:string;createdAt:number};

const db=createClient({url:process.env.TURSO_DATABASE_URL||"file:world.db",authToken:process.env.TURSO_AUTH_TOKEN});
await db.executeMultiple(`
CREATE TABLE IF NOT EXISTS world_objects(
 id TEXT PRIMARY KEY,x REAL NOT NULL,y REAL NOT NULL,z REAL NOT NULL,
 owner_id TEXT NOT NULL,created_at INTEGER NOT NULL
);`);

const players=new Map<string,Player>();
const sockets=new Map<string,ServerWebSocket<{id:string;name:string}>>();
const objects=new Map<string,Obj>();
const loaded=await db.execute("SELECT * FROM world_objects");
for(const r of loaded.rows){const o:Obj={id:String(r.id),position:{x:Number(r.x),y:Number(r.y),z:Number(r.z)},ownerId:String(r.owner_id),createdAt:Number(r.created_at)};objects.set(o.id,o)}

const valid=(p:any)=>p&&["x","y","z"].every(k=>typeof p[k]==="number"&&Number.isFinite(p[k])&&Math.abs(p[k])<=50000);
const broadcast=(m:any,except?:string)=>{const s=JSON.stringify(m);for(const[id,w]of sockets)if(id!==except&&w.readyState===1)w.send(s)};
const cleanName=(n:string|null)=>(n||"Explorer").replace(/[^\w .-]/g,"").trim().slice(0,24)||"Explorer";

const server=Bun.serve({port:Number(process.env.PORT||3000),async fetch(req){
 const u=new URL(req.url);
 if(u.pathname==="/health")return Response.json({ok:true,players:players.size,objects:objects.size});
 if(u.pathname==="/ws"){
   const id=crypto.randomUUID(),name=cleanName(u.searchParams.get("name"));
   return server.upgrade(req,{data:{id,name}})?undefined:new Response("WebSocket upgrade failed",{status:400});
 }
 const path=u.pathname==="/"?"./public/index.html":"./public"+u.pathname;
 const f=Bun.file(path); return await f.exists()?new Response(f):new Response("Not found",{status:404});
},websocket:{open(ws){
 const {id,name}=ws.data;const p:Player={id,name,position:{x:0,y:2,z:0},rotation:0};
 players.set(id,p);sockets.set(id,ws);
 ws.send(JSON.stringify({type:"welcome",self:p,players:[...players.values()].filter(a=>a.id!==id),objects:[...objects.values()]}));
 broadcast({type:"player_joined",player:p},id);
},async message(ws,raw){
 let m:any;try{m=JSON.parse(String(raw))}catch{return}
 const p=players.get(ws.data.id);if(!p)return;
 if(m.type==="move"&&valid(m.position)){
   const d=Math.hypot(m.position.x-p.position.x,m.position.y-p.position.y,m.position.z-p.position.z);
   if(d<=8){p.position=m.position;p.rotation=Number.isFinite(m.rotation)?m.rotation:p.rotation;broadcast({type:"player_moved",player:p},p.id)}
 }
 if(m.type==="place"&&valid(m.position)){
   if(Math.hypot(m.position.x-p.position.x,m.position.y-p.position.y,m.position.z-p.position.z)>20)return;
   const o:Obj={id:crypto.randomUUID(),position:m.position,ownerId:p.id,createdAt:Date.now()};
   objects.set(o.id,o);
   await db.execute({sql:"INSERT INTO world_objects(id,x,y,z,owner_id,created_at) VALUES(?,?,?,?,?,?)",args:[o.id,o.position.x,o.position.y,o.position.z,o.ownerId,o.createdAt]});
   broadcast({type:"object_added",object:o});
 }
 if(m.type==="chat"&&typeof m.text==="string"){const text=m.text.trim().slice(0,300);if(text)broadcast({type:"chat",name:p.name,text})}
},close(ws){players.delete(ws.data.id);sockets.delete(ws.data.id);broadcast({type:"player_left",id:ws.data.id})}}});
console.log(`Open world server: http://localhost:${server.port}`);