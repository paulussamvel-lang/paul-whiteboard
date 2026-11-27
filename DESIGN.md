---
name: Paul 画板
description: 常用工具随手可用的本地个人画板
colors:
  primary: "#286d5c"
  primary-hover: "#205747"
  primary-soft: "#e3efea"
  surface: "#ffffff"
  shell: "#f5f7f8"
  ink: "#263732"
  muted: "#65716d"
  line: "#e1e6e5"
  focus: "#4d9785"
typography:
  title:
    fontFamily: '-apple-system, BlinkMacSystemFont, "PingFang SC", "Noto Sans SC", sans-serif'
    fontSize: "17px"
    fontWeight: 600
  body:
    fontFamily: '-apple-system, BlinkMacSystemFont, "PingFang SC", "Noto Sans SC", sans-serif'
    fontSize: "14px"
    fontWeight: 400
  note:
    fontFamily: '-apple-system, BlinkMacSystemFont, "PingFang SC", "Noto Sans SC", sans-serif'
    fontSize: "15px"
    lineHeight: 1.95
rounded:
  input: "6px"
  button: "7px"
  row: "8px"
  drawer: "12px"
spacing:
  small: "8px"
  medium: "16px"
  large: "24px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "#ffffff"
    rounded: "{rounded.button}"
    padding: "8px 14px"
    height: "37px"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.button}"
    padding: "7px 12px"
---

## Overview

**Creative North Star: "个人研究手册的索引"**

白色画布是主工作区，冷灰侧栏负责查找。界面用稳定位置和熟悉控件支持连续记录，文字笔记和知识库归档伴随画板，而不是另一个工作流。

## Colors

墨绿色用于主要动作、选中和成功状态；冷灰用于工具区和边界。正文使用深墨色，次要信息使用 `muted`。便签黄色填充与深色正文分开设置。深色模式由 `.dark` 定义独立表面与文本 token，不反转画布图片。

## Typography

界面使用系统中文无衬线字体。14px 为通用控件基准，画板标题17px/600，抽屉标题21px，文字笔记15px、行高1.95；12px用于次要说明。绘图内文字由 Excalidraw 负责，字体资源本地托管。

## Layout

桌面左栏264px，右笔记栏292px，顶栏70px，底栏34px；中心画布填满剩余空间。1250px以下收紧侧栏和控件。900px以下左栏可浮出，600px以下右栏浮出并简化按钮文字。1800px以上适度增加两侧宽度。原生窗口最小780×560，窄屏网页另外适配。

## Elevation & Depth

常驻区域用细边界分隔。抽屉使用 `0 14px 40px #20352d1f`，快捷工具使用 `0 3px 16px #243a291c`，仅为浮层表达层级。

## Shapes

输入框6px、按钮7px、列表8px、抽屉12px圆角。图标采用一致线宽的 Lucide；绘图工具保留引擎原有几何图标和操作习惯。

## Components

主按钮填绿，次按钮白底细边，图标按钮无常驻底色。选中画板行使用白底与细绿灰边，导航选中使用浅绿底。输入焦点使用2px轮廓，按钮可见焦点使用3px轮廓。错误提示提供重试和备份动作；归档成功提示提供 Obsidian 入口。

## Do's and Don'ts

- Do 优先让画布保持可见，并允许收起两侧面板。
- Do 保留明确的保存、错误、归档反馈和图标按钮名称。
- Don't 给工作界面增加装饰性进场动画或额外色彩系统。
