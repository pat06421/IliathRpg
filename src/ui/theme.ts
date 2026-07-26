export const UI = {
  color: '#33ff66',
  dim: '#1a8f3a',
  dimmer: '#0d4a1f',
  bg: '#050805',
  panelBg: 0x07140a,
  border: 0x1a8f3a,
  highlight: 0x33ff66,
  font: '13px "Courier New", Courier, monospace',
  fontSmall: '12px "Courier New", Courier, monospace',
  fontTiny: '11px "Courier New", Courier, monospace',
} as const;

export function shortLabel(name: string, max = 16): string {
  if (name.length <= max) return name;
  return name.slice(0, max - 2) + '..';
}
