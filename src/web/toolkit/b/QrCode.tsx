/**
 * The passport's QR code, drawn as SVG from the module matrix.
 *
 * Responsibility: encode a link with qrcode-generator (byte mode, low error correction, the
 * smallest version that fits), refuse a code too dense for a phone to read off a screen, and draw
 * the dark modules as one SVG path of row runs on a light square with the standard quiet zone, in
 * ink and paper colours that stay dark-on-light in every palette and theme. The states around it
 * (packing, no packing in this browser, too long, the encoder not loading) are said in words.
 * Boundary: no innerHTML and no image request; the link is passport-link.ts's. The encoder is
 * loaded on first use, so the home page never downloads it.
 */
import type qrcode from 'qrcode-generator';
import type { ReactElement } from 'react';

/** The QR standard's quiet zone: four light modules round the code. */
const QR_QUIET_ZONE = 4;
/** Version 30 (137 modules a side) at about 18rem is about the densest a phone reads off a screen. */
export const MAX_QR_MODULES = 137;

export interface QrDrawing {
  /** Modules a side, quiet zone included: the SVG's viewBox. */
  readonly size: number;
  /** The dark modules as one path, a rectangle per run of dark modules in a row. */
  readonly path: string;
}

type QrMatrix = ReturnType<typeof qrcode>;

function darkRuns(qr: QrMatrix, count: number): string {
  const runs: string[] = [];
  for (let row = 0; row < count; row += 1) {
    let start = -1;
    for (let col = 0; col <= count; col += 1) {
      const dark = col < count && qr.isDark(row, col);
      if (dark && start < 0) start = col;
      if (!dark && start >= 0) {
        const width = col - start;
        runs.push(
          `M${String(start + QR_QUIET_ZONE)} ${String(row + QR_QUIET_ZONE)}h${String(width)}v1h-${String(width)}z`,
        );
        start = -1;
      }
    }
  }
  return runs.join('');
}

/**
 * The drawing of `text` as a QR code; undefined when no readable code holds it. Rejects only when
 * the encoder's file cannot be loaded.
 * @example
 * (await qrDrawing('https://teen-tigada.lehana.in/passport#z.1VZbb…'))?.size; // 133 for 1,450 characters
 */
export async function qrDrawing(text: string): Promise<QrDrawing | undefined> {
  const { default: encoder } = await import('qrcode-generator');
  const qr = encoder(0, 'L');
  try {
    qr.addData(text, 'Byte');
    qr.make();
  } catch {
    // Longer than the largest QR version holds.
    return undefined;
  }
  const count = qr.getModuleCount();
  if (count > MAX_QR_MODULES) return undefined;
  return { size: count + QR_QUIET_ZONE * 2, path: darkRuns(qr, count) };
}

export function QrCode({
  drawing,
  label,
}: {
  readonly drawing: QrDrawing;
  readonly label: string;
}): ReactElement {
  const box = `0 0 ${String(drawing.size)} ${String(drawing.size)}`;
  return (
    <svg className="qr" viewBox={box} role="img" aria-label={label} shapeRendering="crispEdges">
      <rect className="qr__paper" x="0" y="0" width={drawing.size} height={drawing.size} />
      <path className="qr__ink" d={drawing.path} />
    </svg>
  );
}

/** Said in place of a drawing when the encoder's file could not be loaded. */
export const QR_NOT_LOADED = 'not-loaded' as const;

/** The packed verify link and its code, as passport-link.ts's usePackedQr gives them. */
export interface PackedQr {
  /** Undefined when this browser cannot pack. */
  readonly link: string | undefined;
  /** Undefined when no readable code holds the link. */
  readonly drawing: QrDrawing | typeof QR_NOT_LOADED | undefined;
}

export interface PassportQrProps {
  /** Undefined while packing and drawing. */
  readonly packed: PackedQr | undefined;
  /** The full link's length, said when even the packed code would be too dense. */
  readonly fullLength: number;
}

/** The QR of the packed verify link, or plain words for why there is none. */
export function PassportQr({ packed, fullLength }: PassportQrProps): ReactElement {
  if (packed === undefined) return <p className="passport-qr__note">Making the QR code…</p>;
  const { link, drawing } = packed;
  if (drawing === QR_NOT_LOADED) {
    return (
      <p className="passport-qr__note">
        The QR code could not load; check the connection. Copy link and Print still work.
      </p>
    );
  }
  if (link === undefined || drawing === undefined) {
    return (
      <p className="passport-qr__note">
        No QR code for this plan: its link is {fullLength.toLocaleString('en-IN')} characters
        {link === undefined ? '' : ` (${link.length.toLocaleString('en-IN')} packed)`}, more than a
        phone can read from one code. Use Copy link or Print instead.
      </p>
    );
  }
  return (
    <figure className="passport-qr">
      <QrCode drawing={drawing} label="QR code of the plan passport's verify link" />
      <figcaption className="passport-qr__note">
        Scan to open the verify page. The code carries the same passport packed smaller (
        {link.length.toLocaleString('en-IN')} characters instead of{' '}
        {fullLength.toLocaleString('en-IN')}).
      </figcaption>
    </figure>
  );
}
