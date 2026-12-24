"""Trains the spot finder in the MedFusion AI section and writes ../spot-weights.json.
   Needs PyTorch and Node. The scans come from phantom.mjs, so training and web page use the same generator.
   Run:  python src/spot/train.py      (a few minutes on a laptop CPU)"""
import json, math, subprocess, pathlib, tempfile, numpy as np, torch, torch.nn as nn, torch.nn.functional as F
here = pathlib.Path(__file__).parent; N = 96; torch.manual_seed(0)

def scans(count, seed):
    out = pathlib.Path(tempfile.mkdtemp()) / "d.bin"
    subprocess.run(["node", str(here / "make-scans.mjs"), str(count), str(seed), str(out)], check=True)
    a = np.fromfile(out, np.float32).reshape(count, N * N + 4)
    return torch.tensor(a[:, 4:]).view(-1, 1, N, N), torch.tensor(a[:, :4])          # image; has spot, x, y, noise

def target(m):                                                                        # a soft dot at the spot
    g = torch.arange(N) + .5; yy, xx = torch.meshgrid(g, g, indexing="ij")
    return (m[:, 0, None, None] * torch.exp(-((xx - m[:, 1, None, None]) ** 2 + (yy - m[:, 2, None, None]) ** 2) / (2 * 1.8 ** 2))).unsqueeze(1)

class Net(nn.Module):
    def __init__(s, c=12):
        super().__init__(); s.l = nn.ModuleList([nn.Conv2d(1, c, 5, padding=2), nn.Conv2d(c, c, 3, padding=2, dilation=2), nn.Conv2d(c, c, 3, padding=3, dilation=3), nn.Conv2d(c, 1, 3, padding=1)])
        nn.init.constant_(s.l[-1].bias, -4.)
    def forward(s, x):
        x = (x - .3) * 4
        for l in s.l[:-1]: x = F.relu(l(x))
        return s.l[-1](x)

def judge(net, x, m, cut):
    with torch.no_grad(): p = torch.cat([torch.sigmoid(net(b)) for b in x.split(256)]).view(len(x), -1)
    v, i = p.max(1); px, py = i % N + .5, i // N + .5
    near = ((px - m[:, 1]) ** 2 + (py - m[:, 2]) ** 2).sqrt() < 5; has = m[:, 0] > 0
    return ((v > cut) & near)[has].float().mean().item(), (v <= cut)[~has].float().mean().item()

if __name__ == "__main__":
    X, M = scans(9000, 1); Xv, Mv = scans(2000, 2); Xt, Mt = scans(4000, 3); Y = target(M)
    net = Net(); E, B = 14, 32; opt = torch.optim.Adam(net.parameters(), 3e-3); steps = E * len(X) // B; k = 0
    for e in range(E):
        for i in torch.randperm(len(X)).split(B):
            for g in opt.param_groups: g["lr"] = 3e-3 * .5 * (1 + math.cos(math.pi * min(1, k / steps)))
            y = Y[i]; loss = (F.binary_cross_entropy_with_logits(net(X[i]), y, reduction="none") * (1 + 30 * y)).mean()
            opt.zero_grad(); loss.backward(); opt.step(); k += 1
        print(e, round(loss.item(), 5), [round(v, 3) for v in judge(net, Xv, Mv, .5)], flush=True)
    cut = max((c / 100 for c in range(20, 96, 2)), key=lambda c: sum(judge(net, Xv, Mv, c)))          # chosen on the validation scans
    found, clear = judge(net, Xt, Mt, cut); n = sum(p.numel() for p in net.parameters())
    print(f"{n} weights, cut {cut}: finds {found:.1%} of spots, clears {clear:.1%} of empty scans")
    for lo, hi in ((.0, .10), (.10, .16), (.16, .22), (.22, .3)):
        s = (Mt[:, 3] >= lo) & (Mt[:, 3] < hi); print(lo, hi, [round(v, 3) for v in judge(net, Xt[s], Mt[s], cut)])
    r = lambda t: [round(v, 4) for v in t.flatten().tolist()]
    json.dump({"cut": cut, "found": round(found, 3), "clear": round(clear, 3), "layers": [{"in": l.in_channels, "out": l.out_channels, "k": l.kernel_size[0], "dil": l.dilation[0], "w": r(l.weight), "b": r(l.bias)} for l in net.l]}, open(here / "../spot-weights.json", "w"), separators=(",", ":"))
