export interface LocalPosterInput {
  festival: string;
  title?: string;
  message?: string;
  startDate?: string;
  endDate?: string;
  shopName?: string;
  shopAddress?: string;
  shopPhone?: string;
  theme?: string;
  products?: {
    productName: string;
    originalPrice: number;
    discountPercent: number;
    offerPrice: number;
  }[];
}

const palettes: Record<string, [string, string, string, string]> = {
  forest: ["#12392f", "#237052", "#f6bd50", "#f5f3e8"],
  saffron: ["#762b14", "#c35d22", "#ffd36a", "#fff3e1"],
  indigo: ["#252052", "#504398", "#f7bf59", "#f2efff"],
  minimal: ["#202d29", "#40534b", "#8dc6a3", "#f3f5ef"],
};

function xml(value: string): string {
  return value.replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;",
  })[c] || c);
}

function wrap(value: string, limit: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of value.trim().split(/\s+/)) {
    const chars = Array.from(word);
    while (chars.length > limit) {
      if (line) { lines.push(line); line = ""; }
      lines.push(chars.splice(0, limit).join(""));
    }
    const rest = chars.join("");
    if (line && Array.from(line + " " + rest).length > limit) {
      lines.push(line);
      line = rest;
    } else {
      line = line ? line + " " + rest : rest;
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : [""];
}

function linesSvg(lines: string[], x: number, y: number, size: number, color: string, weight: number, anchor = "start"): string {
  return `<text x="${x}" y="${y}" font-size="${size}" fill="${color}" font-weight="${weight}" text-anchor="${anchor}">${lines.map((line, i) => `<tspan x="${x}" dy="${i ? Math.round(size * 1.24) : 0}">${xml(line)}</tspan>`).join("")}</text>`;
}

function rosette(x: number, y: number, scale: number, gold: string): string {
  const petals = Array.from({ length: 12 }, (_, i) =>
    `<ellipse cx="0" cy="-27" rx="7" ry="18" transform="rotate(${i * 30})" fill="${gold}" opacity=".83"/>`
  ).join("");
  return `<g transform="translate(${x} ${y}) scale(${scale})">${petals}<circle r="13" fill="${gold}"/><circle r="7" fill="#fff1c2"/></g>`;
}

function ornament(festival: string, gold: string): string {
  const f = festival.toLowerCase();
  if (f.includes("diwali") || f.includes("dussehra") || f.includes("ugadi")) {
    return `<g><path d="M20 147 Q72 175 124 147 Q111 190 72 193 Q33 190 20 147" fill="#dc8a32" stroke="${gold}" stroke-width="3"/><path d="M72 145 C43 119 77 104 76 81 C99 108 104 128 72 145" fill="#ffb940"/><path d="M73 140 Q62 126 78 108 Q89 125 73 140" fill="#fff2aa"/></g>`;
  }
  if (f.includes("sankranti") || f.includes("pongal")) {
    return `<g stroke="${gold}" stroke-width="3"><path d="M70 86 L111 130 L70 173 L29 130 Z" fill="#f59e48"/><path d="M70 86 V173 M29 130 H111" fill="none"/><path d="M70 173 Q95 196 66 222" fill="none"/></g>`;
  }
  if (f.includes("christmas")) {
    return `<g fill="#65a77a" stroke="${gold}" stroke-width="2"><path d="M70 78 L33 131 H48 L22 165 H118 L92 131 H107 Z"/><circle cx="58" cy="132" r="5" fill="#dc634c"/><circle cx="82" cy="150" r="5" fill="#f8c45c"/></g>`;
  }
  return rosette(70, 138, 1.05, gold);
}

export function buildLocalPoster(input: LocalPosterInput): string {
  const [dark, mid, gold, paper] = palettes[input.theme || "forest"] || palettes.forest;
  const festival = input.festival || "Special Offer";
  const title = wrap(input.title || `${festival} Special Store Offers`, 27);
  const shop = wrap(input.shopName || "Store Offers", 37);
  const message = input.message ? wrap(input.message, 54) : [];
  const titleY = 102 + shop.length * 25;
  const messageY = titleY + title.length * 42 + 10;
  const headerH = Math.max(290, messageY + message.length * 23 + 24);
  const products = input.products || [];
  const columns = products.length > 5 ? 2 : 1;
  const cardW = columns === 2 ? 394 : 804;
  let y = headerH + 36;
  let cards = "";
  for (let i = 0; i < products.length; i += columns) {
    const row = products.slice(i, i + columns);
    const names = row.map(p => wrap(p.productName, columns === 2 ? 25 : 49));
    const cardH = Math.max(products.length <= 3 ? 168 : 126, ...names.map(n => 84 + n.length * 25));
    row.forEach((p, j) => {
      const x = 48 + j * (cardW + 16);
      const priceY = y + 39 + names[j].length * 25;
      cards += `<rect x="${x}" y="${y + 5}" width="${cardW}" height="${cardH}" rx="18" fill="${dark}" opacity=".09"/><rect x="${x}" y="${y}" width="${cardW}" height="${cardH}" rx="18" fill="#fff" stroke="${mid}" stroke-opacity=".22"/><rect x="${x}" y="${y + 18}" width="5" height="${cardH - 36}" rx="2" fill="${gold}"/>`;
      cards += linesSvg(names[j], x + 22, y + 32, 22, dark, 700);
      cards += linesSvg([`₹${p.offerPrice}`], x + 22, priceY + 12, 25, mid, 800);
      const mrpX = x + (columns === 2 ? 130 : 190);
      cards += linesSvg([`MRP ₹${p.originalPrice}`], mrpX, priceY + 12, 16, "#59675f", 500);
      cards += `<rect x="${x + cardW - 100}" y="${priceY - 12}" width="80" height="32" rx="16" fill="${gold}"/>`;
      cards += linesSvg([`${p.discountPercent}% OFF`], x + cardW - 60, priceY + 9, 13, dark, 800, "middle");
    });
    y += cardH + 16;
  }
  const footerLines = wrap([input.shopAddress, input.shopPhone].filter(Boolean).join(" · "), 75);
  const naturalFooterY = y + 12;
  const footerHeight = 85 + footerLines.length * 21;
  const footerY = Math.max(naturalFooterY, 1125 - footerHeight);
  const height = footerY + footerHeight;
  const cardOffset = Math.floor((footerY - naturalFooterY) / 2);
  const stars = Array.from({ length: 22 }, (_, i) => {
    const x = 18 + ((i * 137 + 41) % 864);
    const sy = 10 + ((i * 53 + 11) % Math.max(1, headerH - 20));
    return `<circle cx="${x}" cy="${sy}" r="${i % 3 + 1}" fill="${gold}" opacity=".42"/>`;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="${height}" viewBox="0 0 900 ${height}"><defs><linearGradient id="h" x2="1" y2="1"><stop stop-color="${dark}"/><stop offset="1" stop-color="${mid}"/></linearGradient></defs><g font-family="Arial, Helvetica, sans-serif"><rect width="900" height="${height}" fill="${paper}"/><rect width="900" height="${headerH}" fill="url(#h)"/>${stars}<g opacity=".95">${ornament(festival, gold)}</g>${rosette(830, 140, 1.1, gold)}<rect x="300" y="22" width="300" height="34" rx="17" fill="${gold}"/>${linesSvg([festival.toUpperCase() + " SPECIAL"], 450, 45, 15, dark, 800, "middle")}${linesSvg(shop, 450, 86, 22, "#fff3d4", 600, "middle")}${linesSvg(title, 450, titleY, 36, "#ffffff", 800, "middle")}${linesSvg(message, 450, messageY, 18, "#f8e7bd", 500, "middle")}<rect y="${headerH - 5}" width="900" height="5" fill="${gold}"/><g transform="translate(0 ${cardOffset})">${cards}</g><rect y="${footerY}" width="900" height="${height - footerY}" fill="${dark}"/>${linesSvg([`Offer valid: ${input.startDate || "Today"} to ${input.endDate || "Limited period"}`], 450, footerY + 35, 19, gold, 700, "middle")}${linesSvg(footerLines, 450, footerY + 63, 16, "#ffffff", 500, "middle")}</g></svg>`;
}
