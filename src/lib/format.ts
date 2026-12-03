import type {
  HandoverStatus,
  ListingStatus,
  ListingType,
  RequestStatus,
  VerificationStatus,
} from '../types';

export const STITCH_IMAGES = {
  heroCampusReuse:
    'https://lh3.googleusercontent.com/aida/ALJJyrABr8FXN_Emz_Z19BlSzIAL8HTNcc-5786ZhqtyXQ7hYLZc7lZ3dW45v7E8PeXkdb1iwYCCDkgvN3cPo83609JzEyPAVOmDDdxPjnyB8CsDAzTNA3XOeb1HkmwsHJ1n0mr59FmOrwFZ4Qep4alXKHLDvcQ-tH1voVTRM4WphcObPRQ8PqgOHuE-pkg8eZkEhZZTCIalLstqssF9guQ8dZe3sFyQoETvWuYzLb4b3LNpFCbZmkpwaTt8Tt0a',
  avatarAsha:
    'https://lh3.googleusercontent.com/aida/ALJJyrBAS8pXCJIEa0XMlGalZvscaGAkmGfAwqH9X4E78wyVzFojwwCfCwGYnujqt9yqwqAk3eeA5adkfuUhLnteYYK4zrPB11FRWkMBA7hSJ_8crehJn6LW37Bh-irma2GUiP_O2q2jiQQUWPeOjzypZH8YlsVxPtiUw0Due08UZc2LjKMhEAnJj8WMFPBodprJ1p2U_9xKRNncY7aUBs9HNIA_0tuAqCmSq_Ntrrpj1ARlhPRbO4Q',
  avatarRohan:
    'https://lh3.googleusercontent.com/aida/ALJJyrCNZgIXiwzqkqh6YA8Yq_5NInJBWNHyAKtHBgp5PWx16OnPg4fct68AMFVuHP_RklwYq0RAmTjjWFehmGNQM51guV_h0LTivgEXpPWD10GQ4VZzko2i9HKNjNJvyEZDESTv9aBUY-boHG5igRpGoHOKfBE6puzhXtsYpSKL437lHq4f1bFyyyQbAIK1CK077Ib4QRaAoTYr3wjExphOgvrIebqzxVTds-mIfkzM8dRvEeIyr7c',
  itemCalculator:
    'https://lh3.googleusercontent.com/aida/ALJJyrD2gcj01XXYy01m_i1adDWdni8CqTd1gSZp-cu_alIpziPGaBydRlwLQzHlUpa3cpG9kQJkj_wbtYrtCFrC5-uo4b5PI8qT7mRWBHUXj8sqqADQRxvft8gip6y_a3_RUx1xIbCEWYFXCpg_h6JzTlxAJnAYm74Gz0xJihMEIDyJA9TySE02_TnaRFMHI-AexpQw8zSv-LLCiuXYE9Z9AUyTvkSrP8Xt7vy_VSTeJGEp5Vq0L5Qb2rOUsQ',
  itemTextbooks:
    'https://lh3.googleusercontent.com/aida/ALJJyrAv1kgQUqVnBpcloSax8tOze04GBZiIhIS53GDxBs6PwIevwp7c06G5Cvi6R6lAeqxyRsZkLVuhAcFfP_VtXUwN_7CyP9-LlYnZuZmdkdtm3WsDNI25_2xuwyqU-e_XX_KXZN8Lg5-oqF4gji2u7rkLI3feMoGNzUW7Ur2hd1swz_CgLO9zBuGZEp-uE0CVhKioJ2n3brU-MeXW9xHLHir90ie8iuc9bwr6kXg5djf9NqcO5AMfVXg',
  itemDeskLamp:
    'https://lh3.googleusercontent.com/aida/ALJJyrB1ijZjcAxGY4WgQ6ArqK9EdmnKJ-HN3WuuhCZjQDnvk1czqj5ib4_MimWvTGs1WvYkcjnRr-vq9azyFqpHCU8NIuPcN7yKczjpGK8DHXCB4rvATuI6y1hGfhHAw_6LAfY41IHnr9iAfV-yRWCFOuXOdxASP9JI4d7pDnJy1SaYZSiyYx1eNLKSE3jFpX40QxcmaxdBiRZaRdlxoJrLegDadAnUPfyrVdyPq4YmXOlOsS_0cQLABw4',
  itemClearanceBundle:
    'https://lh3.googleusercontent.com/aida/ALJJyrDxy9MV2qqPDwrEQRGuXNYO8C5udHch4RZ68s_d4uvT6lKB-CAQ1ny-dplrLYpXn4_74zmwwH6nMwdN2-6HQ2d0cbX1IR4LYNVJC-g-Kfyht6yJSalQx6pnRPwxB523wxbI91wpllNB1gUvGSRplQMDZ2TlykHm9xeQUFVqW-Jbj_KEMNdIDy0kbNQoiUZDo7Hkt0lerrVRtdzslKReR80r3tvTykocAGkac2UHOAJEL9eK5a8lrXiv3-qB-xve',
  itemHeadphones:
    'https://lh3.googleusercontent.com/aida/ALJJyrD1HKV1sn66w-3xPeRHY7E2Mex3h9-zVsW3rW78mRy8ybad1PZePjMU8drNEQt8KYCrLmgQ0nAyVnoswPA5mRZHferYrxyMZmuNcSsp-uVZX-R1TXkPI8wwbgUy6EoH9fUcMhBc0Mert6-riskKzRCaWhSeJRdXMyeP08LQpK_en0j18aFig1VsZOJG7vpbJdo8Yxcfqv7MCklUqLluroS7pKBEdiaUuVbIsdMEpuiDl9uRkpCYYMwoRg',
  idCardSample:
    'https://lh3.googleusercontent.com/aida/ALJJyrDd89bvRFUZunmTw_KCmcbDEcPIp6U-oyXMjbMo8xsYfIFNRL7aHq5PSJySn-o0TW14E4e3TGWgK8rT615vZU5L3iGb-DrVBjzTD3AHbYibeZIMDWRlHuFReS7Daw6zHoFSL2yPKUVUshB-_cdQRG4ntrUlbDeBBqyzeyLEwmp7niymmYDVJ4H0p7yHu7pw2t-VE9WWJDexvUVsWhZnOI-Xppf79gckVbQ-ITesukypxK9SHFXbZZg',
} as const;

export const SAMPLE_LISTING_PHOTOS = [
  { label: 'Calculator', url: STITCH_IMAGES.itemCalculator },
  { label: 'Textbooks', url: STITCH_IMAGES.itemTextbooks },
  { label: 'Study Lamp', url: STITCH_IMAGES.itemDeskLamp },
  { label: 'Hostel Bundle', url: STITCH_IMAGES.itemClearanceBundle },
  { label: 'Headphones', url: STITCH_IMAGES.itemHeadphones },
];

export function formatINR(amount?: number): string {
  if (amount === undefined || amount === null || Number.isNaN(amount)) return '₹0';
  return `₹${amount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

export function formatPhoneIN(phone?: string | null): string {
  if (!phone) return '';
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 10) {
    return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
  }
  return phone;
}

export function formatISTDateTime(iso?: string): string {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '—';
  return (
    new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(dt) + ' IST'
  );
}

export function formatISTDate(iso?: string): string {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(dt);
}

export function formatRelativeAge(iso?: string): string {
  if (!iso) return '';
  const diffMs = Date.now() - new Date(iso).getTime();
  if (diffMs < 60 * 1000) return 'Just now';
  const mins = Math.floor(diffMs / (60 * 1000));
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export function getShortName(name?: string): string {
  if (!name) return 'Student';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[parts.length - 1][0]}.`;
}

export function getInitials(name?: string): string {
  if (!name) return 'RL';
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}

export function getListingTypeLabel(type: ListingType): string {
  if (type === 'sell') return 'Sell';
  if (type === 'donate') return 'Donate';
  return 'Exchange';
}

export function getListingStatusMeta(status: ListingStatus): { label: string; className: string } {
  switch (status) {
    case 'approved':
      return { label: 'Approved · Live', className: 'bg-success-container text-on-success-container' };
    case 'pending_approval':
      return { label: 'Pending Approval', className: 'bg-warning-container text-on-warning-container' };
    case 'reserved':
      return { label: 'Reserved · Handover Open', className: 'bg-warning-container text-on-warning-container' };
    case 'completed':
      return { label: 'Completed', className: 'bg-surface-container text-on-surface' };
    case 'rejected':
      return { label: 'Rejected', className: 'bg-error-container text-on-error-container' };
    case 'withdrawn':
      return { label: 'Withdrawn', className: 'bg-surface-container text-on-surface-variant' };
    case 'removed':
      return { label: 'Removed by Admin', className: 'bg-error-container text-on-error-container' };
  }
}

export function getVerificationMeta(status: VerificationStatus): { label: string; className: string } {
  switch (status) {
    case 'verified':
      return { label: 'Verified Student', className: 'bg-primary-tint text-on-primary-tint' };
    case 'pending':
      return { label: 'Verification Pending', className: 'bg-warning-container text-on-warning-container' };
    case 'rejected':
      return { label: 'Verification Rejected', className: 'bg-error-container text-on-error-container' };
    case 'not_submitted':
      return { label: 'Not Submitted', className: 'bg-surface-container text-on-surface-variant' };
  }
}

export function getRequestStatusMeta(status: RequestStatus): { label: string; className: string } {
  switch (status) {
    case 'pending':
      return { label: 'Pending', className: 'bg-warning-container text-on-warning-container' };
    case 'accepted':
      return { label: 'Accepted', className: 'bg-success-container text-on-success-container' };
    case 'completed':
      return { label: 'Completed', className: 'bg-success-container text-on-success-container' };
    case 'rejected':
      return { label: 'Declined', className: 'bg-error-container text-on-error-container' };
    case 'cancelled':
      return { label: 'Cancelled', className: 'bg-surface-container text-on-surface-variant' };
    case 'closed':
      return { label: 'Closed', className: 'bg-surface-container text-on-surface-variant' };
  }
}

export function getHandoverStatusMeta(status: HandoverStatus): { label: string; className: string } {
  switch (status) {
    case 'awaiting_plan':
      return { label: 'Awaiting Plan · Reserved', className: 'bg-warning-container text-on-warning-container' };
    case 'planned':
      return { label: 'Planned · Reserved', className: 'bg-primary-tint text-on-primary-tint' };
    case 'completed':
      return { label: 'Completed', className: 'bg-success-container text-on-success-container' };
    case 'cancelled':
      return { label: 'Cancelled', className: 'bg-surface-container text-on-surface-variant' };
    case 'failed':
      return { label: 'Failed / No-Show', className: 'bg-error-container text-on-error-container' };
  }
}

export async function fileToValidatedDataUrl(file: File, maxMb = 2): Promise<string> {
  const allowed = ['image/jpeg', 'image/png', 'image/webp'];
  if (!allowed.includes(file.type)) {
    throw new Error('Only JPEG, PNG, or WebP images are supported.');
  }
  if (file.size > maxMb * 1024 * 1024) {
    throw new Error(`Image file must be ${maxMb} MB or smaller.`);
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Unable to read image file.'));
    };
    reader.onerror = () => reject(new Error('Failed to read selected image.'));
    reader.readAsDataURL(file);
  });
}
