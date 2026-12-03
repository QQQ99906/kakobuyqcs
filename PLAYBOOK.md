# Kakobuy 类站点制作手册（PLAYBOOK）

> 基于 kakobuyhunt.com 实操流程整理。后续做同类「表格导购站」按此顺序即可。

---

## 目标长什么样

- 静态站：人能逛、能点进代理站下单
- 可收录：分类 / 品牌 / 商品都有独立 URL
- 可部署：GitHub → Cloudflare 自动上线
- 可追踪：GA4 / Firebase Analytics
- 可维护：换 Excel 后一键重建商品页 + sitemap

---

## 总顺序（不要颠倒）

```
定产品与域名
  → 能逛的壳（JS 目录）
  → GEO / 基础 SEO
  → GitHub + Cloudflare 上线 + 绑域名
  → 批量商品地图（静态页 + 扁平 sitemap）
  → GSC 提交 sitemap
  → Analytics
  → 日常：更新表格 → 重建 → push
```

---

## 第 0 步：定产品与账号

1. 定定位：独立 spreadsheet 导购站；结账仍在代理站（如 Kakobuy）
2. 准备：域名、GitHub 仓库、Cloudflare 账号
3. 数据源：Excel（标题、价格 USD、分类、品牌/collection、源链接、图片 ID、QC 标记等）
4. 定联盟参数：`affcode`、优惠码、Discord、联系邮箱

**验收：** 表格字段定死，域名已买。

---

## 第 1 步：做出「能逛」的壳

### 页面

| 文件 | 作用 |
|------|------|
| `index.html` | 首页：分类、热门、品牌墙、FAQ 摘要 |
| `shop.html` / 后改 `/finds/` | 全站目录 |
| `item.html` / 后改 `/item/{slug}/` | 商品详情壳 |
| `faq.html` / `how-to-buy.html` | 答案优先文案 |
| `about.html` / `contact.html` | E-E-A-T |
| `brands.html` / 后改 `/brands/` | 品牌入口 |

### 脚本

| 文件 | 作用 |
|------|------|
| `js/data.js` | 分类、品牌别名、路径函数、`kakobuyUrl`、埋点 |
| `js/catalog.js` | 表格导出的商品数组 |
| `js/ui.js` | 顶栏、底栏、卡片、搜索建议 |
| `js/pages.js` | 首页 / 列表 / 详情渲染；旧 URL 跳转 |
| `css/style.css` | 统一视觉 |

### 原则

- 路径全部走函数：`KF.itemPath` / `catPath` / `brandPath` / `findsPath`（后面改 pretty URL 只改一处）
- 品牌匹配要容错（标题里带品牌、collection 写 Find 等）
- 首屏别堆统计条、卡片墙；品牌名要显眼

**验收：** 本地打开能搜、能筛、能点到 Kakobuy。

---

## 第 2 步：GEO / 基础 SEO（壳做好就做）

1. 每页：`title`、`description`、`canonical`、OG、hreflang（若有多语言）
2. FAQ / How-to：**答案写在最前**，再展开步骤
3. 加 `llms.txt`（给 AI 爬虫的站点说明）
4. Schema：Organization、WebSite、FAQPage；商品页后续加 Product
5. `robots.txt` + 先交一份**小** sitemap（首页 + 栏目，十来个 URL 即可）

**验收：** 用手机预览分享卡片正常；FAQ 首段能直接回答问题。

---

## 第 3 步：上线流水线

1. 代码进 GitHub `main`
2. Cloudflare Workers / Pages 连接仓库，根目录指向站点
3. `wrangler.toml`：静态资源目录、`html_handling`（trailing slash）
4. `.assetsignore`：挡住 `.git`、超大截图、无关文件（避免部署失败）
5. 域名 NS 指到 Cloudflare → 绑 apex + www → 等 SSL **Active**
6. 打开线上域名自测关键页

**验收：** `https://你的域名/` 可访问；Workers 部署日志无报错。

---

## 第 4 步：扩商品地图（收录核心）

### 脚本生成

运行 `scripts/build_seo_pages.py`（或同类脚本），生成：

```
/finds/                 全站目录
/{category}/            分类页
/brands/                品牌索引
/brands/{brand}/        单品牌
/item/{slug}/           每个商品一页（含基础 HTML + Product schema）
js/slugs.js             id → slug 映射
sitemap.xml             扁平全量 URL（推荐）
```

### 路由

- JS 路径改为 pretty URL
- 旧地址 `shop.html?cat=`、`item.html?id=` → 跳到新路径
- 旧壳页可 `noindex` + refresh，避免和正式页抢收录

### Sitemap 注意

- **优先一个扁平 `sitemap.xml`**（几千～几万 URL 完全够用）
- 少用多层 `/sitemaps/01.xml` 分包：GSC 容易「索引成功、子图无法抓取、发现数为 0」
- 单文件上限：5 万 URL / 50MB（未压缩）

**验收：** 线上随便打开一个 `/item/.../` 不靠 JS 也能看到标题、价格、主图；`sitemap.xml` 里 `<url>` 数量对得上。

---

## 第 5 步：Google Search Console

1. 用**域名资源**验证（DNS TXT / Cloudflare 最省事）
2. 提交：`https://域名/sitemap.xml`
3. 看「已发现的网页」是否≈ sitemap 条数
4. 再看「网页索引编制」——发现 ≠ 已索引，索引会慢几天到几周
5. 子图报「无法抓取」时：先确认 URL 200，再考虑改成扁平 sitemap 后重新提交

**验收：** 已发现数量正确；抽查 URL 检查工具能抓取。

---

## 第 6 步：Analytics

静态站不必上 npm Firebase SDK。用 Firebase 控制台里的 **measurementId（G-开头）**：

1. `js/analytics.js` 里挂 gtag
2. 全站 HTML / 生成模板引入该脚本
3. `KF.track` 继续打 `view_item`、点击去代理站等事件
4. Firebase / GA4「实时」里打开站点应能看到访问

可选：写好 `firebase.json`，以后要用 Firebase Hosting 再部署；**主域名继续走 Cloudflare 即可**。

**验收：** 实时报告有 PV；点击「View on Kakobuy」有事件。

---

## 第 7 步：日常维护

| 何时 | 做什么 |
|------|--------|
| 表格更新 | 导出 → 更新 `catalog.js`（及图片）→ 跑 build → push |
| 每周 | GSC 看索引/覆盖；抽查若干商品页 200 |
| 改 URL 结构 | 先改路径函数 → 重建静态页 → 更新 sitemap → GSC 再读 |

---

## 推荐仓库骨架

```
site/
  index.html
  faq.html
  how-to-buy.html
  about.html
  contact.html
  css/style.css
  js/
    analytics.js
    data.js
    catalog.js
    featured.js      # 可选：首页精选，避免首页拉全量 catalog
    slugs.js         # 生成
    ui.js
    pages.js
  scripts/
    build_seo_pages.py
  img/products/      # 商品图
  item/              # 生成
  finds/             # 生成
  brands/            # 生成
  shoes/ …           # 分类生成
  sitemap.xml
  sitemap-pages.xml  # 可选：仅栏目，调试用
  robots.txt
  llms.txt
  wrangler.toml
  _headers
  .assetsignore
  firebase.json      # 可选
  .firebaserc        # 可选
```

---

## 常见坑（已踩过）

1. **部署失败**：`.git` 大包、坏掉的 symlink → 用 `.assetsignore` 排除  
2. **域名一直 Pending / 502**：NS 未生效或指错，WHOIS 核对后再等 SSL  
3. **GSC 一直 十几页**：还在用 JS 壳，没有静态商品地图  
4. **sitemap 索引成功但发现 0**：子 sitemap「无法抓取」→ 改扁平单文件再提交  
5. **品牌筛空**：只信 `collection` 字段不够，要做标题别名匹配  
6. **再提交 sitemap 数字不变**：Google 有延迟；先确认线上文件已是新内容  

---

## 一条龙检查清单（新站上线用）

- [ ] 表格字段齐全，图片能对应 item ID  
- [ ] 壳站本地可逛、可跳转代理站  
- [ ] FAQ / How-to 答案优先  
- [ ] GitHub 能 push，Cloudflare 部署成功  
- [ ] 域名 HTTPS 正常（含 www）  
- [ ] build 脚本生成分类 / 品牌 / 商品页  
- [ ] `sitemap.xml` 扁平且条数正确  
- [ ] GSC 已发现 ≈ sitemap 条数  
- [ ] Analytics 实时有数  
- [ ] 旧 query URL 会跳到 pretty URL  

---

## 和本仓库的对应关系

| 手册步骤 | kakobuyhunt 现状 |
|----------|------------------|
| 壳 + 数据 | `js/*`、`index.html` 等 |
| 商品地图 | `scripts/build_seo_pages.py` → `item/`、`finds/`、`brands/`… |
| 部署 | Cloudflare + `wrangler.toml` |
| Sitemap | 根目录扁平 `sitemap.xml`（约 4291 URL） |
| 统计 | `js/analytics.js` → `G-WLHKQTYR6W` |

换品牌做下一站时：复制本仓库 → 换域名 / 文案 / `catalog` / `affcode` / Analytics ID → 从第 3 步重新绑域名即可。
