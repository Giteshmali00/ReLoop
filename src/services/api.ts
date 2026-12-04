import type {
  AdminVerificationQueueItem,
  AuditEvent,
  Category,
  ClearanceStats,
  Handover,
  Listing,
  ListingRequest,
  NotificationItem,
  PublicSellerSummary,
  ReportItem,
  Review,
  SelfUser,
  VerificationSubmissionSafe,
} from '../types';

export class ApiError extends Error {
  status: number;
  data: Record<string, unknown>;

  constructor(status: number, message: string, data: Record<string, unknown> = {}) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

function getCookieValue(name: string): string {
  if (typeof document === 'undefined' || !document.cookie) return '';
  const parts = document.cookie.split(';');
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx > -1 && part.slice(0, idx).trim() === name) {
      try {
        return decodeURIComponent(part.slice(idx + 1).trim());
      } catch {
        return part.slice(idx + 1).trim();
      }
    }
  }
  return '';
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method || 'GET').toUpperCase();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init.headers as Record<string, string>) || {}),
  };

  if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
    const csrf = getCookieValue('reloop_csrf');
    if (csrf) {
      headers['X-CSRF-Token'] = csrf;
    }
  }

  const res = await fetch(`/api/v1${path}`, {
    ...init,
    credentials: 'include',
    headers,
  });
  const text = await res.text();
  let json: Record<string, unknown> = {};
  if (text) {
    try {
      json = JSON.parse(text) as Record<string, unknown>;
    } catch {
      json = {};
    }
  }
  if (!res.ok) {
    const msg =
      typeof json.message === 'string'
        ? json.message
        : typeof json.error === 'string'
        ? json.error
        : `Request failed (${res.status})`;
    throw new ApiError(res.status, msg, json);
  }
  return json as T;
}

export const api = {
  // Auth
  getMe: () => request<{ user: SelfUser | null; unreadNotifications: number }>('/auth/me'),
  login: (payload: { email: string; password: string; next?: string }) =>
    request<{ user: SelfUser; next: string }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  demoLogin: (userId: string) =>
    request<{ user: SelfUser }>('/auth/demo-login', {
      method: 'POST',
      body: JSON.stringify({ userId }),
    }),
  register: (payload: { name: string; email: string; password: string; phone?: string }) =>
    request<{ user: SelfUser }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  logout: () => request<{ ok: boolean }>('/auth/logout', { method: 'POST' }),
  updateProfile: (payload: {
    name?: string;
    phone?: string;
    graduationYear?: number;
    showCoursePublicly?: boolean;
  }) =>
    request<{ user: SelfUser }>('/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  changePassword: (payload: { currentPassword: string; newPassword: string }) =>
    request<{ ok: boolean }>('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Discovery
  getCategories: () => request<{ categories: Category[] }>('/categories'),
  getListings: (params: Record<string, string | number | boolean | undefined>) => {
    const sp = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '' && v !== false && v !== 'all') {
        sp.set(k, String(v));
      }
    });
    const qs = sp.toString();
    return request<{
      items: Listing[];
      pagination: { page: number; pageSize: number; totalItems: number; totalPages: number };
      clearanceStats: ClearanceStats;
    }>(`/listings${qs ? `?${qs}` : ''}`);
  },
  getListingDetail: (id: string) =>
    request<{
      listing: Listing;
      myRequest: ListingRequest | null;
      incomingRequests: ListingRequest[];
      activeHandoverId: string | null;
    }>(`/listings/${encodeURIComponent(id)}`),
  getPublicProfile: (id: string) =>
    request<{
      profile: PublicSellerSummary;
      approvedListings: Listing[];
      reviews: Review[];
    }>(`/profiles/${encodeURIComponent(id)}`),

  // Verification
  getVerification: () =>
    request<{ verificationStatus: SelfUser['verificationStatus']; submissions: VerificationSubmissionSafe[] }>(
      '/verification'
    ),
  submitVerification: (payload: {
    enrolmentNumber: string;
    course: string;
    yearOfStudy: number;
    graduationYear: number;
    consentAccepted: boolean;
    idImage: string;
  }) =>
    request<{ user: SelfUser; submission: VerificationSubmissionSafe }>('/verification', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Listings CRUD
  createListing: (payload: Record<string, unknown>) =>
    request<{ listing: Listing }>('/listings', { method: 'POST', body: JSON.stringify(payload) }),
  updateListing: (id: string, payload: Record<string, unknown>) =>
    request<{ listing: Listing }>(`/listings/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  withdrawListing: (id: string, reason?: string) =>
    request<{ listing: Listing }>(`/listings/${encodeURIComponent(id)}/withdraw`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  // Favorites & Reports
  getFavorites: () =>
    request<{ items: Array<{ favoriteId: string; savedAt: string; listing: Listing }> }>('/favorites'),
  addFavorite: (listingId: string) =>
    request<{ favorited: boolean; favoritesCount: number }>(`/favorites/${encodeURIComponent(listingId)}`, {
      method: 'POST',
    }),
  removeFavorite: (listingId: string) =>
    request<{ favorited: boolean; favoritesCount: number }>(`/favorites/${encodeURIComponent(listingId)}`, {
      method: 'DELETE',
    }),
  createReport: (payload: { listingId: string; reason: string; detail?: string }) =>
    request<{ report: ReportItem }>('/reports', { method: 'POST', body: JSON.stringify(payload) }),

  // Requests
  createRequest: (payload: {
    listingId: string;
    message: string;
    offerPrice?: number;
    exchangeOffer?: string;
  }) => request<{ request: ListingRequest }>('/requests', { method: 'POST', body: JSON.stringify(payload) }),
  cancelRequest: (id: string) =>
    request<{ request: ListingRequest }>(`/requests/${encodeURIComponent(id)}/cancel`, { method: 'POST' }),
  acceptRequest: (id: string) =>
    request<{ request: ListingRequest; handover: Handover }>(`/requests/${encodeURIComponent(id)}/accept`, {
      method: 'POST',
    }),
  declineRequest: (id: string, reason?: string) =>
    request<{ request: ListingRequest }>(`/requests/${encodeURIComponent(id)}/decline`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  // Handovers & Reviews
  getHandover: (id: string) =>
    request<{
      handover: Handover;
      listing: Listing | null;
      request: ListingRequest | null;
      seller: PublicSellerSummary | null;
      buyer: PublicSellerSummary | null;
      counterpartPhone: string | null;
      myReview: Review | null;
      counterpartReview: Review | null;
    }>(`/handovers/${encodeURIComponent(id)}`),
  proposeHandoverPlan: (id: string, payload: { location: string; scheduledAt: string; note?: string }) =>
    request<{ handover: Handover }>(`/handovers/${encodeURIComponent(id)}/plan`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  confirmHandoverPlan: (id: string) =>
    request<{ handover: Handover }>(`/handovers/${encodeURIComponent(id)}/confirm-plan`, {
      method: 'POST',
    }),
  confirmHandoverCompletion: (id: string) =>
    request<{ handover: Handover }>(`/handovers/${encodeURIComponent(id)}/confirm-completion`, {
      method: 'POST',
    }),
  cancelHandover: (id: string, payload: { outcome: 'cancelled' | 'failed'; reason: string }) =>
    request<{ handover: Handover }>(`/handovers/${encodeURIComponent(id)}/cancel`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  createReview: (payload: { handoverId: string; rating: number; comment?: string }) =>
    request<{ review: Review }>('/reviews', { method: 'POST', body: JSON.stringify(payload) }),

  // Student Dashboard & Notifications
  getStudentDashboard: () =>
    request<{
      counts: {
        myListingsTotal: number;
        myListingsApproved: number;
        myListingsPending: number;
        myRequestsTotal: number;
        myRequestsAccepted: number;
        myRequestsPending: number;
        favoritesCount: number;
        reviewsDueCount: number;
      };
      myListings: Listing[];
      myRequests: ListingRequest[];
      incomingRequests: ListingRequest[];
      openHandovers: Handover[];
      reviewsDue: Handover[];
      notifications: NotificationItem[];
    }>('/dashboard/student'),
  markNotificationRead: (id: string) =>
    request<{ ok: boolean }>(`/notifications/${encodeURIComponent(id)}/read`, { method: 'POST' }),
  markAllNotificationsRead: () => request<{ ok: boolean }>('/notifications/read-all', { method: 'POST' }),

  // Admin Console
  getAdminOverview: () =>
    request<{
      stats: {
        pendingVerifications: number;
        pendingListings: number;
        pendingBundles: number;
        openReports: number;
        mutuallyConfirmed: number;
        forceCompleted: number;
      };
      staleHandovers: Handover[];
      openReports: ReportItem[];
      recentAuditEvents: AuditEvent[];
    }>('/admin/overview'),
  getAdminVerifications: () => request<{ items: AdminVerificationQueueItem[] }>('/admin/verifications'),
  getAdminVerificationImage: (id: string) =>
    request<{ imageUrl: string }>(`/admin/verifications/${encodeURIComponent(id)}/id-image`),
  decideVerification: (id: string, payload: { decision: 'approved' | 'rejected'; reason?: string }) =>
    request<{ status: string; audit: AuditEvent }>(`/admin/verifications/${encodeURIComponent(id)}/decide`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getAdminListings: (status = 'pending_approval') =>
    request<{ items: Array<Listing & { sellerName: string; sellerVerified: boolean }> }>(
      `/admin/listings?status=${encodeURIComponent(status)}`
    ),
  moderateListing: (id: string, payload: { action: 'approve' | 'reject' | 'remove'; reason?: string }) =>
    request<{ listing: Listing }>(`/admin/listings/${encodeURIComponent(id)}/moderate`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getAdminStudents: (params: { q?: string; verificationStatus?: string; accountStatus?: string }) => {
    const sp = new URLSearchParams();
    if (params.q) sp.set('q', params.q);
    if (params.verificationStatus && params.verificationStatus !== 'all')
      sp.set('verificationStatus', params.verificationStatus);
    if (params.accountStatus && params.accountStatus !== 'all') sp.set('accountStatus', params.accountStatus);
    const qs = sp.toString();
    return request<{ items: SelfUser[] }>(`/admin/students${qs ? `?${qs}` : ''}`);
  },
  updateStudentAccountStatus: (id: string, payload: { action: 'block' | 'unblock'; reason: string }) =>
    request<{ student: SelfUser }>(`/admin/students/${encodeURIComponent(id)}/status`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getAdminHandovers: () => request<{ items: Handover[] }>('/admin/handovers'),
  forceHandoverAction: (id: string, payload: { action: 'force_complete' | 'force_cancel'; note: string }) =>
    request<{ handover: Handover }>(`/admin/handovers/${encodeURIComponent(id)}/force`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getAdminReports: () => request<{ items: ReportItem[] }>('/admin/reports'),
  resolveReport: (id: string, payload: { action: 'dismiss' | 'remove_listing'; note: string }) =>
    request<{ report: ReportItem }>(`/admin/reports/${encodeURIComponent(id)}/resolve`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getAdminReviews: () => request<{ items: Review[] }>('/admin/reviews'),
  setReviewVisibility: (id: string, payload: { hidden: boolean; reason?: string }) =>
    request<{ review: Review }>(`/admin/reviews/${encodeURIComponent(id)}/visibility`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getAdminCategories: () => request<{ items: Category[] }>('/admin/categories'),
  createCategory: (name: string) =>
    request<{ category: Category }>('/admin/categories', { method: 'POST', body: JSON.stringify({ name }) }),
  updateCategory: (id: string, payload: { name?: string; active?: boolean }) =>
    request<{ category: Category }>(`/admin/categories/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
};
