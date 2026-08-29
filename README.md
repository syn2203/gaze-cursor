# GazeCursor

**Privacy-first, on-device eye tracking with a standard webcam.**

GazeCursor（视线光标）是一个基于 Tauri 2 和 MediaPipe Face Landmarker 的开源桌面眼动追踪应用。它使用普通 RGB 摄像头在设备本地提取眼角、眼睑和虹膜关键点，通过九点校准估算用户在应用窗口内的注视位置。

> 所有摄像头画面和推理数据都留在本机。模型随应用打包，GazeCursor 运行时不需要网络连接。

## 功能

- 使用普通电脑摄像头实时检测 478 个面部关键点
- 分别计算左右眼的虹膜局部坐标
- 补偿轻微的头部偏航、俯仰和倾斜
- 带逐点状态、采样进度和结果质量的九点校准
- 自动剔除眨眼、头部移动和异常帧
- 中值滤波与速度自适应平滑，兼顾稳定性和响应速度
- 实时显示眼部轮廓、虹膜点、推理帧率和眼睛开合状态
- 本地保存校准结果，不收集或上传生物特征数据

## 工作原理

```text
摄像头帧
   ↓
MediaPipe Face Landmarker（478 个关键点）
   ↓
左右眼局部坐标 + 头部姿态特征
   ↓
九点稳定样本采集（约 100–200 个样本）
   ↓
正则化非线性映射
   ↓
异常点过滤 + 自适应平滑
   ↓
窗口内注视坐标
```

眼部特征使用眼角连线建立局部坐标系，因此轻微歪头时虹膜位置仍保持相对稳定。校准模型同时使用左右眼坐标、二阶非线性项和头部姿态特征，并通过正则化降低过拟合。

## 快速开始

### 环境要求

- Node.js 18 或更高版本
- Rust stable toolchain
- Tauri 2 对应的系统依赖
- 可用的摄像头

macOS 用户需要安装 Xcode Command Line Tools：

```bash
xcode-select --install
```

### 安装与运行

```bash
git clone https://github.com/syn2203/gaze-cursor.git
cd gaze-cursor
npm install
npm start
```

首次点击“启动追踪”时，系统会请求摄像头权限。macOS 如果曾拒绝授权，请前往“系统设置 → 隐私与安全性 → 相机”重新开启。

## 九点校准

1. 将脸部保持在画面中央，距离摄像头约 45–70 cm。
2. 点击“开始九点校准”。
3. 保持头部自然稳定，只移动眼睛注视当前目标点。
4. 页面会显示当前点编号和实时采样百分比。
5. 当前点变成绿色勾选后，再跟随下一个目标点。
6. 完成 9 个点后，确认校准质量、稳定样本数和拟合误差。
7. 只有出现“校准成功”并点击“开始使用”后，本次校准才算完成。

如果检测到眨眼或移动，采样会暂停或自动重试当前点，不需要手动点击。

## 开发

```bash
# 同步 MediaPipe JavaScript/WASM 运行时
npm run sync:mediapipe

# JavaScript 语法检查 + Rust 检查
npm run check

# 算法测试 + Rust 测试
npm test

# 构建桌面安装包
npm run build
```

### 项目结构

```text
gaze-cursor/
├── web/
│   ├── index.html                 # 应用界面与校准流程
│   ├── main.js                    # 摄像头、推理和交互状态
│   ├── gaze-math.js               # 特征提取、校准与滤波算法
│   ├── models/                    # 本地 Face Landmarker 模型
│   └── styles.css
├── src-tauri/                     # Tauri 原生应用壳层与权限配置
├── scripts/sync-mediapipe.mjs     # 同步 MediaPipe Web 运行时
└── test/gaze-math.test.mjs        # 核心算法测试
```

## 平台状态

| 平台 | 状态 | 说明 |
| --- | --- | --- |
| macOS | 已验证 | 已配置摄像头用途说明和 entitlement |
| Windows | 待验证 | 依赖系统 WebView2 摄像头支持 |
| Linux | 待验证 | 依赖 WebKitGTK 和系统摄像头权限配置 |

欢迎提交其他平台的测试结果和修复。

## 隐私

GazeCursor 的设计原则是本地优先：

- 摄像头帧只在应用内存中处理
- 不录制或写入视频文件
- 不上传面部、虹膜或注视数据
- MediaPipe 模型和 WASM 运行时随应用本地提供
- 校准参数只保存在本机 WebView 的 `localStorage`

## 已知局限

普通 RGB 摄像头只能提供近似注视位置，不能替代专业红外眼动仪。以下情况会降低精度：

- 强逆光或面部照明不均匀
- 眼镜镜片反光
- 摄像头分辨率或帧率过低
- 校准后大幅改变坐姿、屏幕距离或摄像头位置
- 大角度侧脸或频繁移动头部

当前注视光标仅作用于 GazeCursor 应用窗口，不会控制系统鼠标。

## Roadmap

- [ ] 校准后的独立精度验证流程
- [ ] 多显示器与全屏坐标映射
- [ ] 眨眼确认和停留点击
- [ ] 系统级鼠标控制与无障碍权限引导
- [ ] Windows 与 Linux 安装包验证
- [ ] 可导出的匿名调试指标

## 贡献

欢迎 Issue 和 Pull Request。提交代码前请确保：

```bash
npm run check
npm test
```

修复追踪或校准问题时，请描述摄像头型号、系统版本、光照条件以及可复现步骤，但不要上传包含个人面部的原始视频。

## License

GazeCursor 的源代码使用 [MIT License](LICENSE)。MediaPipe 运行时和模型保留其各自的上游许可，详情见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

## 致谢

- [MediaPipe](https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker) 提供实时人脸关键点能力
- [Tauri](https://tauri.app/) 提供跨平台桌面应用运行时
