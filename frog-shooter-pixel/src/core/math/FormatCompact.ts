/**
 * 商业级紧凑数字格式化（450px 竖屏 UI 与飘字防溢出，全字符集兼容 5x7 位图字体 K/M/B）
 */
export function formatCompactNum(val: number): string {
  const sign = val < 0 ? '-' : '';
  const n = Math.abs(Math.round(val));
  if (n < 10000) return `${sign}${n}`;
  if (n < 100000) return `${sign}${(n / 1000).toFixed(1).replace(/\.0$/, '')}K`;
  if (n < 1000000) return `${sign}${Math.round(n / 1000)}K`;
  if (n < 100000000) return `${sign}${(n / 1000000).toFixed(2).replace(/\.?0+$/, '')}M`;
  return `${sign}${(n / 1000000).toFixed(1).replace(/\.0$/, '')}M`;
}
