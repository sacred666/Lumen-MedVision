"""单分支 VM-UNet Encoder：PatchEmbed、四阶段 VSS 和 SS2D。

方法依据：毕业论文第三章3.3.1及图3-3；实现参考历史 vmamba.py 的
encoder / forward_corev0，不导入历史工程、不加载 checkpoint。
depths=(2,2,2,2)、dims=(96,192,384,768)、embedding patch=4、DropPath=.2：
该结构值不是毕业论文明确给出的参数，属于本次复现补充结构设定。
d_state=16、expand=2、depthwise conv=3及初始化细节沿用历史基础实现，
也不作为毕业论文明示参数。embedding patch 与后续 masking patch 无关。

内部布局为 BHWC；返回的四阶段特征均为 BCHW，取自 blocks 后、downsample 前。
仅调用当前 mamba-ssm 的真实 selective_scan_fn，没有 CPU scan 替代路径。
"""

import math

import torch
from torch import nn
from torch.nn import functional as F
from mamba_ssm.ops.selective_scan_interface import selective_scan_fn
from timm.models.layers import DropPath, trunc_normal_


class PatchEmbed2D(nn.Module):
    """用步幅等于 patch 大小的卷积将 BCHW 图像变为 BHWC token。"""

    def __init__(self, patch_size=4, input_channels=3, embed_dim=96):
        super().__init__()
        self.proj = nn.Conv2d(
            input_channels, embed_dim, kernel_size=patch_size, stride=patch_size
        )
        self.norm = nn.LayerNorm(embed_dim)

    def forward(self, x):
        return self.norm(self.proj(x).permute(0, 2, 3, 1))


class PatchMerging2D(nn.Module):
    """合并相邻2×2 token：空间减半，通道由 C 变为 2C。"""

    def __init__(self, dim):
        super().__init__()
        self.norm = nn.LayerNorm(4 * dim)
        self.reduction = nn.Linear(4 * dim, 2 * dim, bias=False)

    def forward(self, x):
        if x.shape[1] % 2 or x.shape[2] % 2:
            raise ValueError("PatchMerging2D 要求偶数高宽，不静默裁掉边界 token")
        # 保留历史代码的邻域排列；通道拼接顺序影响 reduction 的含义。
        x0 = x[:, 0::2, 0::2, :]
        x1 = x[:, 1::2, 0::2, :]
        x2 = x[:, 0::2, 1::2, :]
        x3 = x[:, 1::2, 1::2, :]
        return self.reduction(self.norm(torch.cat((x0, x1, x2, x3), dim=-1)))


class SS2D(nn.Module):
    """四方向 selective scan + scan 外门控，输入和输出均为 BHWC。"""

    def __init__(self, d_model, d_state=16):
        super().__init__()
        self.d_model = d_model
        self.d_state = d_state
        self.d_inner = 2 * d_model
        self.dt_rank = math.ceil(d_model / 16)
        self.in_proj = nn.Linear(d_model, 2 * self.d_inner, bias=False)
        self.conv2d = nn.Conv2d(
            self.d_inner, self.d_inner, kernel_size=3, padding=1,
            groups=self.d_inner, bias=True,
        )
        self.act = nn.SiLU()

        # 四个方向各自投影出 delta、B、C；stack 后保留独立的方向参数。
        x_projs = [
            nn.Linear(self.d_inner, self.dt_rank + 2 * d_state, bias=False)
            for _ in range(4)
        ]
        self.x_proj_weight = nn.Parameter(torch.stack([p.weight for p in x_projs]))
        dt_projs = [self._make_dt_proj(self.dt_rank, self.d_inner) for _ in range(4)]
        self.dt_projs_weight = nn.Parameter(torch.stack([p.weight for p in dt_projs]))
        self.dt_projs_bias = nn.Parameter(torch.stack([p.bias for p in dt_projs]))
        self.dt_projs_bias._no_reinit = True

        # 连续状态转移 A 为负；scan 中使用 -exp(A_logs)，不是直接使用 A_logs。
        a_log = torch.arange(1, d_state + 1, dtype=torch.float32).log()
        self.A_logs = nn.Parameter(a_log.repeat(4 * self.d_inner, 1))
        self.Ds = nn.Parameter(torch.ones(4 * self.d_inner, dtype=torch.float32))
        self.A_logs._no_weight_decay = True
        self.Ds._no_weight_decay = True
        self.out_norm = nn.LayerNorm(self.d_inner)
        self.out_proj = nn.Linear(self.d_inner, d_model, bias=False)

    @staticmethod
    def _make_dt_proj(dt_rank, d_inner):
        """保留历史 delta 投影的特殊初始化，不被通用 Linear 初始化覆盖。"""
        proj = nn.Linear(dt_rank, d_inner, bias=True)
        bound = dt_rank ** -0.5
        nn.init.uniform_(proj.weight, -bound, bound)
        dt = torch.exp(
            torch.rand(d_inner) * (math.log(0.1) - math.log(0.001))
            + math.log(0.001)
        ).clamp(min=1e-4)
        inverse_softplus = dt + torch.log(-torch.expm1(-dt))
        with torch.no_grad():
            proj.bias.copy_(inverse_softplus)
        return proj

    def forward_core(self, x):
        """BCHW -> 行/列正反向扫描 -> 恢复共同的行优先坐标并求和。"""
        batch, channels, height, width = x.shape
        length = height * width
        row_column = torch.stack(
            (x.reshape(batch, channels, length),
             x.transpose(2, 3).contiguous().reshape(batch, channels, length)),
            dim=1,
        )
        xs = torch.cat((row_column, torch.flip(row_column, dims=(-1,))), dim=1)
        projected = torch.einsum("bkdl,kcd->bkcl", xs, self.x_proj_weight)
        dts, bs, cs = torch.split(
            projected, (self.dt_rank, self.d_state, self.d_state), dim=2
        )
        dts = torch.einsum("bkrl,kdr->bkdl", dts, self.dt_projs_weight)

        # mamba-ssm 2.2.4 与历史 forward_corev0 的调用签名直接兼容。
        # grouped B/C 为 [B,4,N,L]；scan 内对 delta 做 softplus 并加一次 bias。
        # z=None：图3-3的门控在 scan 外完成，避免重复门控。
        scanned = selective_scan_fn(
            xs.float().reshape(batch, 4 * channels, length),
            dts.float().reshape(batch, 4 * channels, length),
            -torch.exp(self.A_logs.float()),
            bs.float(), cs.float(), self.Ds.float(),
            z=None, delta_bias=self.dt_projs_bias.float().reshape(-1),
            delta_softplus=True, return_last_state=False,
        ).reshape(batch, 4, channels, length)

        reversed_scans = torch.flip(scanned[:, 2:4], dims=(-1,))
        column = scanned[:, 1].reshape(batch, channels, width, height)
        column = column.transpose(2, 3).contiguous().reshape(batch, channels, length)
        reverse_column = reversed_scans[:, 1].reshape(batch, channels, width, height)
        reverse_column = reverse_column.transpose(2, 3).contiguous().reshape(
            batch, channels, length
        )
        return scanned[:, 0] + reversed_scans[:, 0] + column + reverse_column

    def forward(self, x):
        batch, height, width, _ = x.shape
        content, gate = self.in_proj(x).chunk(2, dim=-1)
        content = self.act(self.conv2d(content.permute(0, 3, 1, 2).contiguous()))
        y = self.forward_core(content).transpose(1, 2).contiguous().reshape(
            batch, height, width, self.d_inner
        )
        y = self.out_norm(y) * F.silu(gate)
        return self.out_proj(y)


class VSSBlock(nn.Module):
    """Pre-LayerNorm、SS2D、DropPath 和残差；没有额外 MLP 分支。"""

    def __init__(self, dim, d_state=16, drop_path=0.0):
        super().__init__()
        self.ln_1 = nn.LayerNorm(dim)
        self.self_attention = SS2D(dim, d_state=d_state)
        self.drop_path = DropPath(drop_path) if drop_path > 0.0 else nn.Identity()

    def forward(self, x):
        return x + self.drop_path(self.self_attention(self.ln_1(x)))


class VSSLayer(nn.Module):
    """一个 stage：先运行所有 VSSBlock，再进行可选的下采样。"""

    def __init__(self, dim, depth, drop_paths, d_state=16, downsample=False):
        super().__init__()
        self.blocks = nn.ModuleList([
            VSSBlock(dim, d_state=d_state, drop_path=drop_paths[index])
            for index in range(depth)
        ])
        self.downsample = PatchMerging2D(dim) if downsample else None

    def forward(self, x):
        for block in self.blocks:
            x = block(x)
        feature = x
        next_input = self.downsample(x) if self.downsample is not None else x
        return feature, next_input


class VMUNetEncoder(nn.Module):
    """四阶段 Encoder，返回 {features: 四个 BCHW Tensor, bottleneck: stage4}。"""

    def __init__(
        self, input_channels=3, patch_size=4, depths=(2, 2, 2, 2),
        dims=(96, 192, 384, 768), drop_path_rate=0.2, d_state=16,
    ):
        super().__init__()
        # 该结构值不是毕业论文明确给出的参数，属于本次复现补充结构设定。
        self.input_channels = input_channels
        self.patch_size = patch_size
        self.depths = tuple(depths)
        self.dims = tuple(dims)
        self.drop_path_rate = drop_path_rate
        self.d_state = d_state
        if len(self.depths) != 4 or len(self.dims) != 4:
            raise ValueError("本轮 Encoder 要求四个 stage")
        if any(depth < 1 for depth in self.depths):
            raise ValueError("各 stage depth 必须为正整数")
        if any(dim < 1 for dim in self.dims) or any(
            self.dims[i + 1] != 2 * self.dims[i] for i in range(3)
        ):
            raise ValueError("PatchMerging2D 要求每个后续 stage 通道数翻倍")
        if patch_size < 1 or input_channels < 1 or d_state < 1:
            raise ValueError("patch_size、input_channels 和 d_state 必须为正整数")
        if not 0.0 <= drop_path_rate < 1.0:
            raise ValueError("drop_path_rate 必须位于 [0,1)")

        self.patch_embed = PatchEmbed2D(patch_size, input_channels, self.dims[0])
        drop_paths = torch.linspace(0, drop_path_rate, sum(self.depths)).tolist()
        self.layers = nn.ModuleList()
        offset = 0
        for index, (dim, depth) in enumerate(zip(self.dims, self.depths)):
            self.layers.append(VSSLayer(
                dim, depth, drop_paths[offset:offset + depth], d_state=d_state,
                downsample=index < 3,
            ))
            offset += depth
        self.apply(self._init_weights)

    @staticmethod
    def _init_weights(module):
        # stacked x_proj/dt 参数不是 nn.Linear 子模块；特殊初始化因此保持不变。
        # Conv2d 也沿用模块默认初始化；与历史 VSSM 的通用初始化范围一致。
        if isinstance(module, nn.Linear):
            trunc_normal_(module.weight, std=0.02)
            if module.bias is not None:
                nn.init.zeros_(module.bias)
        elif isinstance(module, nn.LayerNorm):
            nn.init.ones_(module.weight)
            nn.init.zeros_(module.bias)

    def forward(self, x):
        if x.ndim != 4 or x.shape[1] != self.input_channels:
            raise ValueError(f"输入必须为 [B,{self.input_channels},H,W]，实际 {tuple(x.shape)}")
        spatial_multiple = self.patch_size * 2 ** (len(self.layers) - 1)
        if any(size <= 0 or size % spatial_multiple for size in x.shape[-2:]):
            raise ValueError(f"输入高宽必须是 {spatial_multiple} 的正整数倍，避免静默裁边")
        x = self.patch_embed(x)
        features = []
        for layer in self.layers:
            feature, x = layer(x)
            # 与历史 skip_list 保存 stage 输入的时机不同：本接口保存 stage 输出。
            features.append(feature.permute(0, 3, 1, 2).contiguous())
        return {"features": features, "bottleneck": features[-1]}
