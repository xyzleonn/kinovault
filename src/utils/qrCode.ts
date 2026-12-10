import QRCode from 'qrcode';

export async function renderQrSvgDataUrl(text: string): Promise<string> {
  const svg = await QRCode.toString(text, {
    type: 'svg',
    margin: 2,
    width: 220,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#090b10',
      light: '#ffffff',
    },
  });
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
