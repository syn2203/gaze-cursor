# 小强桌宠

使用附件照片制作的 Tauri 2 透明蟑螂桌面宠物。小强使用连续 WebGL 网格变形，身体会随步态轻微摆动，六条腿以错开的相位明显摆动，两根触须独立晃动，并按实际移动距离推进步态；自由漫游采用自然运动模型，并会随机钻进可拖动的写实桌面洞穴、从另一个洞穴重新出现。桌宠可以被拖动和点击互动，也默认放出 8 只小强各自独立运动。

## 结构

```text
web/
├── animals/       动物素材、动画参数与交互配置
├── actions/       可复用的点击和菜单功能
├── motions/       可替换的运动策略
├── renderers/     可替换的渲染器
├── scenes/        可替换的场景行为
├── core/          注册表与依赖解析
├── app/           与动物类型无关的桌宠运行时
├── bootstrap.js   组装内置动物和能力
└── main.js        选择动物并启动应用
```

运行时通过注册表组合动物、动作、运动策略和渲染器。`index.html` 不包含动物素材或功能按钮，菜单由动物的 `interactions.menu` 动态生成，单击行为由 `interactions.click` 指定。URL 参数 `?animal=<id>` 用于选择已注册动物。

新增动物时：

1. 在 `web/animals/` 新建一个声明式配置。
2. 复用或新增 `motion`、`renderer` 和 `action`。
3. 在 `web/bootstrap.js` 注册配置及其依赖。

如果新动物也是三对足昆虫，可以直接复用 `insect-mesh` 渲染器，只需提供腿部和触须的网格变形参数；其他动物可以注册自己的渲染器，而不修改应用运行时。

## 运行

```bash
npm install
npm start
```

## 操作

- 拖动：把小强拖到屏幕上的任意位置
- 单击：吓它一下，它会短暂加速
- 右键：暂停/继续、开启飞毛腿模式、增加/减少小强数量、复位或退出

## 检查

```bash
npm run check
npm test
```

打包原生应用：

```bash
npm run build
```

> macOS 的透明 WebView 需要 Tauri 的私有 API，因此这个版本不适合提交 Mac App Store，但可直接构建、签名和分发。
