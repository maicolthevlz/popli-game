const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const str=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
function lum(hex){const v=hex.replace('#','').match(/../g).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return .2126*v[0]+.7152*v[1]+.0722*v[2];}
function ratio(a,b){const [x,y]=[lum(a),lum(b)].sort((a,b)=>b-a);return (x+.05)/(y+.05);}
test('static accessibility audit: key text/controls have names, unique IDs, and palette contrast targets',()=>{
 const html=str('index.html'),css=str('style.css'),ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]);assert.equal(ids.length,new Set(ids).size);
 for(const id of ['cv','btnPause','pMode','materialStage','onboard'])assert.match(html,new RegExp('id="'+id+'"[^>]*aria-label='));
 for(const key of ['colorblind','flashes','motion','musicVolume','volume'])assert.match(html,new RegExp('data-k="'+key+'"'));
 for(const [a,b] of [['#f4f2ff','#090a14'],['#a7afce','#141827'],['#101c1c','#b6ffda'],['#ffd29b','#111527'],['#e6ecff','#111527'],['#c7cfed','#151a2d']]){
   const r=ratio(a,b);console.log('palette contrast',a,b,r.toFixed(2));assert.ok(r>=4.5);
 }
 assert.match(css,/:focus-visible/);assert.match(css,/prefers-reduced-motion/);
});
