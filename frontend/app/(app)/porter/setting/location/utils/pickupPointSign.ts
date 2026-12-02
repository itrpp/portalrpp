/**
 * สร้างป้าย "จุดสแกนเจ้าหน้าที่เวรเปล" (ป้ายจุดรับ-ส่ง) ขนาด A5
 *
 * - พื้นหลัง: /images/porter/pickup-sign-template.png (1410 x 2000 px)
 * - QR Code: JSON { pickup_building_id, pickup_floor_department_id }
 * - ชื่อจุดรับ-ส่ง: สี #012a60 ตัวหนา จัดกึ่งกลาง ตัดบรรทัดภาษาไทยอัตโนมัติ
 *
 * ขนาดในไฟล์ออกแบบ (QR 328x328, ฟอนต์ 40) ถูกแปลงเป็นพิกเซลบนแคนวาส 1410x2000
 * ให้ตรงกับป้ายตัวอย่างที่ปริ้นจริง (QR ≈ 794px, ฟอนต์ ≈ 150px)
 */

export const SIGN_WIDTH = 1410;
export const SIGN_HEIGHT = 2000;
export const SIGN_TEMPLATE_SRC = '/images/porter/pickup-sign-template.png';

/** สเกลจากหน่วยไฟล์ออกแบบ → พิกเซลบนแคนวาส (328 → 794) */
const DESIGN_TO_PX = 794 / 328;

export const SIGN_LAYOUT = {
  /** QR 328x328 (หน่วยออกแบบ) */
  qrSize: Math.round(328 * DESIGN_TO_PX),
  /** จุดกึ่งกลาง QR ภายในกรอบสีฟ้า */
  qrCenterX: 706,
  qrCenterY: 895,

  textColor: '#012a60',
  /** ฟอนต์ขนาด 40 (หน่วยออกแบบ) → ~150px บนแคนวาส ตามป้ายตัวอย่าง */
  fontSize: 150,
  minFontSize: 90,
  fontWeight: 700,
  /** ระยะห่างบรรทัด (เท่าของขนาดฟอนต์) */
  lineHeightRatio: 1.05,
  maxLines: 3,
  /** พื้นที่ข้อความด้านล่าง QR */
  textCenterX: 705,
  textCenterY: 1665,
  textMaxWidth: 1150,
} as const;

export interface PickupPointQrPayload {
  pickup_building_id: string;
  pickup_floor_department_id: string;
}

export function buildPickupPointQrValue(
  buildingId: string,
  floorDepartmentId: string,
): string {
  const payload: PickupPointQrPayload = {
    pickup_building_id: buildingId,
    pickup_floor_department_id: floorDepartmentId,
  };

  return JSON.stringify(payload);
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();

    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`โหลดรูปไม่สำเร็จ: ${src}`));
    img.src = src;
  });
}

/** ชื่อ font-family ของ Prompt ที่ next/font โหลดไว้ (ผ่าน CSS variable --font-sans) */
function getSignFontFamily(): string {
  if (typeof window === 'undefined') return 'sans-serif';
  const family = getComputedStyle(document.documentElement)
    .getPropertyValue('--font-sans')
    .trim();

  return family || 'Prompt, sans-serif';
}

/** แยกคำภาษาไทยเพื่อใช้ตัดบรรทัด */
function segmentWords(text: string): string[] {
  const Segmenter = (Intl as any).Segmenter;
  const raw: string[] = Segmenter
    ? Array.from(
        new Segmenter('th', { granularity: 'word' }).segment(text),
        (s: any) => s.segment as string,
      )
    : // fallback: ตัดที่ช่องว่าง / ขีด
      text.split(/(\s+|-)/).filter(Boolean);

  // ไม่ให้ตัดบรรทัดหลังวงเล็บเปิด หรือก่อนวงเล็บปิด/เครื่องหมาย เช่น "(ER)"
  const tokens: string[] = [];

  for (const seg of raw) {
    const prev = tokens[tokens.length - 1];

    if (prev !== undefined && (/[([{"'“]$/.test(prev) || /^[)\]}.,:;!?"'”-]/.test(seg))) {
      tokens[tokens.length - 1] = prev + seg;
    } else {
      tokens.push(seg);
    }
  }

  return tokens;
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const lines: string[] = [];

  // รองรับการขึ้นบรรทัดใหม่เองด้วย Enter
  for (const paragraph of text.split(/\r?\n/)) {
    const words = segmentWords(paragraph.trim());
    let current = '';

    for (const word of words) {
      const candidate = current + word;

      if (current && ctx.measureText(candidate.trim()).width > maxWidth) {
        lines.push(current.trim());
        current = word.trimStart();
      } else {
        current = candidate;
      }
    }
    if (current.trim()) lines.push(current.trim());
  }

  return lines;
}

/**
 * คำนวณขนาดฟอนต์และบรรทัด: เริ่มที่ fontSize แล้วลดลงจนข้อความ
 * ไม่เกิน maxLines และไม่มีบรรทัดใดกว้างเกิน textMaxWidth
 */
function fitText(ctx: CanvasRenderingContext2D, text: string, family: string) {
  const L = SIGN_LAYOUT;

  for (let size = L.fontSize; size >= L.minFontSize; size -= 6) {
    ctx.font = `${L.fontWeight} ${size}px ${family}`;
    const lines = wrapText(ctx, text, L.textMaxWidth);
    const fits =
      lines.length <= L.maxLines &&
      lines.every((line) => ctx.measureText(line).width <= L.textMaxWidth);

    if (fits) return { size, lines };
  }

  ctx.font = `${L.fontWeight} ${L.minFontSize}px ${family}`;

  return {
    size: L.minFontSize,
    lines: wrapText(ctx, text, L.textMaxWidth),
  };
}

export interface RenderPickupPointSignOptions {
  /** แคนวาสที่จะวาดป้าย (จะถูกตั้งขนาดเป็น 1410x2000) */
  canvas: HTMLCanvasElement;
  /** แคนวาส QR ที่สร้างจาก qrcode.react (QRCodeCanvas) */
  qrCanvas: HTMLCanvasElement;
  /** ชื่อจุดรับ-ส่ง */
  name: string;
}

export async function renderPickupPointSign({
  canvas,
  qrCanvas,
  name,
}: RenderPickupPointSignOptions): Promise<void> {
  const L = SIGN_LAYOUT;
  const family = getSignFontFamily();

  canvas.width = SIGN_WIDTH;
  canvas.height = SIGN_HEIGHT;
  const ctx = canvas.getContext('2d');

  if (!ctx) throw new Error('เบราว์เซอร์ไม่รองรับ canvas');

  const [template] = await Promise.all([
    loadImage(SIGN_TEMPLATE_SRC),
    // บังคับโหลดฟอนต์ไทยตัวหนาก่อนวาด ไม่งั้นจะได้ฟอนต์สำรอง
    document.fonts
      ?.load(`${L.fontWeight} ${L.fontSize}px ${family}`, 'กขคจุดรับส่ง')
      .catch(() => undefined),
  ]);

  // 1) พื้นหลัง
  ctx.drawImage(template, 0, 0, SIGN_WIDTH, SIGN_HEIGHT);

  // 2) QR Code
  const qrX = Math.round(L.qrCenterX - L.qrSize / 2);
  const qrY = Math.round(L.qrCenterY - L.qrSize / 2);

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(qrX, qrY, L.qrSize, L.qrSize);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(qrCanvas, qrX, qrY, L.qrSize, L.qrSize);
  ctx.imageSmoothingEnabled = true;

  // 3) ชื่อจุดรับ-ส่ง
  const text = name.trim();

  if (text) {
    const { size, lines } = fitText(ctx, text, family);
    const lineHeight = size * L.lineHeightRatio;
    const firstY = L.textCenterY - ((lines.length - 1) * lineHeight) / 2;

    ctx.font = `${L.fontWeight} ${size}px ${family}`;
    ctx.fillStyle = L.textColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    lines.forEach((line, i) => {
      ctx.fillText(line, L.textCenterX, firstY + i * lineHeight);
    });
  }
}

function safeFileName(name: string): string {
  return (
    name
      .replace(/[\\/:*?"<>|\r\n]+/g, ' ')
      .replace(/\s+/g, '_')
      .trim() || 'pickup-point'
  );
}

export function downloadSignPng(canvas: HTMLCanvasElement, name: string) {
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');

    a.href = url;
    a.download = `ป้ายจุดรับส่ง_${safeFileName(name)}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, 'image/png');
}

/** สั่งพิมพ์ป้ายลงกระดาษ A5 แนวตั้ง แบบไม่มีขอบ ผ่าน iframe ที่ซ่อนไว้ */
export function printSign(canvas: HTMLCanvasElement, name: string) {
  const dataUrl = canvas.toDataURL('image/png');
  const iframe = document.createElement('iframe');

  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument;
  const win = iframe.contentWindow;

  if (!doc || !win) {
    iframe.remove();

    return;
  }

  const title = `ป้ายจุดรับส่ง - ${name}`.replace(/[<>&]/g, '');

  doc.open();
  doc.write(`<!DOCTYPE html>
<html lang="th"><head><meta charset="utf-8"><title>${title}</title>
<style>
  @page { size: A5 portrait; margin: 0; }
  html, body { margin: 0; padding: 0; }
  img { display: block; width: 148mm; height: 210mm; object-fit: contain; }
</style></head>
<body><img alt="" src="${dataUrl}"></body></html>`);
  doc.close();

  const img = doc.querySelector('img');
  const doPrint = () => {
    win.focus();
    win.print();
    setTimeout(() => iframe.remove(), 1000);
  };

  if (img && !img.complete) {
    img.onload = doPrint;
  } else {
    doPrint();
  }
}
