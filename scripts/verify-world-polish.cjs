// A temporary Vite process and a real WebGL browser; no game server or persistence.
const {spawn,execFileSync}=require('node:child_process');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require(process.argv[2]||'playwright');
const mode=process.argv[3]||'after';
const root=path.resolve(__dirname,'..');
const out=path.join(root,'artifacts/world-polish',mode);
fs.mkdirSync(out,{recursive:true});
const config=path.join(root,'artifacts/world-polish/vite-review.mjs');
const overridden=['Renderer.ts','textures.ts','Environment.ts','MapDressing.ts','materialAtlas.ts'];
const source={};
if(mode==='before')for(const file of overridden)source[path.join(root,'client/src/render',file).replaceAll('\\','/')]=execFileSync('git',['show','HEAD:client/src/render/'+file],{cwd:root,encoding:'utf8'});
fs.writeFileSync(config,`export default {root:${JSON.stringify(path.join(root,'client'))},server:{host:'127.0.0.1',port:5186,strictPort:true},plugins:[{name:'review-baseline',enforce:'pre',load(id){return ${JSON.stringify(source)}[id.split('?')[0]];}}]};`);
const server=spawn(process.execPath,[path.join(root,'node_modules/vite/bin/vite.js'),'--config',config],{cwd:root,stdio:['ignore','pipe','pipe'],windowsHide:true});
let serverLog='';server.stdout.on('data',c=>serverLog+=c);server.stderr.on('data',c=>serverLog+=c);
let browser;
(async()=>{
  for(let i=0;i<100;i++){try{if((await fetch('http://127.0.0.1:5186/material-preview.html')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));if(i===99)throw new Error(serverLog);}
  browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
  const page=await browser.newPage({viewport:{width:1440,height:960}});
  const errors=[],failed=[],warnings=[],scenes=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{const url=m.location().url;if(m.type()==='error'){if(url.endsWith('/favicon.ico')||url.includes('fonts.google'))warnings.push({url,message:m.text()});else errors.push({url,message:m.text()});}else if(m.type()==='warning'&&/atlas|shader|WebGL/i.test(m.text()))errors.push({url,message:m.text()});});page.on('requestfailed',r=>{if(!r.url().includes('fonts.google'))failed.push(r.url())});
  await page.goto('http://127.0.0.1:5186/material-preview.html',{waitUntil:'networkidle',timeout:60000});
  await page.waitForSelector('body[data-ready=true]',{timeout:120000});
  const locations=await page.locator('#controls button').allTextContents();
  for(const location of locations.filter(name=>name!=='Probar muerte y respawn'&&name!=='Ver bestiario')){
    await page.getByRole('button',{name:location,exact:true}).click();
    const frame=Number(await page.locator('body').getAttribute('data-frames'));
    await page.waitForFunction(f=>Number(document.body.dataset.frames)>f+8,frame,{timeout:60000});
    await page.locator('nav').evaluate(el=>el.style.visibility='hidden');
    await page.screenshot({path:path.join(out,location.toLowerCase()+'.png')});
    const scene={location,...await page.evaluate(()=>window.materialReview())};
    scenes.push(scene);
    if(!scene.groundHit?.every(Number.isFinite))errors.push('No valid ground click in '+location);
    if(mode==='after'&&!['Pueblo','Personajes','Héroes'].includes(location)&&scene.groundIsGrass)errors.push('Meadow backdrop leaked into '+location);
    await page.locator('nav').evaluate(el=>el.style.visibility='visible');
    console.log(mode+': '+location);
  }
  // Current playable modular heroes, same camera framing as the game preview.
  await page.goto('http://127.0.0.1:5186/hero-redesign-preview.html',{waitUntil:'networkidle',timeout:60000});
  await page.getByLabel('Comparar con actual').uncheck();
  await page.getByRole('button',{name:'Cuerpo',exact:true}).click().catch(()=>{});
  await page.screenshot({path:path.join(out,'hero.png')});
  fs.writeFileSync(path.join(out,'report.json'),JSON.stringify({errors,failed,warnings,scenes,mode},null,2));
  console.log(JSON.stringify({errors,failed,warnings,scenes,mode}));
  if(errors.length||failed.length)process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{await browser?.close();server.kill();});
