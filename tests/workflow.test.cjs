const test=require('node:test'),assert=require('node:assert/strict');
test('removing groups releases their scenes in place and drops their connections',async()=>{
 const {removeFlowSelection,absolutePosition}=await import('../src/flow-model.mjs');
 const flow={nodes:[
  {id:'chapter',type:'sceneGroup',position:{x:40,y:40},data:{label:'chapter'}},
  {id:'group',type:'sceneGroup',parentId:'chapter',position:{x:20,y:100},data:{label:'group'}},
  {id:'scene',type:'scene',parentId:'group',position:{x:20,y:100},data:{label:'scene'}}
 ],edges:[{id:'edge',source:'chapter',target:'scene'}]};
 const pos=absolutePosition(flow.nodes[2],flow.nodes),removed=removeFlowSelection(flow,['chapter','group']);
 assert.equal(removed.nodes.length,1);assert.equal(removed.nodes[0].parentId,undefined);assert.deepEqual(removed.nodes[0].position,pos);assert.equal(removed.edges.length,0);assert.equal(flow.nodes.length,3);
});
test('export preserves explicit blank lines and includes all heading levels in collapsible contents with anchors',async()=>{
 const {markdown,exportHtml}=await import('../src/export.mjs');
 const source='#! Chapter\n\n# Group\n\n## Scene\n\nBefore\n\n<!-- trpg-blank -->\n\n<!-- trpg-blank -->\n\nAfter\n\n### Detail';
 const html=exportHtml({title:'Test',markdown:source,flow:{nodes:[],edges:[]}}),toc=html.match(/<nav[\s\S]*?<\/nav>/)[0];
 assert.equal((html.match(/<p class="blank-line">/g)||[]).length,2);assert.equal((toc.match(/<a /g)||[]).length,4);assert.equal((toc.match(/<details class="toc-group" open>/g)||[]).length,3);assert.match(toc,/<div class="toc-children"><a href="#section-3" class="level-3"><span>Detail<\/span><\/a><\/div>/);assert.match(html,/<h3 id="section-3">Detail/);assert.doesNotMatch(markdown.render('```\n<!-- trpg-blank -->\n```'),/class="blank-line"/);
});
