import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createAttachmentMenu} from '../public/features/attachment-menu.js';
const source=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
const registration=source.split('\n').find(line=>line.trim().startsWith("if($('#chat-form'))"));
const clearRegistration=source.split('\n').find(line=>line.startsWith('function clearSentChatReferences'));
const restoreRegistration=source.split('\n').find(line=>line.startsWith('function restoreChatSettings'));
const assetRefresh=source.slice(source.indexOf('async function refreshMissingAssets('),source.indexOf('function mediaList('));
function harness(transport,{agent='prompt',assets=[]}={}){
  const error={textContent:''},form={querySelector:()=>error},prompt={value:'synthetic prompt'},feed={innerHTML:''};
  const $=selector=>({'#chat-form':form,'#chat-prompt':prompt,'#chat-feed':feed})[selector]||{};
  const state={assets:[],c:{id:'c',can_edit:true},chatAgent:agent,chatModel:'m',chatSkills:[],chatAssets:[...assets],chatAsset:assets[0]||'',chatConfigs:{['c/'+agent]:{chatAssets:[...assets],chatAsset:assets[0]||''}}};
  const keys=[];
  let polls=0,redraws=0;
  const api=async(...args)=>{
    if(args[1]==='POST')keys.push(args[3].headers['Idempotency-Key']);
    return transport(...args);
  };
  const clear=new Function('state','redrawChatReferences',clearRegistration+';return clearSentChatReferences;')(state,()=>redraws++);
  const refresh=new Function('state','api',assetRefresh+';return refreshMissingAssets;')(state,api);
  new Function('$','state','captureChatSettings','api','readApiOptions','chatFeed','schedulePoll','documentUI','attachmentUI','clearSentChatReferences','refreshMissingAssets',registration)(
    $,state,()=>{},api,()=>({}),()=>'',()=>polls++,{validate(){}},{refresh(){}},clear,refresh
  );
  return {state,prompt,error,keys,get polls(){return polls;},get redraws(){return redraws;},send:async()=>{
    const button={disabled:false};
    await form.onsubmit({preventDefault(){},submitter:button,target:form});
    return button;
  }};
}
test('对话请求受理状态未知时保留输入并重用同一幂等键',async()=>{const h=harness(async()=>{throw Error('network');});await h.send();await h.send();assert.equal(h.prompt.value,'synthetic prompt');assert.equal(h.keys[0],h.keys[1]);h.prompt.value='changed';await h.send();assert.notEqual(h.keys[1],h.keys[2]);});
test('对话已受理但刷新失败仍锁定按钮并查询原任务',async()=>{const h=harness(async(path,method)=>{if(method==='POST')return{id:'j',status:'queued'};throw Error('read failed');});const b=await h.send();assert(b.disabled);assert.equal(h.state.c.job.id,'j');assert.equal(h.prompt.value,'');assert.equal(h.polls,1);assert.match(h.error.textContent,/任务已提交/);});

test('首次读取时任务已完成也恢复发送按钮',async()=>{
  const h=harness(async(path,method)=>method==='POST'?{id:'j',status:'queued'}:{id:'c',can_edit:true,messages:[],job:{id:'j',status:'completed'}});
  const button=await h.send();
  assert.equal(button.disabled,false);
  assert.equal(button.textContent,'发送并整理');
});

test('首次读取已有生成结果时同步加载可预览的资产',async()=>{
  const asset={id:'video',mime:'video/mp4'};
  const h=harness(async(path,method)=>{
    if(method==='POST')return {id:'job',status:'queued'};
    if(path==='assets')return [asset];
    return {id:'c',can_edit:true,messages:[{role:'assistant',outputs:[asset.id]}],job:{id:'job',status:'completed'}};
  });
  const button=await h.send();
  assert.deepEqual(h.state.assets,[asset]);
  assert.equal(button.disabled,false);
});

test('图片任务受理后清空输入区的参考图草稿',async()=>{
  const h=harness(async(path,method)=>method==='POST'?{id:'j',status:'queued'}:{id:'c',can_edit:true,messages:[],job:{id:'j',status:'completed'}},{agent:'image',assets:['asset-1']});
  await h.send();
  assert.deepEqual(h.state.chatAssets,[]);
  assert.equal(h.state.chatAsset,'');
  assert.deepEqual(h.state.chatConfigs['c/image'].chatAssets,[]);
  assert.equal(h.redraws,1);
});

test('用户消息显示已发送参考图，助手消息不重复显示',()=>{
  const state={assets:[{id:'asset-1',name:'角色参考.png',mime:'image/png'}],chatAssets:['asset-1'],chatAgent:'image',c:{can_edit:true}};
  const references=source.slice(source.indexOf('function mediaPreviewButton('),source.indexOf('function redrawChatReferences('));
  const ids=source.slice(source.indexOf('function chatReferenceIds('),source.indexOf('function canUseChatAudio('));
  const render=new Function('state','escape','preview','btn',ids+references+';return {chatMessageReferences,chatReferencePanel};')(state,String,()=>'<img>',()=>'');
  const config={asset_ids:['asset-1']};
  for(const html of [render.chatReferencePanel(),render.chatMessageReferences({role:'user',config})]){
    assert.match(html,/<button type="button"[^>]*data-action="media-preview" data-id="asset-1"/);
    assert.match(html,/aria-label="预览 角色参考\.png"/);
  }
  assert.equal(render.chatMessageReferences({role:'assistant',config}),'');
});

test('生成图片和视频打开同一个预览弹窗，关闭时停止视频',()=>{
  const state={assets:[{id:'image',name:'生成图片',mime:'image/png'},{id:'video',name:'生成视频',mime:'video/mp4'}]};
  const renderMedia=source.slice(source.indexOf('const urlAsset='),source.indexOf('async function api('));
  const list=source.slice(source.indexOf('function mediaList('),source.indexOf('function stepLabel('));
  const dialogCode=source.slice(source.indexOf('function mediaPreviewButton('),source.indexOf('function clearSentChatReferences('));
  let pauses=0;
  const media={innerHTML:'',querySelector(){return this.innerHTML.startsWith('<video')?{pause:()=>pauses++}:null;},replaceChildren(){this.innerHTML='';}};
  const title={};
  const dialog={open:false,querySelector:selector=>selector==='h2'?title:media,showModal(){this.open=true;}};
  const {mediaList,openMediaPreview}=new Function('state','escape','btn','I','$',renderMedia+list+dialogCode+';return {mediaList,openMediaPreview};')(
    state,String,()=>'',()=>'图标',()=>dialog
  );
  const html=mediaList(['image','video']);
  assert.match(html,/data-action="media-preview" data-id="image"[^>]*><img/);
  const videoMatch=html.match(/data-action="media-preview" data-id="video"[^>]*><video[^>]*>/);
  assert.ok(videoMatch);
  assert.doesNotMatch(videoMatch[0],/controls/);
  openMediaPreview('image');
  assert.equal(title.textContent,'生成图片');
  assert.match(media.innerHTML,/<img[^>]*loading="eager"/);
  dialog.open=false;
  dialog.onclose();
  openMediaPreview('video');
  assert.equal(title.textContent,'生成视频');
  assert.match(media.innerHTML,/<video[^>]*controls[^>]*playsinline/);
  dialog.open=false;
  dialog.onclose();
  assert.equal(pauses,1);
  assert.equal(media.innerHTML,'');
});

test('视频对话未选模型时仍可打开参考音频文件选择器',()=>{
  const state={c:{can_edit:true},chatAgent:'video'};
  const hint={};
  const item={dataset:{attachment:'audio'},querySelector:()=>hint};
  const menu={querySelectorAll:()=>[item],matches:()=>false};
  let picks=0;
  const audio={click:()=>picks++};
  const elements={'#chat-attachment-add':{focus(){}},'#chat-attachment-menu':menu,'#chat-audio-upload':audio};
  const attachments=createAttachmentMenu({state,$:selector=>elements[selector],isDocumentUploading:()=>false,canUseAudio:()=>false});
  attachments.bind();
  assert.equal(item.disabled,false);
  assert.match(hint.textContent,/生成时请选择/);
  menu.onclick({target:{closest:()=>item}});
  assert.equal(picks,1);
  state.c.job={status:'running'};
  attachments.refresh();
  assert.equal(item.disabled,true);
  assert.equal(audio.disabled,true);
});

test('视频对话上传 WAV 时保存为音频资产并加入当前参考草稿',async()=>{
  const upload=source.slice(source.indexOf('function bindReferenceUpload('),source.indexOf('function selectChatReferences('));
  const mime=source.slice(source.indexOf('function audioUploadMime('),source.indexOf('function uploadModal('));
  const state={c:{id:'chat',can_edit:true,project_id:'project'},chatAgent:'video',chatConfigs:{'chat/video':{}},assets:[]};
  const input={files:[{name:'节拍.WAV',type:'',size:1024}]};
  const calls=[];
  const api=async(...args)=>{calls.push(args);return {id:'audio',mime:'audio/wav'};};
  const bind=new Function('state','captureChatSettings','chatReferenceIds','redrawChatReferences','fileData','api','$',mime+upload+';return bindReferenceUpload;')(
    state,()=>{},()=>state.chatAssets||[],()=>{},async()=>'<base64>',api,()=>null
  );
  bind(input,'audio');
  await input.onchange();
  assert.deepEqual(calls,[['assets','POST',{project_id:'project',name:'节拍.WAV',kind:'audio',visibility:'private',mime:'audio/wav',filename:'节拍.WAV',base64:'<base64>'}]]);
  assert.deepEqual(state.chatAssets,['audio']);
  assert.equal(state.referenceUpload,false);
});

test('重新打开对话不回填上一轮参考图，失败恢复时才回填',()=>{
  const message={role:'user',config:{agent:'image',model_id:'model-1',asset_ids:['asset-1'],kind:'image',skill_ids:[],size:'1024x1024'},text:'继续创作'};
  const open=restoreReferences=>{
    const state={activeChat:null,nextChatAgent:null,testWorkspace:null,chatConfigs:{}};
    const restoreAgentDraft=()=>Object.assign(state,state.chatConfigs['c/image']);
    const restore=new Function('state','restoreAgentDraft',restoreRegistration+';return restoreChatSettings;')(state,restoreAgentDraft);
    restore({id:'c',messages:[message]},restoreReferences);
    return state;
  };
  assert.deepEqual(open(false).chatAssets,[]);
  assert.deepEqual(open(true).chatAssets,['asset-1']);
});
