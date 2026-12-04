# DOC-DEV-013 模型领域首批实施

2026-11-01；DEV-032，对应DES-038 / REQ-048，运行版本0.3.0。

已实现：独立模型路由与风格目录、规范化及兼容字段、MiniMax原生图片/V1和V2异步媒体适配；新版模型连接卡片、文本/图片/视频分类、稳定中文搜索、动态能力字段、编辑与只读连接测试。连接测试允许停用模型，不会启用它。原工作流与Agent选择器仍按能力读取同一模型表。

2026-12-04 增补 Seedance（火山方舟 Ark）原生视频风格：直接提交 `POST /contents/generations/tasks` 的 `content[]`，轮询 `GET /contents/generations/tasks/{id}`，从 `content.video_url` 下载并保存产物；图片以 data URI 传入，参考视频使用对象存储公网 HTTPS 签名地址。该风格只允许视频能力，必须由管理员明确选择，不会把请求路由到普通 OpenAI 连接。当前模型表没有账号分组、公开别名映射或价格表；`model` 字段直接保存实际模型 ID / Endpoint ID，Ark 返回的 `usage.completion_tokens` 由上游账单对账。

运行修复：回环地址的S3和HTTP模型请求绕过系统代理，公网请求保留代理行为；新增./start.sh reload，仅正常退出API子进程，由现有管理器恢复，PG和存储进程保持。子进程PID、父PID和uvicorn命令均校验；超时不强制结束生成。

前端原生模块是逐页迁移的第一批，不宣称已经完成Vue3前端、独立Worker或统一生成服务的整体重构。DEV-030/031仍为后续工作。本批没有SQL迁移，也不重置账号或模型。
