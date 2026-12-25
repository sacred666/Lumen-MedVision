# UG-SSM 真实前向推理验收记录

日期：2026-11-28  
远程项目：`/root/autodl-tmp/UGSSM_Inference`  
本地工程位于项目的 `inference/` 目录。

## 1. 验收结论

**PASS：未重新训练，直接复用两套既有下游分割权重，在 RTX 3060 上完成 ISIC 与 BUSI 共 20 张医学图像的真实 CUDA FP32 前向推理。**

两套权重均通过 SHA256 校验，均严格加载 222 个完整模型张量。所有输出形状均为 1×1×256×256，概率值均为有限数，20 张二值掩码均包含非空前景。结果包已下载到本地，压缩包 SHA256 与远程一致。

## 2. 工程核查

- GPU：NVIDIA GeForce RTX 3060，12 GB。
- Python：3.10；独立 Conda 环境位于项目内 `env/`。
- PyTorch：2.2.2+cu121；torchvision：0.17.2；CUDA runtime：12.1。
- timm：0.4.12；mamba-ssm：2.2.4；numpy：1.24.4。
- mamba-ssm 使用与 CPython 3.10、Torch 2.2、CUDA 12、cxx11abiFALSE 匹配的官方预编译 wheel。
- 不使用 `causal-conv1d`；不启用已被实测证明会失败的 `MAMBA_FORCE_BUILD=TRUE` 源码编译路线。
- 预处理保持原验证口径：RGB、双线性缩放至 256×256、ToTensor、对 C/H/W 联合减均值、不除标准差。
- 推理采用 `eval()`、`no_grad()`、FP32、Sigmoid 和 0.5 阈值。

## 3. 权重一致性

- ISIC：`isic_best_dice.pt`  
  SHA256：`60af38437a5dfe88c1d6e83da40b5b6e8d69270a28a505ce74782a00fe1a7f82`
- BUSI：`busi_best_dice.pt`  
  SHA256：`c516b1c9d3f463532dc3657a528bf86505c7bc8c63504ba9a8b8dd7036a06f0a`

本次使用的是经自监督预训练初始化、再在下游数据集微调的完整分割权重，不是单独的预训练 Encoder。

## 4. 推理结果

| 任务 | 成功图片数 | 本批次逐图前向均值 | PyTorch 峰值已分配显存 | 单图前景像素范围 |
|---|---:|---:|---:|---:|
| ISIC | 10/10 | 34.56 ms | 197.01 MiB | 2354–34981 |
| BUSI | 10/10 | 26.61 ms | 197.01 MiB | 1022–14015 |

耗时包含每张图的首轮执行，不等同于经过预热和重复采样的严格性能基准。以上统计只证明本批次推理可运行，不是测试集精度结果，也不替代原验证集 Dice/IoU。

每张图片保存五类结果：模型实际输入、8 位概率可视化、FP32 `.npy` 概率、二值掩码和红色透明叠加图；另保存 `summary.json` 记录权重哈希、设备、逐图耗时和统计。

## 5. 本地结果与复现

- 本地结果：`inference/results/outputs/isic` 与 `inference/results/outputs/busi`
- 完整日志：`inference/results/inference_run.log`
- 结果包 SHA256：`3c33cde74075255bc4e94681fc6558df7641341d1b3c5169a8aa5c7bfc6dcb4a`

```bash
bash setup_remote.sh
bash run_inference.sh
```

如服务器无法访问 GitHub，需先在本机下载 `setup_remote.sh` 指定的官方 mamba-ssm wheel，上传到项目根目录后再执行安装脚本；脚本会校验 wheel 哈希。

本系统仅用于教学科研演示，不用于临床诊断。
