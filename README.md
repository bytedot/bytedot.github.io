# 半丈天高

<https://bztg.org/> 的源码。整个网站是一本可以翻的书，纯 HTML / CSS / JavaScript，没有构建步骤，也不依赖任何框架或第三方库。`site/` 里的文件就是线上的文件。

## 本地预览

```powershell
python -m http.server 8000 --directory site
```

然后打开 <http://localhost:8000>。直接双击 `site/index.html` 也能看，只是“申请表单”这类站内链接要用上面的方式才会正常打开。

## 加一页

1. 打开 `site/index.html`，复制最后一个 `<section class="page page--article" …>`，接在它后面。
2. 改掉里面的 `id`（两处：`<section>` 的 `id`，以及 `aria-labelledby` 和 `<h2>` 共用的那个）、标题和正文。
3. 想让第 4 页的目录能跳过去，就在 `<ol class="toc">` 里加一行：

   ```html
   <li><a href="#新页的id">标题</a></li>
   ```

页码、目录里的数字、能翻到哪里都会自动更新。奇数页在左，偶数页在右。正文比一页长也可以，读者能在那一页里上下滚动。

坐着的小人总在最后一页，加了新页它会自己挪过去。复制第 5 页时，记得删掉或换掉 `data-sketch`，不然台球也会跟着过去。

## 涂鸦和背景

页脚的涂鸦写在 `<section>` 上：`data-sketch="candle"`（蜡烛）、`walk`（走路的小人）、`balls`（台球）、`sit`（坐着的小人）。不写就没有，最后一页除外。

- 想画新的：在 `site/js/shapes.js` 里照着加一幅，再到 `site/js/doodles.js` 的 `SKETCH` 里给它定位置和大小。
- 小人手里那个球的颜色：`site/js/doodles.js` 的 `BALL`。
- 诗旁边的小图：`site/js/poem.js` 开头的 `ASIDES`，写着第几节画什么。
- 天上挂什么、挂在哪：`site/js/sky.js` 的 `arrange`。

## 黑洞

窗口右下角的小黑洞。天上的东西、蜡烛、小人、他手里的球、三颗台球都能拖；拖到黑洞旁边会被吸进去，在别处松手就自己回原位。点一下黑洞，吃掉的全吐出来；合上书也会复原。小人被吸进去，几秒后自己爬回来。

- 新画的页脚涂鸦不用另外设置，整幅都能拖。链接、标题、正文和诗不能拖。
- 在手机上，从涂鸦上飞快地横划还是翻页，按住慢慢拖才是拿起来。
- 大小和位置：`site/js/hole.js` 里 `book:layout` 那一段。转得快慢、小人多久爬回来：文件开头的 `SPIN`、`CLIMB`。

封面左下角的年份在 `site/index.html` 的 `cover__copyright` 那一行。

## 文件

| 位置 | 内容 |
| --- | --- |
| `site/index.html` | 封面和每一页的文字 |
| `site/css/book.css` | 书的样子 |
| `site/js/book.js` | 翻书：点击、拖拽、键盘、站内跳转 |
| `site/js/poem.js` | 第 2 页：电脑上用滚轮写、擦，手机上直接显示 |
| `site/js/sky.js` | 书后面的天：合上是云，翻开是星星和月亮，诗写得越多越亮 |
| `site/js/hole.js` | 小黑洞：拖动、吸入、吐出 |
| `site/js/doodles.js` | 第 1 页的手写标题，第 3 页的图标，页脚的涂鸦 |
| `site/js/shapes.js` | 所有简笔画的线条 |
| `site/js/hand.js` | 铅笔字。每个字母都是笔画骨架，只有英文字母、数字和常用标点 |
| `site/css/sheet.css` | 书以外的单页：申请表单、关于、404 |
| `site/posts/`、`site/register/` | 旧网址，自动跳到新位置 |
| `site/vcw/`、`site/test/` | 独立的演示页，原样保留 |

## 部署

推送到 `main` 后，GitHub Actions 会把 `site/` 发布到 GitHub Pages（`.github/workflows/pages.yaml`）。
