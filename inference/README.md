# UG-SSM 推理最小工程

本工程用于机器学习拓展作业的 GPU 前向验证，加载已训练的分割模型生成预测。

## 资产

- `weights/isic_best_dice.pt`：PAD-UFES-20 预训练后，在 ISIC 2017 下游微调的最佳验证 Dice 权重。
- `weights/busi_best_dice.pt`：BUS-BRA 预训练后，在 BUSI 下游微调的最佳验证 Dice 权重。
- `samples/` 包含 ISIC 与 BUSI 各 10 张图片及对应 GT，用于作业演示与核查。

## 远程 Linux 运行

项目预期位于 `/root/autodl-tmp/UGSSM_Inference`，独立 Conda 环境位于项目内 `env/`。

```bash
bash setup_remote.sh
bash run_inference.sh
```

`mamba-ssm 2.2.4` 使用官方预编译 wheel，不启用源码强制编译。若服务器无法解析 GitHub，可先在本机下载对应 wheel，再放到项目根目录；文件名必须与 `setup_remote.sh` 中一致，脚本会校验 SHA256 后离线安装。

## 本次真实前向验收

- 设备：NVIDIA GeForce RTX 3060 12 GB；PyTorch 2.2.2+cu121；CUDA 12.1；FP32。
- 两套下游权重均通过 SHA256 校验，并严格加载 222 个完整模型张量。
- ISIC 与 BUSI 各 10 张均成功输出，所有概率值有限，所有掩码均有非空前景。
- 本批次逐图前向均值：ISIC 34.56 ms，BUSI 26.61 ms；两批次 PyTorch 峰值已分配显存均约 197.01 MiB。
- 上述耗时包含每张图的首轮执行，作为该批次逐图前向参考值。

结果写入 `outputs/isic` 和 `outputs/busi`，包括：

- `original/`：模型实际使用的 256×256 RGB 输入；
- `probability/`：8 位概率可视化；
- `probability_npy/`：FP32 概率数据；
- `masks/`：阈值 0.5 的二值掩码；
- `overlay/`：红色透明叠加图；
- `summary.json`：严格加载、SHA256、GPU、耗时、显存和逐图统计。

预处理与原验证一致：RGB、双线性缩放至 256×256、ToTensor、对 C/H/W 联合减均值、不除标准差。模型使用 FP32 `eval/no_grad`，输出 raw logits 后经 Sigmoid 和 0.5 阈值生成掩码。

注意：模型权重体积较大，通过 GitHub Releases 分发，不直接提交到 Git 代码历史。
