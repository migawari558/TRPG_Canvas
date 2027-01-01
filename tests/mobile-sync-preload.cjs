// In-process document provider for exercising the actual Android UI path.
const doc={id:'sync-document',version:1,title:'同期元',markdown:'# 導入\n\n元の本文',updatedAt:new Date().toISOString(),flow:{nodes:[],edges:[]},futureField:{kept:true},library:{items:[{id:'a',kind:'npc',title:'灯台守',body:'',tags:[]}],relations:{positions:{a:{x:1,y:2}},links:[]}}};
window.androidBridge={};
window.mockProvider={doc,hash:'initial',writes:0,reads:0,offline:false};
window.Capacitor={PluginHeaders:[{name:'ScenarioFiles',methods:['setSystemBars','open','readFile','write'].map(name=>({name,rtype:'promise'}))}],nativePromise:async(_plugin,method,options)=>{
 const remote=window.mockProvider;
 if(method==='setSystemBars')return {};
 if(remote.offline)throw new Error('offline');
 if(method==='readFile'){remote.reads++;if(remote.delay)await new Promise(resolve=>setTimeout(resolve,remote.delay));}
 if(method==='open'||method==='readFile')return {uri:'content://test/document',name:'sync-document.trpg.json',hash:remote.hash,text:JSON.stringify(remote.doc)};
 if(method==='write'){
  if(options.hash!==remote.hash)throw Object.assign(new Error('changed'),{code:'CONFLICT'});
  remote.doc=JSON.parse(options.text);remote.hash=`write-${++remote.writes}`;
  return {uri:'content://test/document',hash:remote.hash,verified:true};
 }
 throw new Error(`unexpected method ${method}`);
}};
