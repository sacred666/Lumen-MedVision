"""复用不变Encoder；恢复历史VSS/PatchExpand/输入侧加法skip的二值分割网络。"""

from contextlib import ExitStack

import torch
from torch import nn

from models.vmunet_encoder import VMUNetEncoder, VSSBlock


def encode_with_input_skips(encoder, image):
    """临时pre-hooks抓取stage输入；原Encoder.forward及state_dict布局均不变。"""
    skips = []
    with ExitStack() as stack:
        for layer in encoder.layers:
            handle = layer.register_forward_pre_hook(lambda module, args: skips.append(args[0]))
            stack.callback(handle.remove)
        output = encoder(image)
    if len(skips) != 4:
        raise RuntimeError("需要四个stage输入skip")
    return output, skips


def spatial_expand(x, linear, norm, scale):
    batch, height, width, _ = x.shape
    expanded = linear(x)
    channels = expanded.shape[-1] // (scale * scale)
    expanded = expanded.reshape(batch, height, width, scale, scale, channels)
    expanded = expanded.permute(0, 1, 3, 2, 4, 5).reshape(
        batch, height * scale, width * scale, channels
    )
    return norm(expanded)


class PatchExpand2D(nn.Module):
    """历史dim表示输出C；输入2C，经Linear+2×2空间重排输出C。"""
    def __init__(self, dim):
        super().__init__()
        self.expand = nn.Linear(2 * dim, 4 * dim, bias=False)
        self.norm = nn.LayerNorm(dim)

    def forward(self, x):
        return spatial_expand(x, self.expand, self.norm, 2)


class VSSDecoderStage(nn.Module):
    def __init__(self, dim, depth, drop_paths, upsample):
        super().__init__()
        self.upsample = PatchExpand2D(dim) if upsample else None
        self.blocks = nn.ModuleList([
            VSSBlock(dim, d_state=16, drop_path=drop_paths[i]) for i in range(depth)
        ])

    def forward(self, x):
        if self.upsample is not None:
            x = self.upsample(x)
        for block in self.blocks:
            x = block(x)
        return x


class VMUNetSegmentationDecoder(nn.Module):
    """历史配置depths_decoder2221、dims768/384/192/96；只随机初始化。"""
    def __init__(self):
        super().__init__()
        dims, depths = (768, 384, 192, 96), (2, 2, 2, 1)
        dpr = torch.linspace(0, 0.2, sum(depths)).tolist()[::-1]
        self.layers_up = nn.ModuleList()
        offset = 0
        for i, (dim, depth) in enumerate(zip(dims, depths)):
            self.layers_up.append(VSSDecoderStage(dim, depth, dpr[offset:offset + depth], i > 0))
            offset += depth
        self.apply(VMUNetEncoder._init_weights)

    def forward(self, bottleneck, skips):
        x = bottleneck.permute(0, 2, 3, 1)
        for i, stage in enumerate(self.layers_up):
            if i:
                skip = skips[-i]
                if x.shape != skip.shape:
                    raise ValueError(f"历史输入侧skip shape不符：{x.shape} / {skip.shape}")
                x = x + skip  # 历史：先相加，再进入upsample+VSS阶段。
            x = stage(x)
        return x


class SegmentationHead(nn.Module):
    def __init__(self):
        super().__init__()
        self.expand = nn.Linear(96, 4 * 96, bias=False)
        self.norm = nn.LayerNorm(24)
        self.final_conv = nn.Conv2d(24, 1, kernel_size=1)
        self.apply(VMUNetEncoder._init_weights)

    def forward(self, x):
        x = spatial_expand(x, self.expand, self.norm, 4)
        return self.final_conv(x.permute(0, 3, 1, 2).contiguous())


class VMUNetSegmentation(nn.Module):
    """Encoder only预训练；没有Teacher/重构Decoder，forward返回raw logits。"""
    def __init__(self):
        super().__init__()
        self.encoder = VMUNetEncoder()
        self.decoder = VMUNetSegmentationDecoder()
        self.head = SegmentationHead()

    def forward(self, image):
        encoded, skips = encode_with_input_skips(self.encoder, image)
        return self.head(self.decoder(encoded["bottleneck"], skips))
