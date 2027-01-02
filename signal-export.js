import { zipSync } from "./fflate.js";

// Render at a consistent phone width, independent of the current grid columns.
const width = 390;
const scale = 3;

async function inlineCover(card) {
  const cover = card.querySelector(".sf-cover");
  if (!cover) return;
  cover.loading = "eager";
  try {
    await cover.decode();
  } catch {
    card.dataset.layout = card.dataset.fallback;
    cover.remove();
    return;
  }
  // SVG images must contain all their own resources.
  const response = await fetch(cover.src);
  if (!response.ok) throw new Error("Cover unavailable");
  const blob = await response.blob();
  cover.src = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

async function renderCard(source, stage) {
  const card = source.cloneNode(true);
  card.removeAttribute("href");
  stage.querySelector(".sf-card")?.remove();
  stage.append(card);
  await inlineCover(card);
  const height = Math.ceil(card.getBoundingClientRect().height);
  const markup = new XMLSerializer().serializeToString(stage);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width * scale}" height="${height * scale}" viewBox="0 0 ${width} ${height}">
    <foreignObject width="100%" height="100%">${markup}</foreignObject></svg>`;
  const image = new Image();
  image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = width * scale;
  canvas.height = height * scale;
  canvas.getContext("2d").drawImage(image, 0, 0);
  const png = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
  canvas.width = 0;
  if (!png) throw new Error("PNG encoding failed");
  return new Uint8Array(await png.arrayBuffer());
}

export async function exportIssue(cards, volume, status) {
  const host = document.createElement("div");
  host.style.cssText = "position:fixed;left:-10000px;top:0;pointer-events:none";
  host.inert = true;
  const stage = document.createElement("div");
  stage.style.width = width + "px";
  stage.lang = "zh-CN";
  const style = document.createElement("style");
  style.textContent = "*{box-sizing:border-box}" + document.querySelector("#sf-styles").textContent;
  const root = host.attachShadow({mode: "open"});
  stage.append(style);
  root.append(stage);
  document.body.append(host);
  const files = {};
  const prefix = "AI-Hotlist-Vol-" + volume;
  try {
    for (const [index, card] of cards.entries()) {
      status.textContent = `${index + 1} / ${cards.length}`;
      files[`${prefix}-${String(index + 1).padStart(2, "0")}.png`] = await renderCard(card, stage);
    }
  } finally {
    host.remove();
  }
  const archive = new Blob([zipSync(files, {level: 0})], {type: "application/zip"});
  const link = document.createElement("a");
  link.href = URL.createObjectURL(archive);
  link.download = prefix + ".zip";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  status.textContent = "";
}
