# JJTrip · 旅行计划

[打开 JJTrip](https://jjtrip-junjie.onrender.com/) · [进入经典手绘版](https://jjtrip-junjie.onrender.com/classic.html)

在地图上按天安排旅行，支持自定义目的地、跨城路线、地点收藏和费用记录。静态页面可独立使用。运行 Node 服务并接入 Neon 后可选用加密云备份。

## 使用

1. 打开首页，首次使用会看到可编辑的香港三日游示例。点「新建行程」，输入目的地、日期和天数。可填多个城市，也可用「查地图」选定第一个落点。
2. 在当天点「添加地点」，可在线搜索、手动填写、从收藏夹选择或在地图上选点。未填写坐标的地点保留在列表里。
3. 点地点旁的「…」可调整日期、时间、顺序、备注与费用。点两站之间的文字可修改交通方式和预计耗时。点费用小计查看整趟开销。
4. 线段只表示先后顺序，距离为球面直线距离。实际道路与耗时请在地点详情打开地图核实。示例价格、时间和旧版地点资料仅作参考。
5. 手机可点击或拖动面板顶部的横条展开或收起行程。

## 存档与隐私

- 新版使用本机浏览器存储 jjtrip.planner.1，清除数据、切换浏览器或更换网站域名后不能直接共享。可在「存档与备份」导出 JSON 文件。导入会要求确认替换。
- 旧版完整保留在 [手绘地图](./classic.html)，继续使用 jjtrip_mvp_v3 和原有编辑口令 123456。新版首次读取同源旧存档时会复制已有路线与收藏。手绘版照片、图标、交通段及历史版本仍保留在原存档。旧版 JSON 也可导入新版，保留地点与路线顺序。手绘版导入后请按需修改日期。
- 仅主动点击云备份才上传新版行程和收藏。浏览器通过 Web Crypto 使用随机恢复码和 AES-GCM 加密。服务器接收密文与独立的访问凭据，数据库存储凭据摘要。每个恢复码对应一个快照，更新时校验版本，避免覆盖其他设备的新备份。单次上传的编码后密文上限 512 KiB。
- 在另一台设备选择「使用恢复码取回」。恢复码保存在当前浏览器，请另存于私密位置。持码者可读取、更新和删除备份。服务端无法找回遗失的恢复码。恢复前建议先导出本机行程。
- 首站定位和主动搜索会把查询词发送给 [Photon](https://photon.komoot.io/)，地点搜索还附带当前地图中心作为搜索偏好。在线街道地图由 [OpenStreetMap](https://www.openstreetmap.org/copyright) 提供，加载瓦片会暴露所浏览的区域。仅点击定位时请求设备位置。公共地图和搜索服务适合轻量使用，访问受限时仍可手动记录。

## 运行

前端无需构建。推荐 Node.js 22 或更新版本。执行 npm ci 和 npm start 后访问 http://localhost:3100 。执行 npm test 运行数据模型测试。

Render Web Service 使用仓库根目录，构建命令 npm ci --omit=dev --ignore-scripts，启动命令 npm start，健康检查 /healthz。服务监听环境变量 PORT。要开启云存档，请先在独立 Postgres 数据库中执行 [server/schema.sql](./server/schema.sql)，通过服务端环境变量 DATABASE_URL 提供可读写该表的 TLS 连接。不要把连接串写入前端、日志或仓库。未配置数据库时仅云端接口返回 503。若在其他域名部署静态页面，请同时核对 planner/cloud.js 的接口地址与后端允许的来源。

免费服务可能休眠，首次请求会慢一些。数据库受平台使用额度和现行条款约束。请自行保留重要文件备份。

## 资源

- 五城 100 个推荐地点源自本仓库 data/places.json，前端精简副本在 planner/guide.js。
- 维港本地示意底图基于 [OpenFreeMap](https://openfreemap.org/) 和 [OpenMapTiles](https://openmaptiles.org/)，数据来自 [© OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright)（ODbL）。插图及文字标签仅用于辅助规划。
- 地图交互使用 [Leaflet](./vendor/leaflet-LICENSE.txt)，界面图标来自 [Lucide](./vendor/lucide-LICENSE.txt)。
