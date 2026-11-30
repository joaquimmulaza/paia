"""Gera os ícones da PWA a partir do logótipo aprovado (spec §14).

Recorta só o elemento gráfico (sem a palavra PAIÁ, decisão de 2026-11-25),
transforma o fundo branco em transparência sem mexer na arte e assenta a marca
sobre o fundo `paper` (#F7F4EE).

Uso (precisa de Python 3 com Pillow):
    python3 scripts/pwa-icons.py

Escreve em public/icons/ e em design/paia-mark.png (a marca recortada e
transparente, para reutilizar).
"""

from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "Orange Community Mark and PAIÁ Logo.png"
OUT = ROOT / "public" / "icons"
PAPER = (0xF7, 0xF4, 0xEE)

# Caixa do elemento gráfico no PNG de 1774 x 887 (medida: o laranja vai de
# x 128 a 593 e de y 219 a 647; a palavra começa em x 655). Folga de 6 px.
MARK_BOX = (122, 213, 600, 654)


def cut_mark() -> Image.Image:
    """Devolve a marca em RGBA, com o branco do fundo tornado transparente."""
    rgb = Image.open(SOURCE).convert("RGB").crop(MARK_BOX)
    out = Image.new("RGBA", rgb.size)
    src, dst = rgb.load(), out.load()
    for y in range(rgb.height):
        for x in range(rgb.width):
            r, g, b = src[x, y]
            # «Cor para alfa» contra o branco: o canal mais escuro diz quanto
            # da cor da marca está no pixel. Ruído quase branco fica a zero.
            alpha = (255 - min(r, g, b)) / 255
            if alpha < 0.04:
                dst[x, y] = (0, 0, 0, 0)
                continue
            # Tira o branco misturado para recuperar a cor original da arte.
            un = [round(min(255, max(0, (c - 255 * (1 - alpha)) / alpha))) for c in (r, g, b)]
            dst[x, y] = (*un, round(alpha * 255))
    return out.crop(out.getbbox())


def place(mark: Image.Image, size: int, margin: float, background) -> Image.Image:
    """Centra a marca num quadrado de `size` px com `margin` (fração) de cada lado."""
    inner = round(size * (1 - 2 * margin))
    scale = inner / max(mark.size)
    w, h = round(mark.width * scale), round(mark.height * scale)
    # Redimensionar com alfa pré-multiplicado evita orlas escuras nas curvas.
    small = mark.convert("RGBa").resize((w, h), Image.LANCZOS).convert("RGBA")
    canvas = Image.new("RGBA", (size, size), (*background, 255) if background else (0, 0, 0, 0))
    canvas.alpha_composite(small, ((size - w) // 2, (size - h) // 2))
    return canvas.convert("RGB") if background else canvas


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    mark = cut_mark()
    mark.save(ROOT / "design" / "paia-mark.png", optimize=True)

    icons = {
        # (tamanho, margem por lado, fundo)
        "icon-192.png": (192, 0.10, PAPER),
        "icon-512.png": (512, 0.10, PAPER),
        # Maskable: 20 % de margem, a marca fica dentro da zona segura (círculo de 80 %).
        "icon-maskable-512.png": (512, 0.20, PAPER),
        # O iOS arredonda os cantos; um pouco mais de margem do que o «any».
        "apple-touch-icon-180.png": (180, 0.14, PAPER),
        # Separador do navegador: transparente, quase sem margem para ler a 16-32 px.
        "favicon-32.png": (32, 0.03, None),
    }
    for name, (size, margin, background) in icons.items():
        place(mark, size, margin, background).save(OUT / name, optimize=True)
        print(f"public/icons/{name}")


if __name__ == "__main__":
    main()
