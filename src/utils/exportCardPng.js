// High-DPI HTML5 Canvas Card Exporter supporting all 16 Rarity Borders
import { RARITIES } from '../data/cardTypes';
import { resolveCardBorderConfig } from '../data/aestheticPresets';
import { photoCache } from '../services/photoCache';

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export async function exportCardAsPng(card, resolvePhotoUrl = null) {
  const W = 900;
  const H = 1260;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  const borderCfg = resolveCardBorderConfig(card);
  const rarityCfg = RARITIES[borderCfg.rarity] || RARITIES.holo;

  const borderGrad = ctx.createLinearGradient(0, 0, W, H);
  if (borderCfg.rarity === 'gold') {
    if (borderCfg.id === 'm_black_gold') {
      borderGrad.addColorStop(0, '#09090b');
      borderGrad.addColorStop(0.35, '#fde047');
      borderGrad.addColorStop(0.68, '#18181b');
      borderGrad.addColorStop(1, '#f59e0b');
    } else if (borderCfg.id === 'm_rose_tiara') {
      borderGrad.addColorStop(0, '#ffe4e6');
      borderGrad.addColorStop(0.35, '#fb7185');
      borderGrad.addColorStop(0.68, '#fde047');
      borderGrad.addColorStop(1, '#f43f5e');
    } else {
      borderGrad.addColorStop(0, '#fef08a');
      borderGrad.addColorStop(0.35, '#d97706');
      borderGrad.addColorStop(0.68, '#fffbeb');
      borderGrad.addColorStop(1, '#b45309');
    }
  } else if (borderCfg.rarity === 'sir') {
    borderGrad.addColorStop(0, '#f472b6');
    borderGrad.addColorStop(0.35, '#7dd3fc');
    borderGrad.addColorStop(0.68, '#fde047');
    borderGrad.addColorStop(1, '#c084fc');
  } else if (borderCfg.rarity === 'ir') {
    borderGrad.addColorStop(0, '#f5ebe0');
    borderGrad.addColorStop(0.5, '#fda4af');
    borderGrad.addColorStop(1, '#7dd3fc');
  } else {
    borderGrad.addColorStop(0, '#52525b');
    borderGrad.addColorStop(0.5, '#d4d4d8');
    borderGrad.addColorStop(1, '#3f3f46');
  }

  roundRect(ctx, 0, 0, W, H, 45);
  ctx.fillStyle = borderGrad;
  ctx.fill();

  const pad =
    borderCfg.rarity === 'gold'
      ? 26
      : borderCfg.rarity === 'sir'
      ? 23
      : borderCfg.rarity === 'ir'
      ? 20
      : 15;

  roundRect(ctx, pad, pad, W - pad * 2, H - pad * 2, 34);
  ctx.save();
  ctx.clip();

  const isPolaroid = borderCfg.frameMode === 'polaroid';
  const isGallery = borderCfg.frameMode === 'gallery';

  ctx.fillStyle = borderCfg.paperBg || '#0f0f12';
  ctx.fillRect(pad, pad, W - pad * 2, H - pad * 2);

  let imgSrc =
    card.image || (card.photoId ? photoCache.getRamUrl(card.photoId) : '');
  if (!imgSrc && card.driveFileId && resolvePhotoUrl) {
    imgSrc = await resolvePhotoUrl(card);
  }

  if (imgSrc) {
    try {
      const img = await loadImage(imgSrc);
      let boxX = pad;
      let boxY = pad;
      let boxW = W - pad * 2;
      let boxH = H - pad * 2;

      if (isPolaroid) {
        boxX = 56;
        boxY = 64;
        boxW = W - 112;
        boxH = H - 310;
      } else if (isGallery) {
        boxX = 58;
        boxY = 68;
        boxW = W - 116;
        boxH = H - 245;
      }

      ctx.save();
      if (isPolaroid || isGallery) {
        roundRect(ctx, boxX, boxY, boxW, boxH, 8);
        ctx.clip();
      }

      const zoom = card.zoom || 1;
      const scale = Math.max(boxW / img.width, boxH / img.height) * zoom;
      const drawW = img.width * scale;
      const drawH = img.height * scale;
      const fx = (card.focalX ?? 50) / 100;
      const fy = (card.focalY ?? 50) / 100;
      const dx = boxX + (boxW - drawW) * fx;
      const dy = boxY + (boxH - drawH) * fy;

      ctx.drawImage(img, dx, dy, drawW, drawH);
      ctx.restore();
    } catch {
      // ignore
    }
  }

  if (!isPolaroid && !isGallery) {
    const botGrad = ctx.createLinearGradient(0, H - 260, 0, H - pad);
    botGrad.addColorStop(0, 'rgba(9, 9, 11, 0)');
    botGrad.addColorStop(1, 'rgba(9, 9, 11, 0.82)');
    ctx.fillStyle = botGrad;
    ctx.fillRect(pad, H - 260, W - pad * 2, 260 - pad);
  }

  const fgColor = borderCfg.lightInk ? '#18181b' : '#ffffff';
  const mutedColor = borderCfg.lightInk ? '#52525b' : '#d4d4d8';

  if (card.name && !isPolaroid) {
    ctx.font = '700 38px Outfit, sans-serif';
    ctx.fillStyle = fgColor;
    ctx.fillText(card.name, 58, 92);
  }

  if (card.showStats !== false && card.hp) {
    ctx.textAlign = 'right';
    ctx.font = '800 38px Outfit, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`HP ${card.hp}`, W - 58, 92);
    ctx.textAlign = 'left';
  }

  if (isPolaroid && (card.name || card.caption)) {
    ctx.textAlign = 'center';
    ctx.font = '700 48px Caveat, cursive';
    ctx.fillStyle = fgColor;
    ctx.fillText((card.name || card.caption).slice(0, 40), W / 2, H - 140);
    ctx.textAlign = 'left';
  } else if (card.caption) {
    ctx.font = '500 24px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = fgColor;
    ctx.fillText(card.caption.slice(0, 62), 58, H - 102);
  }

  ctx.strokeStyle = borderCfg.lightInk
    ? 'rgba(24,24,27,0.14)'
    : 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(58, H - 76);
  ctx.lineTo(W - 58, H - 76);
  ctx.stroke();

  const cleanDate = String(card.caughtDate || '').replace(/^Caught:\s*/i, '');
  ctx.font = '500 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = mutedColor;
  ctx.fillText(cleanDate, 58, H - 44);

  ctx.textAlign = 'right';
  ctx.font = '700 21px "JetBrains Mono", monospace';
  ctx.fillStyle = fgColor;
  ctx.fillText(`#${card.number || '001'} · ${rarityCfg.stars}`, W - 58, H - 44);

  ctx.restore();

  const dataUrl = canvas.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = dataUrl;
  const safeName = (card.name || `card-${card.number || '001'}`)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-');
  a.download = `${safeName}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
}
