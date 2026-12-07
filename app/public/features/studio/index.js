export function createStudioFeature(ui){
  const {state,$,escape:esc,contextPicker,head,btn,input,select,area,modal,api,loadCommon,render,toast,modelOptions,mediaList,jobPanel,refreshJobAssets,optionsProjects,goto}=ui;
  let timer=null,selection=new Set(),selectionOwner='',lastPlan='';
  function syncSelection(){const c=state.creation;if(!c)return;if(selectionOwner!==c.id){selectionOwner=c.id;lastPlan='';selection=new Set(c.document.cards.map((_,i)=>i));}if(c.job?.source==='creation_plan'&&c.job.status==='completed'&&lastPlan!==c.job.id){selection=new Set(c.document.cards.map((_,i)=>i));lastPlan=c.job.id;}selection=new Set([...selection].filter(i=>i<c.document.cards.length));}
  const checked=()=>[...selection].sort((a,b)=>a-b);
  const active=()=>state.creation?.job&&['queued','running'].includes(state.creation.job.status);
  const note=()=>`<p class="studio-intro">输入故事，整理画面，确认后生成图片或视频片段。每一步都能修改，生成不会自动开始。</p>`;
  function list(){return `<div class="page studio-page" data-req="REQ-050">${head('集成创作 · 批量生成','输入故事或手动填写多个画面，一次提交生成多张图片或多个视频片段。',state.user.role==='viewer'?'':btn('新建批量创作','studio-new','primary','','plus'))}${note()}<div class="studio-steps"><span><b>01</b> 描述故事</span><span><b>02</b> 整理与确认画面</span><span><b>03</b> 生成与下载</span></div><div class="studio-grid">${state.creations.map(c=>`<a class="card studio-entry" href="#studio/${c.id}"><small>${esc(state.projects.find(p=>p.id===c.project_id)?.name||'项目')} · ${c.document.kind==='video'?'视频片段':'图片'}</small><h2>${esc(c.name)}</h2><p>${esc(c.document.story.slice(0,150))}</p><span>${c.document.cards?.length||0} 个画面 · 打开创作 →</span></a>`).join('')}</div>${state.creations.length?'':`<div class="model-empty"><h2>不用搭建节点，也能开始创作</h2><p>AI 可以帮你整理画面，你也可以手动填写。所有内容保存在项目中。</p>${state.user.role==='viewer'?'请联系编辑者创建':btn('创建第一份作品','studio-new','primary')}</div>`}</div>`;}
  function batchBar(){const c=state.creation,d=c.document,n=selection.size,video=d.kind==='video',model=state.models.find(m=>m.id===d.model_id&&m.enabled&&m.spec.capabilities.includes(d.kind));
    const reason=!c.can_edit?'当前作品为只读':active()?'当前任务正在执行':!n?'先添加画面并勾选需要生成的项目':!model?'请选择可用的'+(video?'视频':'图片')+'模型':'确认画面后点击批量生成；将使用上游额度';
    return `<div class="studio-batch-bar" id="studio-batch-bar"><div><strong>批量生成</strong><p class="note">已选 ${n} / ${d.cards.length} 个画面 · ${esc(reason)}</p></div>${btn('批量生成 '+n+(video?' 段视频':' 张图片'),'studio-run','primary',!c.can_edit||active()||!n||!model?'disabled':'')}</div>`;
  }
  function page(){if(!state.creation)return list();syncSelection();const c=state.creation,d=c.document,disabled=!c.can_edit||active();
    const fields=(disabled?'disabled':'');
    const missing=state.models.filter(m=>m.enabled&&m.spec.capabilities.includes(d.kind)).length===0;
    return `<div class="page studio-page" data-req="REQ-050"><a class="note" href="#studio">集成创作 / ${esc(state.projects.find(p=>p.id===c.project_id)?.name||'项目')}</a>${head(c.name,'保存进度后，随时回来继续。',btn('返回作品列表','studio-back'))}${batchBar()}${note()}${missing?`<div class="notice">当前还没有可用的${d.kind==='video'?'视频':'图片'}模型。请先在<a href="#models">模型配置</a>添加对应连接，文本模型只用于故事规划。</div>`:''}<form id="studio-form"><fieldset class="studio-form" ${fields}><section class="studio-section"><h2><b>01</b> 故事与生成设置</h2><div class="studio-columns"><div>${input('作品名称','studio-name',c.name,'text','required')}${area('故事或创意','studio-story',d.story,'required maxlength="16000"')}${area('画面风格（选填）','studio-style',d.style,'maxlength="2000" placeholder="例如：东方山水、冷色晨光、写实风格"')}${contextPicker('studio-context',d.context_revision)}</div><div>${select('生成内容','studio-kind',[['image','图片'],['video','视频片段']],d.kind)}${input('计划画面数（1–12）','studio-count',d.count,'number','min="1" max="12" required')}${select('故事规划文本模型（手动填写可不选）','studio-text-model',modelOptions('text'),d.text_model_id)}${select(d.kind==='video'?'视频模型':'图片模型','studio-model',modelOptions(d.kind),d.model_id)}${input('分辨率 / 原生清晰度','studio-size',d.size,'text','required')}${d.kind==='video'?input('每段时长（秒）','studio-seconds',d.seconds,'number','min="1" max="120" required'):''}${select('参考资产（选填）','studio-reference',[['','不使用参考'],...state.assets.filter(a=>a.mime.startsWith('image/')||d.kind==='video'&&a.mime.startsWith('video/')).map(a=>[a.id,a.name+' · v'+a.version])],d.asset_ids[0]||'')}<p class="note">上游支持的分辨率、时长与参考能力以所选模型为准。文本模型与媒体模型分别选择。</p></div></div><div class="row"><button type="submit" class="btn">保存进度</button>${btn('AI 整理画面','studio-plan','primary')}${btn('手动填写画面','studio-manual')}</div></section><section class="studio-section"><h2><b>02</b> 确认画面</h2><p class="note">逐项修改完整的画面描述。AI 整理完成后，也需要你点击生成按钮。</p><div class="row">${btn('添加画面','studio-add')}${btn('全选','studio-all')}${btn('清空选择','studio-none')}${btn('选中上次未完成','studio-unfinished','',!c.can_resume?'disabled':'')}</div><div class="studio-card-list">${d.cards.map((x,i)=>`<article class="studio-scene"><label class="studio-number"><input type="checkbox" data-studio-select="${i}" ${selection.has(i)?'checked':''} aria-label="选择画面${i+1}"> ${String(i+1).padStart(2,'0')}</label><div>${input('画面标题','scene-title-'+i,x.title,'text','required maxlength="100"')}${area('画面描述','scene-prompt-'+i,x.prompt,'required maxlength="4000"')}<div class="row">${btn('复制画面','studio-duplicate','small',`data-index="${i}"`)}${btn('删除画面','studio-remove','small',`data-index="${i}"`)}</div></div></article>`).join('')||'<p class="note">先整理画面，或者选择“手动填写画面”。</p>'}</div></section></fieldset><section class="studio-section"><h2><b>03</b> 生成作品</h2><p class="note">本次将生成 ${selection.size} 个${d.kind==='video'?'视频片段':'画面'}，使用上游模型额度。只执行勾选的画面。再次提交会消耗上游额度，已完成的产物保留在下方历史产物中。</p><div class="row">${btn('另存为画板工作流','studio-workflow','',disabled||!d.cards.length?'disabled':'')}</div><p id="studio-error" class="form-error" role="alert"></p><div id="studio-progress">${jobPanel(c.job)}</div><h3>历史产物</h3>${mediaList(state.assets.filter(a=>a.metadata.source==='creation'&&a.metadata.source_id===c.id&&a.metadata.job_id!==c.job?.id).map(a=>a.id))}</section></form></div>`;
  }
  function readForm(){const c=state.creation,d=c.document;
    return {revision:c.revision,project_id:c.project_id,name:$('#studio-name').value,story:$('#studio-story').value,context_revision:$('#studio-context')?.value?Number($('#studio-context').value):null,style:$('#studio-style').value,kind:$('#studio-kind').value,count:Number($('#studio-count').value),text_model_id:$('#studio-text-model').value,model_id:$('#studio-model').value,size:$('#studio-size').value,seconds:Number($('#studio-seconds')?.value||d.seconds||4),asset_ids:$('#studio-reference').value?[$('#studio-reference').value]:[],cards:d.cards.map((x,i)=>({title:$('#scene-title-'+i).value,prompt:$('#scene-prompt-'+i).value}))};
  }
  async function save(planning=false){const form=$('#studio-form');if(!planning&&!form.reportValidity())throw Error('请补全故事和画面描述');const payload=readForm();if(planning)payload.cards=payload.cards.filter(c=>c.title.trim()&&c.prompt.trim());const c=await api('creations/'+state.creation.id,'PUT',payload);state.creation=c;return c;}
  function create(){const ps=optionsProjects(),fresh=!ps.length;modal('开始集成创作',select('所属项目','project_id',[...ps,['__new__','同时新建项目']],fresh?'__new__':ps[0][0])+`<div id="studio-new-project" ${fresh?'':'hidden'}>${input('新项目名称','project_name','我的创作项目')}</div>`+input('作品名称','name','','text','required')+area('故事或创意','story','','required placeholder="例如：一只白鹭穿过云海，寻找山顶的古老灯塔"')+select('生成内容','kind',[['image','图片'],['video','视频片段']]),async b=>{let pid=b.project_id;if(pid==='__new__')pid=(await api('projects','POST',{name:b.project_name,visibility:'team'})).id;const c=await api('creations','POST',{project_id:pid,name:b.name,story:b.story,kind:b.kind,size:b.kind==='video'?'1280x720':'1024x1024'});await loadCommon();goto('studio',c.id);});$('#project_id').onchange=e=>$('#studio-new-project').hidden=e.target.value!=='__new__';}
  async function handle(action,button){if(!action.startsWith('studio-'))return false;
    if(action==='studio-new'){create();return true;}if(action==='studio-back'){goto('studio');return true;}
    if(active())return true;
    if(['studio-all','studio-none','studio-unfinished'].includes(action)){if(action==='studio-all')selection=new Set(state.creation.document.cards.map((_,i)=>i));else if(action==='studio-none')selection.clear();else selection=new Set((state.creation.run_card_indices||state.creation.document.cards.map((_,i)=>i)).filter(i=>state.creation.job.steps?.['generate_'+(i+1)]?.status!=='completed'&&i<state.creation.document.cards.length));$('#studio-batch-bar').outerHTML=batchBar();document.querySelectorAll('[data-studio-select]').forEach(e=>e.checked=selection.has(Number(e.dataset.studioSelect)));return true;}
    if(['studio-add','studio-remove','studio-duplicate'].includes(action)){const d=readForm(),i=Number(button.dataset.index);if(action==='studio-add'||action==='studio-duplicate'){if(d.cards.length>=12)throw Error('每批最多12个画面');d.cards.push(action==='studio-add'?{title:'画面'+(d.cards.length+1),prompt:''}:{...d.cards[i],title:d.cards[i].title+'副本'});selection.add(d.cards.length-1);}else{d.cards.splice(i,1);selection=new Set([...selection].filter(x=>x!==i).map(x=>x>i?x-1:x));}state.creation={...state.creation,can_resume:false,name:d.name,document:{...d,count:d.cards.length||1}};await ui.redraw();return true;}
    button.disabled=true;
    try{
      if(action==='studio-manual'){const d=readForm();state.creation={...state.creation,name:d.name,document:{...d,cards:Array.from({length:Math.max(1,Math.min(12,d.count))},(_,i)=>d.cards[i]||{title:'画面'+(i+1),prompt:''})}};selection=new Set(state.creation.document.cards.map((_,i)=>i));await ui.redraw();return true;}
      const c=await save(action==='studio-plan');
      if(action==='studio-workflow'){const w=await api('creations/'+c.id+'/workflow','POST',{revision:c.revision});await loadCommon();goto('workflow',w.id);return true;}
      if(action==='studio-plan'||action==='studio-run'){
        await api('creations/'+c.id+(action==='studio-plan'?'/plan':'/run'),'POST',{revision:c.revision,...(action==='studio-run'?{card_indices:checked()}:{})},{headers:{'Idempotency-Key':crypto.randomUUID()}});
        await render();
      }
    }catch(e){if($('#studio-error'))$('#studio-error').textContent=e.message;else toast(e.message);}finally{button.disabled=false;}
    return true;
  }
  function bind(){clearTimeout(timer);if(state.route!=='studio'||!state.creation)return;
    document.querySelectorAll('[data-studio-select]').forEach(el=>el.onchange=()=>{const i=Number(el.dataset.studioSelect);if(el.checked)selection.add(i);else selection.delete(i);$('#studio-batch-bar').outerHTML=batchBar();});
    if($('#studio-model'))$('#studio-model').onchange=e=>{state.creation.document.model_id=e.target.value;$('#studio-batch-bar').outerHTML=batchBar();};
    const form=$('#studio-form');if(form)form.onsubmit=async e=>{e.preventDefault();try{await save();toast('创作进度已保存');}catch(e){$('#studio-error').textContent=e.message;}};
    if($('#studio-kind'))$('#studio-kind').onchange=async()=>{const d=readForm();state.creation.name=d.name;state.creation.document={...d,size:d.kind==='video'?'1280x720':'1024x1024',model_id:''};await ui.redraw();};
    if(active()){
      const cid=state.creation.id;
      timer=setTimeout(async()=>{
        try{
          const latest=await api('creations/'+cid);
          const running=['queued','running'].includes(latest.job?.status);
          if(running)await refreshJobAssets(latest.job);
          if(state.route!=='studio'||state.creation?.id!==cid)return;
          state.creation=latest;
          $('#studio-batch-bar').outerHTML=batchBar();
          if(running){$('#studio-progress').innerHTML=jobPanel(latest.job);bind();}
          else{await loadCommon();await render();}
        }catch(e){if($('#studio-error'))$('#studio-error').textContent=e.message;}
      },1500);
    }
  }
  return {page,handle,bind};
}
