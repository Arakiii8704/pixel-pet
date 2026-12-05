# pixel-pet

**给 Claude Code 养一只桌宠。** 一只橙色的像素小人趴在输入框上沿，Claude 想事、干活、完成、出错，它都跟着演；你还能摸它、拖它、把它甩晕。

![pixel-pet 的几种状态：待机、思考、敲键盘、改文件、完成、出错、睡觉](assets/pet.svg)

它会跟着会话一起动：

- Claude 思考时，它歪着头冒小点点；跑工具时敲键盘或掏出笔记本，改文件时抡锤子
- 一轮做完蹦跳撒星星，出错了掉眼泪，闲久了就睡觉
- 你在输入框打字时，它低头看着你
- 点它是摸摸头，连点四下会转晕；可以拖着它到处走，松手会弹回来

输入 `/pet` 可以让它去休息，再输一次叫它回来。

在 Claude Code 桌面 App 的 Code 标签页，以及终端的全屏布局里显示。

## 安装

在终端里的 Claude Code 输入：

```
/plugin install pixel-pet --marketplace Arakiii8704/pixel-pet
```

提示 `Add marketplace?` 时输入 `y`，然后按回车选默认范围。

或者在命令行里：

```
claude plugin install pixel-pet --marketplace Arakiii8704/pixel-pet
```

在桌面 App 里：点输入框旁的 +，选 Plugins，用 Add marketplace 添加 `Arakiii8704/pixel-pet`，再点 Add plugin。

## 许可

MIT
