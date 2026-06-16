// ============================================
// TOP-DOWN GTA-STYLE GAME
// Complete HTML5 Canvas implementation
// ============================================

// Game Configuration
const CONFIG = {
    canvasWidth: 1200,
    canvasHeight: 800,
    worldWidth: 2000,
    worldHeight: 2000,
    tileSize: 40,
    cameraLerpFactor: 0.1,
    playerSpeed: 200,
    playerAcceleration: 5,
    playerFriction: 0.92,
    playerRotationSpeed: 3,
    vehicleAcceleration: 300,
    vehicleMaxSpeed: 400,
    vehicleFriction: 0.95,
    vehicleTurnRate: 2.5,
    vehicleDriftThreshold: 0.7,
    dayLength: 120,
    maxParticles: 200,
    maxNPCs: 20,
    npcSpawnRate: 3,
    weaponDamage: 25,
    weaponRange: 500,
    weaponFireRate: 200,
    policeSpawnThreshold: 3,
    maxWantedLevel: 5
};

// Game State
const state = {
    canvas: null, ctx: null, minimapCanvas: null, minimapCtx: null,
    keys: {}, mouse: { x: 0, y: 0, down: false },
    camera: { x: 0, y: 0, zoom: 1 },
    player: null, world: null,
    vehicles: [], pedestrians: [], projectiles: [], particles: [],
    time: 0, dayTime: 0.5, lastTime: 0, deltaTime: 0,
    health: 100, armor: 100, money: 0, wantedLevel: 0,
    currentWeapon: 0, weapons: [], lastShotTime: 0,
    isRunning: false, showHelp: false,
    npcSpawnTimer: 0
};

// ============================================
// UTILITY FUNCTIONS
// ============================================
function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }
function lerp(a, b, t) { return a + (b - a) * t; }
function dist(x1, y1, x2, y2) { return Math.sqrt((x2-x1)**2 + (y2-y1)**2); }
function rnd(min, max) { return Math.random() * (max - min) + min; }
function rndInt(min, max) { return Math.floor(Math.random() * (max - min + 1)) + min; }
function normAngle(a) { while(a < 0) a += Math.PI*2; while(a >= Math.PI*2) a -= Math.PI*2; return a; }
function rectsOverlap(x1,y1,w1,h1, x2,y2,w2,h2) {
    return x1 < x2+w2 && x1+w1 > x2 && y1 < y2+h2 && y1+h1 > y2;
}
function getCollisionNormal(r1, r2) {
    const ol = r1.x + r1.width - r2.x, or = r2.x + r2.width - r1.x;
    const ot = r1.y + r1.height - r2.y, ob = r2.y + r2.height - r1.y;
    const m = Math.min(ol, or, ot, ob);
    if(m === ol) return {x:-1,y:0}; if(m === or) return {x:1,y:0};
    if(m === ot) return {x:0,y:-1}; if(m === ob) return {x:0,y:1};
    return {x:0,y:0};
}

// ============================================
// TILE TYPES
// ============================================
const TILE = {EMPTY:0, ROAD:1, SIDEWALK:2, BUILDING:3, GRASS:4, WATER:5, ROAD_DASH:6};
const TILE_COLORS = {0:'#222',1:'#333',2:'#666',3:'#444',4:'#282',5:'#148',6:'#333'};

// ============================================
// WORLD GENERATION
// ============================================
class World {
    constructor(w, h, ts) {
        this.width = w; this.height = h; this.tileSize = ts;
        this.gridWidth = Math.ceil(w/ts); this.gridHeight = Math.ceil(h/ts);
        this.grid = []; this.buildings = []; this.spawnPoints = []; this.waypoints = [];
        this.generate();
    }
    generate() {
        for(let y=0; y<this.gridHeight; y++) {
            this.grid[y] = [];
            for(let x=0; x<this.gridWidth; x++) this.grid[y][x] = TILE.GRASS;
        }
        this.generateRoads(); this.generateBuildings(); this.generateWater();
        this.generateSpawnPoints(); this.generateWaypoints();
    }
    generateRoads() {
        const bw=2, bs=8;
        for(let y=0; y<this.gridHeight; y+=bs+bw)
            for(let x=0; x<this.gridWidth; x++) if(y<this.gridHeight) this.setTile(x,y,TILE.ROAD);
        for(let x=0; x<this.gridWidth; x+=bs+bw)
            for(let y=0; y<this.gridHeight; y++) if(x<this.gridWidth) this.setTile(x,y,TILE.ROAD);
        for(let y=0; y<this.gridHeight; y++) for(let x=0; x<this.gridWidth; x++) {
            if(this.getTile(x,y)===TILE.ROAD) {
                if(this.getTile(x+1,y)===TILE.GRASS) this.setTile(x+1,y,TILE.SIDEWALK);
                if(this.getTile(x-1,y)===TILE.GRASS) this.setTile(x-1,y,TILE.SIDEWALK);
                if(this.getTile(x,y+1)===TILE.GRASS) this.setTile(x,y+1,TILE.SIDEWALK);
                if(this.getTile(x,y-1)===TILE.GRASS) this.setTile(x,y-1,TILE.SIDEWALK);
            }
        }
        for(let y=0; y<this.gridHeight; y++) for(let x=0; x<this.gridWidth; x++)
            if(this.getTile(x,y)===TILE.ROAD && (x+y)%4===0) this.setTile(x,y,TILE.ROAD_DASH);
    }
    generateBuildings() {
        const ms=3, mx=8;
        for(let y=0; y<this.gridHeight; y+=3) for(let x=0; x<this.gridWidth; x+=3) {
            if(this.getTile(x,y)!==TILE.GRASS) continue;
            if(Math.random()>0.3) continue;
            const w=rndInt(ms,mx), h=rndInt(ms,mx);
            let ok=true;
            for(let dy=0; dy<h; dy++) for(let dx=0; dx<w; dx++) {
                if(x+dx>=this.gridWidth||y+dy>=this.gridHeight||this.getTile(x+dx,y+dy)!==TILE.GRASS) ok=false;
            }
            if(ok) {
                for(let dy=0; dy<h; dy++) for(let dx=0; dx<w; dx++) this.setTile(x+dx,y+dy,TILE.BUILDING);
                this.buildings.push({x:x*this.tileSize,y:y*this.tileSize,width:w*this.tileSize,height:h*this.tileSize,
                    color:['#555','#666','#444','#777','#864','#688','#886','#468'][rndInt(0,7)]});
            }
        }
    }
    generateWater() {
        const areas=[{x:5,y:5,w:10,h:8},{x:30,y:15,w:12,h:6},{x:20,y:30,w:8,h:10}];
        for(const a of areas) for(let y=a.y; y<a.y+a.h; y++) for(let x=a.x; x<a.x+a.w; x++)
            if(x<this.gridWidth&&y<this.gridHeight&&this.getTile(x,y)===TILE.GRASS) this.setTile(x,y,TILE.WATER);
    }
    generateSpawnPoints() {
        for(let y=0; y<this.gridHeight; y++) for(let x=0; x<this.gridWidth; x++) {
            if((this.getTile(x,y)===TILE.ROAD||this.getTile(x,y)===TILE.ROAD_DASH)&&Math.random()>0.95)
                this.spawnPoints.push({x:x*this.tileSize+this.tileSize/2,y:y*this.tileSize+this.tileSize/2,type:'vehicle'});
            if(this.getTile(x,y)===TILE.SIDEWALK&&Math.random()>0.98)
                this.spawnPoints.push({x:x*this.tileSize+this.tileSize/2,y:y*this.tileSize+this.tileSize/2,type:'pedestrian'});
        }
        if(this.spawnPoints.length===0) this.spawnPoints.push({x:this.width/2,y:this.height/2,type:'vehicle'});
    }
    generateWaypoints() {
        for(let y=0; y<this.gridHeight; y++) for(let x=0; x<this.gridWidth; x++) {
            if((this.getTile(x,y)===TILE.ROAD||this.getTile(x,y)===TILE.ROAD_DASH)&&Math.random()>0.8)
                this.waypoints.push({x:x*this.tileSize+this.tileSize/2,y:y*this.tileSize+this.tileSize/2});
            if(this.getTile(x,y)===TILE.SIDEWALK&&Math.random()>0.9)
                this.waypoints.push({x:x*this.tileSize+this.tileSize/2,y:y*this.tileSize+this.tileSize/2});
        }
    }
    getTile(x,y) { if(x<0||x>=this.gridWidth||y<0||y>=this.gridHeight) return TILE.EMPTY; return this.grid[y][x]||TILE.EMPTY; }
    setTile(x,y,t) { if(x>=0&&x<this.gridWidth&&y>=0&&y<this.gridHeight) this.grid[y][x]=t; }
    getRandomSpawnPoint(type) {
        const pts=this.spawnPoints.filter(p=>p.type===type);
        return pts.length>0?pts[rndInt(0,pts.length-1)]:this.spawnPoints[rndInt(0,this.spawnPoints.length-1)];
    }
    getRandomWaypoint() { return this.waypoints.length>0?this.waypoints[rndInt(0,this.waypoints.length-1)]:{x:this.width/2,y:this.height/2}; }
    isRoad(x,y) { const tx=Math.floor(x/this.tileSize), ty=Math.floor(y/this.tileSize); return this.getTile(tx,ty)===TILE.ROAD||this.getTile(tx,ty)===TILE.ROAD_DASH; }
    isWalkable(x,y) { const tx=Math.floor(x/this.tileSize), ty=Math.floor(y/this.tileSize); const t=this.getTile(tx,ty); return t===TILE.ROAD||t===TILE.ROAD_DASH||t===TILE.SIDEWALK||t===TILE.GRASS; }
    isBuilding(x,y) { const tx=Math.floor(x/this.tileSize), ty=Math.floor(y/this.tileSize); return this.getTile(tx,ty)===TILE.BUILDING; }
    isWater(x,y) { const tx=Math.floor(x/this.tileSize), ty=Math.floor(y/this.tileSize); return this.getTile(tx,ty)===TILE.WATER; }
    draw(ctx, camera) {
        const sx=Math.max(0,Math.floor(camera.x/this.tileSize)), sy=Math.max(0,Math.floor(camera.y/this.tileSize));
        const ex=Math.min(this.gridWidth,Math.ceil((camera.x+ctx.canvas.width/camera.zoom)/this.tileSize));
        const ey=Math.min(this.gridHeight,Math.ceil((camera.y+ctx.canvas.height/camera.zoom)/this.tileSize));
        for(let y=sy; y<ey; y++) for(let x=sx; x<ex; x++) {
            const t=this.getTile(x,y); if(t===TILE.EMPTY) continue;
            const px=x*this.tileSize, py=y*this.tileSize;
            const sx2=(px-camera.x)*camera.zoom, sy2=(py-camera.y)*camera.zoom, ss=this.tileSize*camera.zoom;
            if(sx2+ss<0||sx2>ctx.canvas.width||sy2+ss<0||sy2>ctx.canvas.height) continue;
            ctx.fillStyle=TILE_COLORS[t]||'#444';
            ctx.fillRect(sx2,sy2,ss,ss);
            if(t===TILE.ROAD_DASH) {
                ctx.fillStyle='#aaa';
                ctx.fillRect(sx2+ss*0.2,sy2+ss*0.4,ss*0.6,ss*0.2);
            }
            if(t===TILE.BUILDING) {
                const b=this.buildings.find(b=>b.x===px&&b.y===py);
                if(b) {
                    ctx.fillStyle=b.color||'#444';
                    ctx.fillRect(sx2,sy2,ss,ss);
                    const ws=ss*0.2, ws2=ss*0.1;
                    for(let wy=sy2+ws2; wy<sy2+ss-ws2; wy+=ws+ws2) for(let wx=sx2+ws2; wx<sx2+ss-ws2; wx+=ws+ws2) {
                        ctx.fillStyle='#88cff';
                        ctx.fillRect(wx,wy,ws*0.8,ws*0.8);
                    }
                    ctx.fillStyle='rgba(0,0,0,0.2)';
                    ctx.fillRect(sx2+ss*0.8,sy2+ss*0.8,ss*0.2,ss*0.2);
                }
            }
            if(t===TILE.WATER) {
                ctx.fillStyle='rgba(20,80,150,0.3)';
                ctx.fillRect(sx2,sy2,ss,ss);
            }
        }
    }
    drawMinimap(ctx, player) {
        const scale=ctx.canvas.width/this.width;
        ctx.fillStyle='#111'; ctx.fillRect(0,0,ctx.canvas.width,ctx.canvas.height);
        for(let y=0; y<this.gridHeight; y++) for(let x=0; x<this.gridWidth; x++) {
            const t=this.getTile(x,y); if(t===TILE.EMPTY) continue;
            ctx.fillStyle=TILE_COLORS[t]||'#444';
            ctx.fillRect(x*this.tileSize*scale,y*this.tileSize*scale,this.tileSize*scale,this.tileSize*scale);
        }
        if(player) {
            ctx.fillStyle='#f00'; ctx.beginPath();
            ctx.arc(player.x*scale,player.y*scale,5,0,Math.PI*2); ctx.fill();
            ctx.strokeStyle='#fff'; ctx.lineWidth=2; ctx.beginPath();
            ctx.moveTo(player.x*scale,player.y*scale);
            ctx.lineTo((player.x+Math.cos(player.angle)*10)*scale,(player.y+Math.sin(player.angle)*10)*scale);
            ctx.stroke();
        }
        for(const v of state.vehicles) {
            ctx.fillStyle=v===state.player.vehicle?'#0f0':'#ff0';
            ctx.beginPath(); ctx.arc(v.x*scale,v.y*scale,3,0,Math.PI*2); ctx.fill();
        }
        for(const p of state.pedestrians) {
            ctx.fillStyle='#0ff'; ctx.beginPath(); ctx.arc(p.x*scale,p.y*scale,2,0,Math.PI*2); ctx.fill();
        }
    }
}

// ============================================
// ENTITY CLASSES
// ============================================
class Entity {
    constructor(x,y,w,h) {
        this.x=x; this.y=y; this.width=w; this.height=h;
        this.velocity={x:0,y:0}; this.speed=0; this.angle=0;
        this.health=100; this.maxHealth=100; this.alive=true; this.collidable=true;
    }
    update(dt) {
        this.x+=this.velocity.x*dt; this.y+=this.velocity.y*dt;
        this.velocity.x*=0.98; this.velocity.y*=0.98;
        if(Math.abs(this.velocity.x)<0.1) this.velocity.x=0;
        if(Math.abs(this.velocity.y)<0.1) this.velocity.y=0;
    }
    getBounds() { return {x:this.x-this.width/2,y:this.y-this.height/2,width:this.width,height:this.height}; }
    takeDamage(d) { this.health-=d; if(this.health<=0) { this.health=0; this.alive=false; } }
    isCollidingWith(e) { const b1=this.getBounds(), b2=e.getBounds(); return rectsOverlap(b1.x,b1.y,b1.width,b1.height,b2.x,b2.y,b2.width,b2.height); }
}

class Player extends Entity {
    constructor(x,y) {
        super(x,y,30,30); this.angle=0; this.rotationSpeed=CONFIG.playerRotationSpeed;
        this.speed=CONFIG.playerSpeed; this.acceleration=CONFIG.playerAcceleration;
        this.friction=CONFIG.playerFriction; this.vehicle=null; this.weapon=null;
        this.invincible=false; this.invincibleTimer=0;
    }
    update(dt, world) {
        if(!this.alive) return;
        if(this.invincible) { this.invincibleTimer-=dt; if(this.invincibleTimer<=0) this.invincible=false; }
        if(this.vehicle) { this.x=this.vehicle.x; this.y=this.vehicle.y; this.angle=this.vehicle.angle; }
        else {
            super.update(dt);
            this.x=clamp(this.x,this.width/2,world.width-this.width/2);
            this.y=clamp(this.y,this.height/2,world.height-this.height/2);
            for(const b of world.buildings) {
                const bounds=this.getBounds();
                if(rectsOverlap(bounds.x,bounds.y,bounds.width,bounds.height,b.x,b.y,b.width,b.height)) {
                    const n=getCollisionNormal(bounds,b); this.x+=n.x*2; this.y+=n.y*2; this.velocity.x=0; this.velocity.y=0;
                }
            }
        }
    }
    move(dx,dy,dt) {
        if(this.vehicle) { this.vehicle.move(dx,dy,dt); }
        else {
            const angle=Math.atan2(dy,dx); this.angle=angle;
            const accel=this.acceleration;
            this.velocity.x+=Math.cos(angle)*accel*dt*60; this.velocity.y+=Math.sin(angle)*accel*dt*60;
            const cs=Math.sqrt(this.velocity.x**2+this.velocity.y**2);
            if(cs>this.speed) { const r=this.speed/cs; this.velocity.x*=r; this.velocity.y*=r; }
        }
    }
    enterVehicle(v) {
        if(this.vehicle) return false;
        if(dist(this.x,this.y,v.x,v.y)>50) return false;
        this.vehicle=v; v.driver=this; return true;
    }
    exitVehicle() {
        if(!this.vehicle) return false;
        const eo=40; this.x=this.vehicle.x-Math.cos(this.vehicle.angle)*eo;
        this.y=this.vehicle.y-Math.sin(this.vehicle.angle)*eo; this.angle=this.vehicle.angle+Math.PI;
        this.vehicle.driver=null; this.vehicle=null; return true;
    }
    shoot() {
        if(!this.weapon) return null;
        const now=Date.now(); if(now-state.lastShotTime<CONFIG.weaponFireRate) return null;
        state.lastShotTime=now;
        const p=new Projectile(this.x+Math.cos(this.angle)*20,this.y+Math.sin(this.angle)*20,
            Math.cos(this.angle)*CONFIG.weaponRange*2,Math.sin(this.angle)*CONFIG.weaponRange*2,CONFIG.weaponDamage,this);
        state.projectiles.push(p); this.addMuzzleFlash(); return p;
    }
    addMuzzleFlash() {
        for(let i=0; i<3; i++) state.particles.push(new Particle(
            this.x+Math.cos(this.angle)*25,this.y+Math.sin(this.angle)*25,
            Math.cos(this.angle)*rnd(100,200),Math.sin(this.angle)*rnd(100,200),5,'#ff0',0.3));
    }
    draw(ctx, camera, dayTime) {
        if(!this.alive) return;
        const sx=(this.x-camera.x)*camera.zoom, sy=(this.y-camera.y)*camera.zoom, ss=this.width*camera.zoom;
        if(sx+ss<0||sx>ctx.canvas.width||sy+ss<0||sy>ctx.canvas.height) return;
        ctx.save(); ctx.translate(sx,sy); ctx.rotate(this.angle);
        ctx.fillStyle=this.invincible?'rgba(255,255,255,0.5)':'#0a0';
        ctx.beginPath(); ctx.moveTo(15,0); ctx.lineTo(-10,-10); ctx.lineTo(-5,0); ctx.lineTo(-10,10); ctx.closePath(); ctx.fill();
        ctx.fillStyle='#fc8'; ctx.beginPath(); ctx.arc(10,0,8,0,Math.PI*2); ctx.fill();
        ctx.fillStyle='#842'; ctx.beginPath(); ctx.arc(10,0,6,0,Math.PI*2); ctx.fill();
        ctx.fillStyle='#000'; ctx.beginPath(); ctx.arc(12,-2,2,0,Math.PI*2); ctx.arc(12,2,2,0,Math.PI*2); ctx.fill();
        ctx.restore();
        if(!this.vehicle&&this.weapon) {
            ctx.save(); ctx.translate(sx,sy); ctx.rotate(this.angle);
            ctx.fillStyle='#555'; ctx.fillRect(15,-3,20,6);
            ctx.fillStyle='#333'; ctx.fillRect(20,-4,10,8); ctx.restore();
        }
    }
}

class Vehicle extends Entity {
    constructor(x,y,type='car') {
        const w=type==='truck'?60:40, h=type==='truck'?80:50;
        super(x,y,w,h); this.type=type; this.angle=0; this.speed=0;
        this.maxSpeed=type==='truck'?300:400; this.acceleration=type==='truck'?200:300;
        this.turnRate=type==='truck'?1.5:2.5; this.friction=0.95; this.driver=null;
        this.color=['#f00','#0f0','#00f','#ff0','#f0f','#0ff','#f80','#80f','#f44','#4f4'][rndInt(0,9)];
        this.headlightOn=false; this.brakeLightOn=false; this.drifting=false; this.lateralVelocity=0;
    }
    update(dt, world) {
        if(!this.alive) return;
        if(!this.driver) {
            this.speed*=this.friction; this.lateralVelocity*=this.friction;
            if(Math.abs(this.speed)<1) this.speed=0; if(Math.abs(this.lateralVelocity)<1) this.lateralVelocity=0;
            this.x+=Math.cos(this.angle)*this.speed*dt; this.y+=Math.sin(this.angle)*this.speed*dt;
            this.x+=Math.cos(this.angle+Math.PI/2)*this.lateralVelocity*dt; this.y+=Math.sin(this.angle+Math.PI/2)*this.lateralVelocity*dt;
            return;
        }
        this.speed*=this.friction; this.lateralVelocity*=this.friction;
        if(Math.abs(this.speed)<1) this.speed=0; if(Math.abs(this.lateralVelocity)<1) this.lateralVelocity=0;
        this.x+=Math.cos(this.angle)*this.speed*dt; this.y+=Math.sin(this.angle)*this.speed*dt;
        this.x+=Math.cos(this.angle+Math.PI/2)*this.lateralVelocity*dt; this.y+=Math.sin(this.angle+Math.PI/2)*this.lateralVelocity*dt;
        this.x=clamp(this.x,this.width/2,world.width-this.width/2);
        this.y=clamp(this.y,this.height/2,world.height-this.height/2);
        for(const b of world.buildings) {
            const bounds=this.getBounds();
            if(rectsOverlap(bounds.x,bounds.y,bounds.width,bounds.height,b.x,b.y,b.width,b.height)) {
                const n=getCollisionNormal(bounds,b); this.x+=n.x*5; this.y+=n.y*5;
                this.speed*=0.5; this.lateralVelocity+=n.x*this.speed*0.5; this.addCollisionParticles();
            }
        }
        for(const o of state.vehicles) {
            if(o===this) continue; const bounds=this.getBounds(), ob=o.getBounds();
            if(rectsOverlap(bounds.x,bounds.y,bounds.width,bounds.height,ob.x,ob.y,ob.width,ob.height)) {
                const n=getCollisionNormal(bounds,ob); this.x+=n.x*3; this.y+=n.y*3; o.x-=n.x*3; o.y-=n.y*3;
                const ts=this.speed, tl=this.lateralVelocity; this.speed=o.speed*0.8; this.lateralVelocity=o.lateralVelocity*0.8;
                o.speed=ts*0.8; o.lateralVelocity=tl*0.8; this.addCollisionParticles();
            }
        }
        if(this.drifting&&Math.random()>0.3) this.addTireSmoke();
    }
    move(dx,dy,dt) {
        if(dy<-0.5) { this.speed+=this.acceleration*dt*60; this.brakeLightOn=false; }
        else if(dy>0.5) { this.speed-=this.acceleration*dt*60; this.brakeLightOn=true; }
        else { this.brakeLightOn=Math.abs(dx)>0.5; }
        if(Math.abs(dx)>0.5) {
            const td=dx>0?1:-1; const etr=this.turnRate*(1-Math.abs(this.speed)/this.maxSpeed);
            this.angle+=td*etr*dt*60;
            if(Math.abs(this.speed)>this.maxSpeed*CONFIG.vehicleDriftThreshold) {
                this.lateralVelocity+=td*Math.abs(this.speed)*0.1*dt*60; this.drifting=true;
            } else this.drifting=false;
        } else this.drifting=false;
        this.speed=clamp(this.speed,-this.maxSpeed*0.5,this.maxSpeed);
        this.lateralVelocity=clamp(this.lateralVelocity,-this.maxSpeed*0.5,this.maxSpeed*0.5);
        this.headlightOn=this.speed>0;
    }
    addTireSmoke() {
        const ox=Math.cos(this.angle+Math.PI/2)*(this.width/2-5), oy=Math.sin(this.angle+Math.PI/2)*(this.width/2-5);
        state.particles.push(new Particle(this.x+ox-Math.cos(this.angle)*10,this.y+oy-Math.sin(this.angle)*10,
            -Math.cos(this.angle)*rnd(50,100),-Math.sin(this.angle)*rnd(50,100),rnd(5,10),'rgba(100,100,100,0.6)',1.5));
    }
    addCollisionParticles() {
        for(let i=0; i<5; i++) state.particles.push(new Particle(this.x+rnd(-10,10),this.y+rnd(-10,10),
            rnd(-50,50),rnd(-50,50),rnd(2,5),'#fa0',0.8));
    }
    draw(ctx, camera, dayTime) {
        if(!this.alive) return;
        const sx=(this.x-camera.x)*camera.zoom, sy=(this.y-camera.y)*camera.zoom;
        const sw=this.width*camera.zoom, sh=this.height*camera.zoom;
        if(sx+sw<0||sx>ctx.canvas.width||sy+sh<0||sy>ctx.canvas.height) return;
        ctx.save(); ctx.translate(sx,sy); ctx.rotate(this.angle);
        ctx.fillStyle=this.color; ctx.fillRect(-sw/2,-sh/4,sw,sh/2);
        ctx.fillRect(-sw/2,-sh/4,sw/3,sh/4); ctx.fillRect(sw/6,-sh/4,sw/3,sh/4);
        ctx.fillStyle='#8cf'; ctx.fillRect(-sw/4,-sh/8,sw/4,sh/8); ctx.fillRect(-sw/3,-sh/4,sw/6,sh/8);
        const ws=sh/4; ctx.fillStyle='#333';
        ctx.beginPath(); ctx.arc(-sw/3,sh/4,ws,0,Math.PI*2); ctx.fill();
        ctx.beginPath(); ctx.arc(-sw/3,-sh/4,ws,0,Math.PI*2); ctx.fill();
        ctx.beginPath(); ctx.arc(sw/3,sh/4,ws,0,Math.PI*2); ctx.fill();
        ctx.beginPath(); ctx.arc(sw/3,-sh/4,ws,0,Math.PI*2); ctx.fill();
        if(this.headlightOn&&dayTime<0.3) {
            ctx.fillStyle='#ff0'; ctx.beginPath(); ctx.arc(sw/2+5,-sh/8,5,0,Math.PI*2); ctx.fill();
            ctx.beginPath(); ctx.arc(sw/2+5,sh/8,5,0,Math.PI*2); ctx.fill();
            const g=ctx.createRadialGradient(sw/2+5,0,5,sw/2+5,0,30);
            g.addColorStop(0,'rgba(255,255,200,0.3)'); g.addColorStop(1,'rgba(255,255,200,0)');
            ctx.fillStyle=g; ctx.beginPath(); ctx.arc(sw/2+5,0,30,0,Math.PI*2); ctx.fill();
        }
        if(this.brakeLightOn) {
            ctx.fillStyle='#f00'; ctx.beginPath(); ctx.arc(-sw/2-5,-sh/8,4,0,Math.PI*2); ctx.fill();
            ctx.beginPath(); ctx.arc(-sw/2-5,sh/8,4,0,Math.PI*2); ctx.fill();
        }
        ctx.fillStyle='rgba(0,0,0,0.2)'; ctx.beginPath();
        ctx.ellipse(0,sh/4,sw/2,sh/8,0,0,Math.PI*2); ctx.fill(); ctx.restore();
    }
}

class Pedestrian extends Entity {
    constructor(x,y) {
        super(x,y,20,40); this.angle=0; this.speed=rnd(50,100); this.target=null;
        this.state='idle'; this.color=['#f00','#0f0','#00f','#ff0','#f0f','#0ff','#f80','#80f'][rndInt(0,7)];
        this.waypoints=[]; this.currentWaypointIndex=0; this.fleeTimer=0;
        this.ragdoll=false; this.ragdollRotation=0; this.ragdollVelocity={x:0,y:0};
    }
    update(dt, world, player) {
        if(!this.alive) return;
        if(this.ragdoll) {
            this.x+=this.ragdollVelocity.x*dt; this.y+=this.ragdollVelocity.y*dt;
            this.ragdollVelocity.x*=0.95; this.ragdollVelocity.y*=0.95; this.ragdollRotation+=dt*2;
            if(Math.abs(this.ragdollVelocity.x)<1&&Math.abs(this.ragdollVelocity.y)<1) { this.ragdoll=false; this.state='dead'; }
            return;
        }
        const pd=dist(this.x,this.y,player.x,player.y);
        if(pd<200&&state.wantedLevel>0) { this.state='flee'; this.fleeTimer=5; }
        else if(this.fleeTimer>0) { this.fleeTimer-=dt; if(this.fleeTimer<=0) this.state='walk'; }
        switch(this.state) {
            case 'idle': this.idle(dt,world); break;
            case 'walk': this.walk(dt,world); break;
            case 'flee': this.flee(dt,world,player); break;
        }
        this.x=clamp(this.x,this.width/2,world.width-this.width/2);
        this.y=clamp(this.y,this.height/2,world.height-this.height/2);
        for(const b of world.buildings) {
            const bounds=this.getBounds();
            if(rectsOverlap(bounds.x,bounds.y,bounds.width,bounds.height,b.x,b.y,b.width,b.height)) {
                const n=getCollisionNormal(bounds,b); this.x+=n.x*2; this.y+=n.y*2; this.angle=normAngle(this.angle+Math.PI);
            }
        }
        if(this.velocity.x!==0||this.velocity.y!==0) this.angle=Math.atan2(this.velocity.y,this.velocity.x);
    }
    idle(dt,world) { if(Math.random()>0.99) { this.state='walk'; this.findNewPath(world); }
        this.velocity.x=rnd(-10,10); this.velocity.y=rnd(-10,10); }
    walk(dt,world) {
        if(!this.target) this.findNewPath(world);
        if(this.target) {
            const dx=this.target.x-this.x, dy=this.target.y-this.y, d=Math.sqrt(dx*dx+dy*dy);
            if(d<20) { this.currentWaypointIndex++; if(this.currentWaypointIndex>=this.waypoints.length) { this.state='idle'; this.target=null; }
                else this.target=this.waypoints[this.currentWaypointIndex]; }
            else { this.velocity.x=(dx/d)*this.speed; this.velocity.y=(dy/d)*this.speed; }
        }
    }
    flee(dt,world,player) {
        const dx=this.x-player.x, dy=this.y-player.y, d=Math.sqrt(dx*dx+dy*dy);
        if(d>0) { this.velocity.x=(dx/d)*this.speed*1.5; this.velocity.y=(dy/d)*this.speed*1.5; }
        if(Math.random()>0.95) { this.velocity.x+=rnd(-20,20); this.velocity.y+=rnd(-20,20); }
    }
    findNewPath(world) { const wp=world.getRandomWaypoint(); this.target=wp; this.waypoints=[wp]; this.currentWaypointIndex=0; }
    takeDamage(d) {
        super.takeDamage(d);
        if(!this.alive&&!this.ragdoll) {
            this.ragdoll=true; this.ragdollRotation=0;
            this.ragdollVelocity={x:-Math.cos(this.angle)*50,y:-Math.sin(this.angle)*50};
            for(let i=0; i<5; i++) state.particles.push(new Particle(
                this.x+rnd(-10,10),this.y+rnd(-10,10),rnd(-50,50),rnd(-50,50),rnd(3,6),'#f00',1.5));
        }
    }
    draw(ctx, camera, dayTime) {
        if(!this.alive&&!this.ragdoll) return;
        const sx=(this.x-camera.x)*camera.zoom, sy=(this.y-camera.y)*camera.zoom;
        const sw=this.width*camera.zoom, sh=this.height*camera.zoom;
        if(sx+sw<0||sx>ctx.canvas.width||sy+sh<0||sy>ctx.canvas.height) return;
        ctx.save(); ctx.translate(sx,sy);
        if(this.ragdoll) { ctx.rotate(this.ragdollRotation); ctx.fillStyle=this.color;
            ctx.beginPath(); ctx.ellipse(0,0,sw/2,sh/2,0,0,Math.PI*2); ctx.fill();
            ctx.fillStyle='#fc8'; ctx.beginPath(); ctx.arc(sw/4,-sh/4,sw/4,0,Math.PI*2); ctx.fill(); }
        else { ctx.rotate(this.angle); ctx.fillStyle=this.color;
            ctx.beginPath(); ctx.ellipse(0,0,sw/2,sh/2,0,0,Math.PI*2); ctx.fill();
            ctx.fillStyle='#fc8'; ctx.beginPath(); ctx.arc(0,-sh/3,sw/3,0,Math.PI*2); ctx.fill();
            ctx.fillStyle='#842'; ctx.beginPath(); ctx.arc(0,-sh/3,sw/4,0,Math.PI*2); ctx.fill();
            ctx.fillStyle='#000'; ctx.beginPath(); ctx.arc(sw/6,-sh/3-2,2,0,Math.PI*2); ctx.arc(-sw/6,-sh/3-2,2,0,Math.PI*2); ctx.fill();
        }
        ctx.restore();
    }
}

class Projectile extends Entity {
    constructor(x,y,vx,vy,dmg,owner) {
        super(x,y,5,5); this.velocity.x=vx; this.velocity.y=vy; this.damage=dmg; this.owner=owner;
        this.lifetime=1; this.age=0; this.color='#ff0';
    }
    update(dt, world) {
        super.update(dt); this.age+=dt;
        if(this.age>=this.lifetime) { this.alive=false; return; }
        for(const e of [...state.pedestrians,...state.vehicles]) {
            if(e===this.owner||!e.alive) continue;
            if(this.isCollidingWith(e)) {
                e.takeDamage(this.damage); this.alive=false;
                for(let i=0; i<5; i++) state.particles.push(new Particle(
                    this.x+rnd(-5,5),this.y+rnd(-5,5),rnd(-50,50),rnd(-50,50),rnd(2,4),'#f00',0.5));
                if(e instanceof Pedestrian&&this.owner===state.player) state.wantedLevel=Math.min(state.wantedLevel+1,CONFIG.maxWantedLevel);
                return;
            }
        }
        for(const b of world.buildings) {
            const bounds=this.getBounds();
            if(rectsOverlap(bounds.x,bounds.y,bounds.width,bounds.height,b.x,b.y,b.width,b.height)) {
                this.alive=false;
                for(let i=0; i<3; i++) state.particles.push(new Particle(
                    this.x+rnd(-5,5),this.y+rnd(-5,5),rnd(-50,50),rnd(-50,50),rnd(2,4),'#fa0',0.5));
                return;
            }
        }
    }
    draw(ctx, camera) {
        if(!this.alive) return;
        const sx=(this.x-camera.x)*camera.zoom, sy=(this.y-camera.y)*camera.zoom, ss=this.width*camera.zoom;
        if(sx+ss<0||sx>ctx.canvas.width||sy+ss<0||sy>ctx.canvas.height) return;
        ctx.fillStyle=this.color; ctx.beginPath(); ctx.arc(sx,sy,ss/2,0,Math.PI*2); ctx.fill();
        ctx.strokeStyle=this.color; ctx.lineWidth=2; ctx.beginPath();
        ctx.moveTo(sx,sy); ctx.lineTo(sx-this.velocity.x*0.1*camera.zoom,sy-this.velocity.y*0.1*camera.zoom); ctx.stroke();
    }
}

class Particle {
    constructor(x,y,vx,vy,size,color,lifetime) {
        this.x=x; this.y=y; this.velocity={x:vx,y:vy}; this.size=size; this.color=color;
        this.lifetime=lifetime; this.age=0; this.alive=true; this.gravity=0; this.friction=0.98;
    }
    update(dt) {
        this.x+=this.velocity.x*dt; this.y+=this.velocity.y*dt;
        this.velocity.x*=this.friction; this.velocity.y*=this.friction; this.velocity.y+=this.gravity*dt;
        this.age+=dt; if(this.age>=this.lifetime) this.alive=false;
    }
    draw(ctx, camera) {
        if(!this.alive) return;
        const sx=(this.x-camera.x)*camera.zoom, sy=(this.y-camera.y)*camera.zoom, ss=this.size*camera.zoom;
        if(sx+ss<0||sx>ctx.canvas.width||sy+ss<0||sy>ctx.canvas.height) return;
        const alpha=1-(this.age/this.lifetime);
        ctx.fillStyle=this.color.replace('rgb','rgba').replace(')',`,`+alpha+')');
        ctx.beginPath(); ctx.arc(sx,sy,ss/2,0,Math.PI*2); ctx.fill();
    }
}

// ============================================
// WEAPON SYSTEM
// ============================================
class Weapon {
    constructor(name,dmg,fireRate,range,ammo,icon) {
        this.name=name; this.damage=dmg; this.fireRate=fireRate; this.range=range;
        this.maxAmmo=ammo; this.currentAmmo=ammo; this.icon=icon;
        this.reloading=false; this.reloadTime=2; this.reloadTimer=0;
    }
    shoot() { if(this.currentAmmo<=0) return false; this.currentAmmo--; return true; }
    reload() { if(this.reloading||this.currentAmmo===this.maxAmmo) return false; this.reloading=true; this.reloadTimer=this.reloadTime; return true; }
    update(dt) { if(this.reloading) { this.reloadTimer-=dt; if(this.reloadTimer<=0) { this.reloading=false; this.currentAmmo=this.maxAmmo; } } }
}

// ============================================
// INPUT HANDLING
// ============================================
function initInput() {
    document.addEventListener('keydown',e=>{
        state.keys[e.code]=true;
        switch(e.code) {
            case 'KeyH': state.showHelp=!state.showHelp; document.getElementById('controls-help').classList.toggle('show',state.showHelp); break;
            case 'KeyR': if(state.player.weapon) state.player.weapon.reload(); break;
            case 'Digit1': case 'Digit2': case 'Digit3': case 'Digit4':
                const idx=parseInt(e.code.replace('Digit',''))-1;
                if(idx>=0&&idx<state.weapons.length) { state.currentWeapon=idx; state.player.weapon=state.weapons[idx]; updateWeaponHUD(); }
                break;
            case 'Space':
                if(state.player.vehicle) state.player.exitVehicle();
                else {
                    let nv=null, nd=Infinity;
                    for(const v of state.vehicles) {
                        if(v.driver) continue;
                        const d=dist(state.player.x,state.player.y,v.x,v.y);
                        if(d<nd&&d<50) { nd=d; nv=v; }
                    }
                    if(nv) state.player.enterVehicle(nv);
                }
                break;
        }
    });
    document.addEventListener('keyup',e=>{ state.keys[e.code]=false; });
    state.canvas.addEventListener('mousemove',e=>{
        const rect=state.canvas.getBoundingClientRect();
        state.mouse.x=e.clientX-rect.left; state.mouse.y=e.clientY-rect.top;
    });
    state.canvas.addEventListener('mousedown',e=>{ if(e.button===0) state.mouse.down=true; });
    state.canvas.addEventListener('mouseup',e=>{ if(e.button===0) state.mouse.down=false; });
    state.canvas.addEventListener('contextmenu',e=>e.preventDefault());
}

function getInputDirection() {
    let dx=0, dy=0;
    if(state.keys['KeyW']||state.keys['ArrowUp']) dy-=1;
    if(state.keys['KeyS']||state.keys['ArrowDown']) dy+=1;
    if(state.keys['KeyA']||state.keys['ArrowLeft']) dx-=1;
    if(state.keys['KeyD']||state.keys['ArrowRight']) dx+=1;
    const l=Math.sqrt(dx*dx+dy*dy); if(l>0) { dx/=l; dy/=l; }
    return {dx,dy};
}

// ============================================
// GAME SYSTEMS
// ============================================
function updateCamera(dt) {
    const target=state.player.vehicle||state.player;
    state.camera.x+=(target.x-state.camera.x-state.canvas.width/2/state.camera.zoom)*CONFIG.cameraLerpFactor;
    state.camera.y+=(target.y-state.camera.y-state.canvas.height/2/state.camera.zoom)*CONFIG.cameraLerpFactor;
    state.camera.x=clamp(state.camera.x,0,state.world.width-state.canvas.width/state.camera.zoom);
    state.camera.y=clamp(state.camera.y,0,state.world.height-state.canvas.height/state.camera.zoom);
}

function updateDayNightCycle(dt) {
    state.dayTime+=dt/CONFIG.dayLength; if(state.dayTime>=1) state.dayTime=0;
    const h=Math.floor(state.dayTime*24), m=Math.floor((state.dayTime*24-h)*60);
    const ampm=h>=12?'PM':'AM', dh=h%12||12, dm=m.toString().padStart(2,'0');
    document.getElementById('time-display').textContent=`${dh}:${dm} ${ampm}`;
}

function getDayNightColor() {
    if(state.dayTime>=0.25&&state.dayTime<=0.75) {
        const t=(state.dayTime-0.25)/0.5, r=Math.floor(135+t*120), g=Math.floor(206+t*49), b=Math.floor(235+t*20);
        return `rgba(${r},${g},${b},0)`;
    } else {
        const t=state.dayTime<0.25?state.dayTime/0.25:(state.dayTime-0.75)/0.25;
        const alpha=0.4*(1-Math.abs(0.5-t)*2); return `rgba(10,10,40,${alpha})`;
    }
}

function updateUI() {
    const hp=(state.health/100)*100; document.getElementById('health-text').textContent=Math.round(hp);
    document.getElementById('health-fill').style.width=`${hp}%`;
    const ap=(state.armor/100)*100; document.getElementById('armor-text').textContent=Math.round(ap);
    document.getElementById('armor-fill').style.width=`${ap}%`;
    document.getElementById('money-text').textContent=state.money;
    const ws=document.getElementById('wanted-stars'); ws.innerHTML='';
    for(let i=0; i<state.wantedLevel; i++) { const s=document.createElement('span'); s.className='star'; s.textContent='★'; ws.appendChild(s); }
}

function updateWeaponHUD() {
    if(!state.player.weapon) return;
    document.getElementById('weapon-icon').textContent=state.player.weapon.icon;
    const ac=document.getElementById('ammo-count');
    ac.textContent=state.player.weapon.maxAmmo===Infinity?'∞':`${state.player.weapon.currentAmmo}/${state.player.weapon.maxAmmo}`;
}

function spawnPedestrian() {
    const sp=state.world.getRandomSpawnPoint('pedestrian'); if(!sp) return;
    state.pedestrians.push(new Pedestrian(sp.x,sp.y));
}

function spawnVehicle() {
    const sp=state.world.getRandomSpawnPoint('vehicle'); if(!sp) return;
    const type=['car','truck'][rndInt(0,1)];
    state.vehicles.push(new Vehicle(sp.x,sp.y,type));
}

function spawnPoliceCar() {
    const sp=state.world.getRandomSpawnPoint('vehicle'); if(!sp) return;
    const v=new Vehicle(sp.x,sp.y,'car'); v.color='#00f'; v.type='police';
    state.vehicles.push(v);
}

function resolveCollisions() {
    for(let i=0; i<state.vehicles.length; i++) for(let j=i+1; j<state.vehicles.length; j++) {
        const v1=state.vehicles[i], v2=state.vehicles[j];
        const b1=v1.getBounds(), b2=v2.getBounds();
        if(rectsOverlap(b1.x,b1.y,b1.width,b1.height,b2.x,b2.y,b2.width,b2.height)) {
            const n=getCollisionNormal(b1,b2); v1.x+=n.x*2; v1.y+=n.y*2; v2.x-=n.x*2; v2.y-=n.y*2;
            const ts=v1.speed, tl=v1.lateralVelocity; v1.speed=v2.speed*0.8; v1.lateralVelocity=v2.lateralVelocity*0.8;
            v2.speed=ts*0.8; v2.lateralVelocity=tl*0.8;
        }
    }
    for(const v of state.vehicles) for(const p of state.pedestrians) {
        if(!p.alive) continue; const b1=v.getBounds(), b2=p.getBounds();
        if(rectsOverlap(b1.x,b1.y,b1.width,b1.height,b2.x,b2.y,b2.width,b2.height)) {
            p.takeDamage(50); const n=getCollisionNormal(b2,b1);
            p.x+=n.x*10; p.y+=n.y*10; p.velocity.x+=n.x*50; p.velocity.y+=n.y*50;
            if(v.driver===state.player) state.wantedLevel=Math.min(state.wantedLevel+1,CONFIG.maxWantedLevel);
            v.speed*=0.8;
        }
    }
    if(!state.player.vehicle) for(const p of state.pedestrians) {
        if(!p.alive) continue; const b1=state.player.getBounds(), b2=p.getBounds();
        if(rectsOverlap(b1.x,b1.y,b1.width,b1.height,b2.x,b2.y,b2.width,b2.height)) {
            const n=getCollisionNormal(b1,b2); state.player.x+=n.x*2; state.player.y+=n.y*2;
            p.x-=n.x*2; p.y-=n.y*2;
        }
    }
}

function cleanup() {
    state.vehicles=state.vehicles.filter(v=>v.alive);
    state.pedestrians=state.pedestrians.filter(p=>p.alive);
    state.projectiles=state.projectiles.filter(p=>p.alive);
    state.particles=state.particles.filter(p=>p.alive);
}

function render() {
    const ctx=state.ctx, camera=state.camera;
    ctx.fillStyle='#222'; ctx.fillRect(0,0,ctx.canvas.width,ctx.canvas.height);
    state.world.draw(ctx,camera);
    for(const v of state.vehicles) v.draw(ctx,camera,state.dayTime);
    for(const p of state.pedestrians) p.draw(ctx,camera,state.dayTime);
    for(const p of state.projectiles) p.draw(ctx,camera);
    for(const p of state.particles) p.draw(ctx,camera);
    state.player.draw(ctx,camera,state.dayTime);
    ctx.fillStyle=getDayNightColor(); ctx.fillRect(0,0,ctx.canvas.width,ctx.canvas.height);
    if(state.minimapCtx) { state.minimapCtx.clearRect(0,0,state.minimapCanvas.width,state.minimapCanvas.height);
        state.world.drawMinimap(state.minimapCtx,state.player); }
}

function gameLoop(timestamp) {
    if(!state.isRunning) return;
    state.deltaTime=Math.min((timestamp-state.lastTime)/1000,0.1); state.lastTime=timestamp;
    updateDayNightCycle(state.deltaTime); updateCamera(state.deltaTime);
    state.npcSpawnTimer+=state.deltaTime;
    if(state.npcSpawnTimer>=CONFIG.npcSpawnRate&&state.pedestrians.length<CONFIG.maxNPCs) {
        state.npcSpawnTimer=0; spawnPedestrian();
    }
    if(state.wantedLevel>=CONFIG.policeSpawnThreshold&&Math.random()>0.95) spawnPoliceCar();
    if(state.vehicles.length<CONFIG.maxNPCs/2&&Math.random()>0.99) spawnVehicle();
    const input=getInputDirection(); state.player.move(input.dx,input.dy,state.deltaTime);
    if(state.mouse.down&&state.player.weapon) state.player.shoot();
    for(const v of state.vehicles) v.update(state.deltaTime,state.world);
    for(const p of state.pedestrians) p.update(state.deltaTime,state.world,state.player);
    for(const p of state.projectiles) p.update(state.deltaTime,state.world);
    for(const p of state.particles) p.update(state.deltaTime);
    if(state.player.weapon) state.player.weapon.update(state.deltaTime);
    resolveCollisions(); cleanup(); render(); updateUI();
    requestAnimationFrame(gameLoop);
}

// ============================================
// INITIALIZATION
// ============================================
function init() {
    state.canvas=document.getElementById('game-canvas'); state.ctx=state.canvas.getContext('2d');
    state.minimapCanvas=document.getElementById('minimap-canvas'); state.minimapCtx=state.minimapCanvas.getContext('2d');
    state.canvas.width=CONFIG.canvasWidth; state.canvas.height=CONFIG.canvasHeight;
    state.minimapCanvas.width=200; state.minimapCanvas.height=200;
    state.world=new World(CONFIG.worldWidth,CONFIG.worldHeight,CONFIG.tileSize);
    const sp=state.world.getRandomSpawnPoint('vehicle')||state.world.getRandomSpawnPoint('pedestrian')||{x:CONFIG.worldWidth/2,y:CONFIG.worldHeight/2};
    state.player=new Player(sp.x,sp.y); state.camera={x:0,y:0,zoom:1};
    state.weapons=[new Weapon('Pistol',25,200,500,Infinity,'🔫'),new Weapon('SMG',15,100,300,30,'🔫🔫'),
        new Weapon('Shotgun',50,800,200,8,'💥'),new Weapon('Sniper',100,2000,1000,5,'🎯')];
    state.currentWeapon=0; state.player.weapon=state.weapons[0];
    state.health=100; state.armor=100; state.money=0; state.wantedLevel=0;
    state.time=0; state.dayTime=0.5; state.lastTime=performance.now(); state.isRunning=true;
    initInput(); updateWeaponHUD();
    for(let i=0; i<5; i++) spawnPedestrian();
    for(let i=0; i<3; i++) spawnVehicle();
    document.getElementById('loading').style.display='none';
    requestAnimationFrame(gameLoop);
}

if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',init);
else init();
