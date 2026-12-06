"""Volcengine Ark native asynchronous Seedance video adapter."""
import base64,json,re,time
from math import gcd
from urllib.parse import quote,urlsplit
from ..domain import request_options

CREATE_PATH='/contents/generations/tasks'
UNSUPPORTED={'num_frames','guidance_scale_2','boundary_ratio','flow_shift','fps','negative_prompt','guidance_scale','num_inference_steps'}

def _size_fields(size):
    if not size: return {}
    value=str(size).strip().lower()
    if value in ('480p','720p','1080p','4k'): return {'resolution':value}
    match=re.fullmatch(r'(\d+)[x×](\d+)',value)
    if not match: raise ValueError('Seedance Ark 清晰度须为 480p/720p/1080p/4k 或宽x高')
    width,height=map(int,match.groups());common=gcd(width,height)
    ratio=str(width//common)+':'+str(height//common);result={}
    if ratio in ('16:9','4:3','1:1','3:4','9:16','21:9'): result['ratio']=ratio
    if height in (480,720,1080): result['resolution']=str(height)+'p'
    elif height==2160: result['resolution']='4k'
    return result

def _reference_content(p,refs):
    images=[a for a in refs if a['mime'].startswith('image/')]
    videos=[a for a in refs if a['mime'].startswith('video/')]
    audios=[a for a in refs if a['mime'].startswith('audio/')]
    content=[]
    reference_mode=bool(videos or audios) or len(images)>2
    for index,asset in enumerate(images):
        data=base64.b64encode(p.storage.read(asset['file'])).decode()
        role='reference_image' if reference_mode else 'first_frame' if index==0 else 'last_frame'
        content.append({'type':'image_url','image_url':{'url':'data:'+asset['mime']+';base64,'+data},'role':role})
    for asset in videos:
        url=p.storage.url(asset['file']);parsed=urlsplit(url)
        if parsed.scheme!='https' or not parsed.hostname or parsed.hostname in ('localhost','127.0.0.1','::1'):
            raise ValueError('Seedance Ark 参考视频需要可从公网 HTTPS 访问的对象存储地址，请配置 S3_PUBLIC_ENDPOINT_URL')
        content.append({'type':'video_url','video_url':{'url':url},'role':'reference_video'})
    for asset in audios:
        data=base64.b64encode(p.storage.read(asset['file'])).decode()
        mime='audio/mp3' if asset['mime']=='audio/mpeg' else 'audio/wav'
        content.append({'type':'audio_url','audio_url':{'url':f'data:{mime};base64,{data}'},'role':'reference_audio'})
    return content

def generate(p,m,prompt,refs,params):
    from ..provider import endpoint
    spec=m['spec'];values=request_options('video',params,spec)
    unsupported=UNSUPPORTED&set(values)
    if unsupported: raise ValueError('Seedance Ark 不支持这些通用视频参数：'+','.join(sorted(unsupported)))
    if params.get('seed','')!='': raise ValueError('Seedance Ark 原生协议不支持随机种子')
    aspect_ratio=values.pop('aspect_ratio',None)
    for controlled in ('model','content','prompt','seconds','size','duration','seed'):
        values.pop(controlled,None)
    output_format=values.get('output_format','mp4')
    if output_format!='mp4': raise ValueError('云鹭当前仅保存 Seedance Ark 的 mp4 输出')
    duration=params.get('seconds',5)
    if type(duration) not in (int,float) or int(duration)!=duration: raise ValueError('Seedance Ark 视频时长须为整数秒')
    size_fields=_size_fields(params.get('size'))
    if aspect_ratio and 'ratio' not in values: values['ratio']=aspect_ratio
    for key,value in size_fields.items(): values.setdefault(key,value)
    body={**values,'model':spec['model'],'content':[{'type':'text','text':prompt},*_reference_content(p,refs)],'duration':int(duration)}
    if any(asset['mime'].startswith('audio/') for asset in refs) and len(json.dumps(body,ensure_ascii=False,separators=(',',':')).encode())>64*1024*1024:
        raise ValueError('Seedance Ark 请求超出 64 MB，请减少参考素材')
    created=p.request(m,endpoint(spec,'video',CREATE_PATH),'POST',body)
    task_id=created.get('id') if isinstance(created,dict) else None
    if not isinstance(task_id,str) or not task_id: raise ValueError('Seedance Ark 响应缺少异步任务 id')
    deadline=time.monotonic()+1800
    status_path=endpoint(spec,'video_status',CREATE_PATH+'/{id}').replace('{id}',quote(task_id,safe=''))
    while True:
        if time.monotonic()>deadline: raise ValueError('Seedance Ark 视频超过30分钟，请先查询上游任务 '+task_id)
        task=p.request(m,status_path);status=task.get('status') if isinstance(task,dict) else None
        if status=='succeeded': break
        if status in ('failed','cancelled','canceled','expired'):
            error=task.get('error',{}) if isinstance(task,dict) else {}
            message=error.get('message') if isinstance(error,dict) else error
            raise ValueError(p.redact('Seedance Ark 视频失败：'+str(message or status),p.vault.decrypt(m['secret'])))
        if status not in ('queued','running'): raise ValueError('Seedance Ark 返回未知视频状态：'+str(status)+'，请先查询任务 '+task_id)
        time.sleep(p.settings.poll_seconds)
    content=task.get('content',{});url=content.get('video_url') if isinstance(content,dict) else None
    if not isinstance(url,str) or not url: raise ValueError('Seedance Ark 视频完成但缺少 content.video_url')
    return [p.download(m,{'url':url},'video')]
