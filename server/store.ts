import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { ReLoopDatabase, User } from './types.ts';

export const DEFAULT_TENANT_ID = 'met-iom';
export const DEFAULT_COLLEGE_NAME = 'MET Institute of Management';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'reloop-db.json');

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
};

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

function buildSeedDatabase(): ReLoopDatabase {
  const defaultPasswordHash = hashPassword('Campus2026');
  const adminPasswordHash = hashPassword('AdminMet2026');

  const users: User[] = [
    {
      id: 'usr-asha',
      tenantId: DEFAULT_TENANT_ID,
      name: 'Asha Pawar',
      email: 'asha.pawar@met.edu',
      passwordHash: defaultPasswordHash,
      role: 'student',
      accountStatus: 'active',
      verificationStatus: 'verified',
      college: DEFAULT_COLLEGE_NAME,
      phone: '+91 98201 44510',
      avatarUrl: STITCH_IMAGES.avatarAsha,
      enrolmentNumber: 'MET-MMS-2025-0418',
      course: 'MMS Finance',
      yearOfStudy: 2,
      graduationYear: 2026,
      showCoursePublicly: true,
      createdAt: '2026-10-12T08:00:00.000Z',
    },
    {
      id: 'usr-rohan',
      tenantId: DEFAULT_TENANT_ID,
      name: 'Rohan Kulkarni',
      email: 'rohan.k@met.edu',
      passwordHash: defaultPasswordHash,
      role: 'student',
      accountStatus: 'active',
      verificationStatus: 'verified',
      college: DEFAULT_COLLEGE_NAME,
      phone: '+91 98204 51209',
      avatarUrl: STITCH_IMAGES.avatarRohan,
      enrolmentNumber: 'MET-MMS-2025-0209',
      course: 'MMS Finance',
      yearOfStudy: 2,
      graduationYear: 2027,
      showCoursePublicly: true,
      createdAt: '2026-10-14T09:15:00.000Z',
    },
    {
      id: 'usr-meera',
      tenantId: DEFAULT_TENANT_ID,
      name: 'Meera Sharma',
      email: 'meera.sharma@met.edu',
      passwordHash: defaultPasswordHash,
      role: 'student',
      accountStatus: 'active',
      verificationStatus: 'verified',
      college: DEFAULT_COLLEGE_NAME,
      phone: '+91 98192 33045',
      enrolmentNumber: 'MET-MMS-2026-0112',
      course: 'MMS Sem 1',
      yearOfStudy: 1,
      graduationYear: 2028,
      showCoursePublicly: true,
      createdAt: '2026-10-18T10:30:00.000Z',
    },
    {
      id: 'usr-kabir',
      tenantId: DEFAULT_TENANT_ID,
      name: 'Kabir Nair',
      email: 'kabir.nair@met.edu',
      passwordHash: defaultPasswordHash,
      role: 'student',
      accountStatus: 'active',
      verificationStatus: 'verified',
      college: DEFAULT_COLLEGE_NAME,
      phone: '+91 97690 88214',
      enrolmentNumber: 'MET-PGDM-2025-0041',
      course: 'PGDM Operations',
      yearOfStudy: 2,
      graduationYear: 2026,
      showCoursePublicly: true,
      createdAt: '2026-10-15T11:20:00.000Z',
    },
    {
      id: 'usr-ananya',
      tenantId: DEFAULT_TENANT_ID,
      name: 'Ananya Deshmukh',
      email: 'ananya.d@met.edu',
      passwordHash: defaultPasswordHash,
      role: 'student',
      accountStatus: 'active',
      verificationStatus: 'verified',
      college: DEFAULT_COLLEGE_NAME,
      phone: '+91 98210 77431',
      enrolmentNumber: 'MET-MMS-2025-0301',
      course: 'MMS HR',
      yearOfStudy: 2,
      graduationYear: 2026,
      showCoursePublicly: true,
      createdAt: '2026-10-16T07:50:00.000Z',
    },
    {
      id: 'usr-vikram',
      tenantId: DEFAULT_TENANT_ID,
      name: 'Vikram Joshi',
      email: 'vikram.j@met.edu',
      passwordHash: defaultPasswordHash,
      role: 'student',
      accountStatus: 'active',
      verificationStatus: 'verified',
      college: DEFAULT_COLLEGE_NAME,
      phone: '+91 99205 61902',
      enrolmentNumber: 'MET-MMS-2025-0158',
      course: 'MMS Systems',
      yearOfStudy: 2,
      graduationYear: 2026,
      showCoursePublicly: true,
      createdAt: '2026-10-19T08:40:00.000Z',
    },
    {
      id: 'usr-neha',
      tenantId: DEFAULT_TENANT_ID,
      name: 'Neha Deshmukh',
      email: 'neha.deshmukh@met.edu',
      passwordHash: defaultPasswordHash,
      role: 'student',
      accountStatus: 'active',
      verificationStatus: 'pending',
      college: DEFAULT_COLLEGE_NAME,
      enrolmentNumber: 'MET-MMS-2026-0192',
      course: 'MMS Marketing',
      yearOfStudy: 1,
      graduationYear: 2028,
      showCoursePublicly: true,
      createdAt: '2026-11-30T10:00:00.000Z',
    },
    {
      id: 'usr-sahil',
      tenantId: DEFAULT_TENANT_ID,
      name: 'Sahil Verma',
      email: 'sahil.verma@met.edu',
      passwordHash: defaultPasswordHash,
      role: 'student',
      accountStatus: 'active',
      verificationStatus: 'rejected',
      college: DEFAULT_COLLEGE_NAME,
      enrolmentNumber: 'MET-PGDM-2025-0084',
      course: 'PGDM Year 2',
      yearOfStudy: 2,
      graduationYear: 2027,
      showCoursePublicly: true,
      createdAt: '2026-11-26T09:00:00.000Z',
    },
    {
      id: 'usr-tanvi',
      tenantId: DEFAULT_TENANT_ID,
      name: 'Tanvi Gokhale',
      email: 'tanvi.g@met.edu',
      passwordHash: defaultPasswordHash,
      role: 'student',
      accountStatus: 'active',
      verificationStatus: 'pending',
      college: DEFAULT_COLLEGE_NAME,
      enrolmentNumber: 'MET-MMS-2025-0311',
      course: 'MMS Year 2',
      yearOfStudy: 2,
      graduationYear: 2026,
      showCoursePublicly: true,
      createdAt: '2026-12-01T14:00:00.000Z',
    },
    {
      id: 'usr-arjun',
      tenantId: DEFAULT_TENANT_ID,
      name: 'Arjun Mehta',
      email: 'arjun.m@met.edu',
      passwordHash: defaultPasswordHash,
      role: 'student',
      accountStatus: 'active',
      verificationStatus: 'not_submitted',
      college: DEFAULT_COLLEGE_NAME,
      showCoursePublicly: true,
      createdAt: '2026-12-02T16:00:00.000Z',
    },
    {
      id: 'usr-karan',
      tenantId: DEFAULT_TENANT_ID,
      name: 'Karan Bhosale',
      email: 'karan.bhosale@met.edu',
      passwordHash: defaultPasswordHash,
      role: 'student',
      accountStatus: 'blocked',
      blockedReason: 'Repeated no-shows on two accepted campus handovers.',
      blockedAt: '2026-11-27T11:30:00.000Z',
      verificationStatus: 'verified',
      college: DEFAULT_COLLEGE_NAME,
      enrolmentNumber: 'MET-PGDM-2025-0177',
      course: 'PGDM Marketing',
      yearOfStudy: 2,
      graduationYear: 2026,
      showCoursePublicly: true,
      createdAt: '2026-10-21T10:00:00.000Z',
    },
    {
      id: 'usr-admin-nair',
      tenantId: DEFAULT_TENANT_ID,
      name: 'P. Nair',
      email: 'ops.admin@met.edu',
      passwordHash: adminPasswordHash,
      role: 'admin',
      accountStatus: 'active',
      verificationStatus: 'verified',
      college: DEFAULT_COLLEGE_NAME,
      showCoursePublicly: false,
      createdAt: '2026-10-01T08:00:00.000Z',
    },
  ];

  const categories = [
    { id: 'cat-books', tenantId: DEFAULT_TENANT_ID, name: 'Textbooks & Notes', active: true, createdAt: '2026-10-01T08:00:00.000Z' },
    { id: 'cat-electronics', tenantId: DEFAULT_TENANT_ID, name: 'Electronics', active: true, createdAt: '2026-10-01T08:00:00.000Z' },
    { id: 'cat-hostel', tenantId: DEFAULT_TENANT_ID, name: 'Hostel & Dorm', active: true, createdAt: '2026-10-01T08:00:00.000Z' },
    { id: 'cat-stationery', tenantId: DEFAULT_TENANT_ID, name: 'Stationery', active: true, createdAt: '2026-10-01T08:00:00.000Z' },
    { id: 'cat-apparel', tenantId: DEFAULT_TENANT_ID, name: 'Campus Apparel', active: true, createdAt: '2026-10-01T08:00:00.000Z' },
  ];

  const verifications: ReLoopDatabase['verifications'] = [
    {
      id: 'ver-neha',
      tenantId: DEFAULT_TENANT_ID,
      userId: 'usr-neha',
      enrolmentNumber: 'MET-MMS-2026-0192',
      course: 'MMS Marketing',
      yearOfStudy: 1,
      graduationYear: 2028,
      consentAccepted: true,
      privateImageDataUrl: STITCH_IMAGES.idCardSample,
      status: 'pending',
      submittedAt: '2026-12-02T04:45:00.000Z',
    },
    {
      id: 'ver-tanvi',
      tenantId: DEFAULT_TENANT_ID,
      userId: 'usr-tanvi',
      enrolmentNumber: 'MET-MMS-2025-0311',
      course: 'MMS Year 2',
      yearOfStudy: 2,
      graduationYear: 2026,
      consentAccepted: true,
      privateImageDataUrl: STITCH_IMAGES.idCardSample,
      status: 'pending',
      submittedAt: '2026-12-02T15:30:00.000Z',
    },
    {
      id: 'ver-sahil-old',
      tenantId: DEFAULT_TENANT_ID,
      userId: 'usr-sahil',
      enrolmentNumber: 'MET-PGDM-2025-0084',
      course: 'PGDM Year 2',
      yearOfStudy: 2,
      graduationYear: 2027,
      consentAccepted: true,
      status: 'rejected',
      rejectionReason:
        'ID card photo was cropped around the enrolment number. Please upload a clear, full-frame photo of the front of your MET ID card.',
      decidedBy: 'usr-admin-nair',
      decidedAt: '2026-11-29T09:35:00.000Z',
      submittedAt: '2026-11-28T11:00:00.000Z',
    },
  ];

  const listings: ReLoopDatabase['listings'] = [
    {
      id: 'lst-201',
      tenantId: DEFAULT_TENANT_ID,
      sellerId: 'usr-rohan',
      title: 'Casio fx-991EX Scientific Calculator',
      description:
        'Used for two semesters during MMS Quantitative Methods and Financial Management exams. Comes with original slide-on protective case and fresh battery installed last month. No scratches on the display.',
      categoryId: 'cat-electronics',
      listingType: 'sell',
      condition: 'Like New',
      price: 650,
      originalPrice: 1395,
      pickupArea: 'MET Library Foyer',
      images: [STITCH_IMAGES.itemCalculator],
      isClearance: false,
      isBundle: false,
      bundleItems: [],
      status: 'approved',
      viewsCount: 48,
      favoritesCount: 2,
      createdAt: '2026-12-02T08:45:00.000Z',
      updatedAt: '2026-12-02T09:00:00.000Z',
    },
    {
      id: 'lst-202',
      tenantId: DEFAULT_TENANT_ID,
      sellerId: 'usr-rohan',
      title: 'MMS Sem 1 Core Textbooks (3-Book Set)',
      description:
        'Includes Kotler Marketing Management, Financial Accounting, and Managerial Economics. Clean margins with sticky notes only. Looking to exchange for Semester 3 Strategy or Supply Chain casebooks.',
      categoryId: 'cat-books',
      listingType: 'exchange',
      condition: 'Good',
      exchangeWanted: 'Sem 3 Casebooks',
      pickupArea: 'Block B Atrium',
      images: [STITCH_IMAGES.itemTextbooks],
      isClearance: false,
      isBundle: false,
      bundleItems: [],
      status: 'approved',
      viewsCount: 64,
      favoritesCount: 3,
      createdAt: '2026-12-01T14:20:00.000Z',
      updatedAt: '2026-12-01T15:00:00.000Z',
    },
    {
      id: 'lst-203',
      tenantId: DEFAULT_TENANT_ID,
      sellerId: 'usr-meera',
      title: 'Minimalist LED Study Lamp with USB Port',
      description:
        'Three-level touch dimmer desk lamp with flexible gooseneck and built-in USB charging port. Works smoothly off power bank or wall adapter. Passing it on free to any hostel resident.',
      categoryId: 'cat-hostel',
      listingType: 'donate',
      condition: 'Good',
      pickupArea: 'Hostel Gate',
      images: [STITCH_IMAGES.itemDeskLamp],
      isClearance: false,
      isBundle: false,
      bundleItems: [],
      status: 'approved',
      viewsCount: 52,
      favoritesCount: 1,
      createdAt: '2026-12-01T11:10:00.000Z',
      updatedAt: '2026-12-01T12:00:00.000Z',
    },
    {
      id: 'lst-204',
      tenantId: DEFAULT_TENANT_ID,
      sellerId: 'usr-kabir',
      title: 'Graduating Senior Hostel Starter Bundle',
      description:
        'Everything needed for a first-year hostel room: 28L navy backpack, stainless steel electric kettle, desk organizer, and 2 unused spiral notebooks. Available for pickup near Main Canteen as one complete bundle.',
      categoryId: 'cat-hostel',
      listingType: 'sell',
      condition: 'Fair',
      price: 1400,
      originalPrice: 3200,
      pickupArea: 'Main Canteen',
      images: [STITCH_IMAGES.itemClearanceBundle],
      isClearance: true,
      graduationYear: 2026,
      isBundle: true,
      bundleItems: [
        { id: 'bi-1', name: '28L Navy Campus Backpack', quantity: 1, condition: 'Good' },
        { id: 'bi-2', name: 'Stainless Steel Electric Kettle (1.5L)', quantity: 1, condition: 'Like New' },
        { id: 'bi-3', name: 'Mesh Desk Organizer', quantity: 1, condition: 'New' },
        { id: 'bi-4', name: 'A4 Spiral Ruled Notebooks', quantity: 2, condition: 'New' },
      ],
      status: 'approved',
      viewsCount: 83,
      favoritesCount: 4,
      createdAt: '2026-12-01T09:00:00.000Z',
      updatedAt: '2026-12-01T10:30:00.000Z',
    },
    {
      id: 'lst-205',
      tenantId: DEFAULT_TENANT_ID,
      sellerId: 'usr-ananya',
      title: 'Sony WH-CH520 Wireless Study Headphones',
      description:
        'Lightly used wireless headphones with USB-C fast charging and up to 50 hours battery life. Ideal for library exam prep. Includes original charging cable.',
      categoryId: 'cat-electronics',
      listingType: 'sell',
      condition: 'Like New',
      price: 1850,
      originalPrice: 4490,
      pickupArea: 'Auditorium Steps',
      images: [STITCH_IMAGES.itemHeadphones],
      isClearance: true,
      graduationYear: 2026,
      isBundle: false,
      bundleItems: [],
      status: 'approved',
      viewsCount: 71,
      favoritesCount: 2,
      createdAt: '2026-11-30T16:15:00.000Z',
      updatedAt: '2026-11-30T17:00:00.000Z',
    },
    {
      id: 'lst-206',
      tenantId: DEFAULT_TENANT_ID,
      sellerId: 'usr-vikram',
      title: 'Operations Research & Quantitative Notes',
      description:
        'Complete spiral-bound semester notes covering linear programming, transportation problems, PERT/CPM, and queuing models along with solved past exam papers.',
      categoryId: 'cat-books',
      listingType: 'donate',
      condition: 'Good',
      pickupArea: 'Library Foyer',
      images: [STITCH_IMAGES.itemTextbooks],
      isClearance: true,
      graduationYear: 2026,
      isBundle: false,
      bundleItems: [],
      status: 'approved',
      viewsCount: 39,
      favoritesCount: 1,
      createdAt: '2026-11-29T13:10:00.000Z',
      updatedAt: '2026-11-29T14:00:00.000Z',
    },
    {
      id: 'lst-207',
      tenantId: DEFAULT_TENANT_ID,
      sellerId: 'usr-asha',
      title: 'Casio fx-991EX Calculator (Spare Unit)',
      description:
        'Second scientific calculator kept as exam backup; clean buttons, protective cover included. Reserved for Rohan Kulkarni pending campus handover.',
      categoryId: 'cat-electronics',
      listingType: 'sell',
      condition: 'Like New',
      price: 650,
      originalPrice: 1395,
      pickupArea: 'MET Library Foyer',
      images: [STITCH_IMAGES.itemCalculator],
      isClearance: false,
      isBundle: false,
      bundleItems: [],
      status: 'reserved',
      viewsCount: 44,
      favoritesCount: 1,
      createdAt: '2026-11-28T10:00:00.000Z',
      updatedAt: '2026-12-02T07:30:00.000Z',
    },
    {
      id: 'lst-208',
      tenantId: DEFAULT_TENANT_ID,
      sellerId: 'usr-asha',
      title: 'Financial Accounting 6th Ed.',
      description:
        'Essential MMS Semester 1 textbook with clean pages and solved problem highlights in pencil. Ready for pickup near Block A or Library Foyer.',
      categoryId: 'cat-books',
      listingType: 'sell',
      condition: 'Good',
      price: 350,
      originalPrice: 695,
      pickupArea: 'MET Library Foyer',
      images: [STITCH_IMAGES.itemTextbooks],
      isClearance: true,
      graduationYear: 2026,
      isBundle: false,
      bundleItems: [],
      status: 'approved',
      moderatedBy: 'usr-admin-nair',
      moderatedAt: '2026-12-02T11:50:00.000Z',
      viewsCount: 29,
      favoritesCount: 1,
      createdAt: '2026-12-02T09:00:00.000Z',
      updatedAt: '2026-12-02T11:50:00.000Z',
    },
    {
      id: 'lst-209',
      tenantId: DEFAULT_TENANT_ID,
      sellerId: 'usr-asha',
      title: 'Exam Prep Desk Kit (Folders, Markers & Stand)',
      description:
        'Bundle of 2 document folders, whiteboard markers, and foldable laptop riser used during capstone presentations.',
      categoryId: 'cat-stationery',
      listingType: 'sell',
      condition: 'Good',
      price: 420,
      pickupArea: 'Block B Atrium',
      images: [STITCH_IMAGES.itemClearanceBundle],
      isClearance: true,
      graduationYear: 2026,
      isBundle: true,
      bundleItems: [
        { id: 'bi-9-1', name: 'Foldable Aluminium Laptop Stand', quantity: 1, condition: 'Like New' },
        { id: 'bi-9-2', name: 'Document Expanding Folders', quantity: 2, condition: 'Good' },
      ],
      status: 'pending_approval',
      viewsCount: 0,
      favoritesCount: 0,
      createdAt: '2026-12-02T17:10:00.000Z',
      updatedAt: '2026-12-02T17:10:00.000Z',
    },
    {
      id: 'lst-210',
      tenantId: DEFAULT_TENANT_ID,
      sellerId: 'usr-kabir',
      title: 'Graduating Desk & Kettle Clearance Pack',
      description:
        'Pending moderation review: stainless kettle, reading lamp, and extension board from hostel room 304.',
      categoryId: 'cat-hostel',
      listingType: 'sell',
      condition: 'Good',
      price: 950,
      pickupArea: 'Hostel Gate',
      images: [STITCH_IMAGES.itemClearanceBundle],
      isClearance: true,
      graduationYear: 2026,
      isBundle: true,
      bundleItems: [
        { id: 'bi-10-1', name: 'Electric Kettle 1.5L', quantity: 1, condition: 'Good' },
        { id: 'bi-10-2', name: '4-Socket Extension Board', quantity: 1, condition: 'Like New' },
      ],
      status: 'pending_approval',
      viewsCount: 0,
      favoritesCount: 0,
      createdAt: '2026-12-02T11:30:00.000Z',
      updatedAt: '2026-12-02T11:30:00.000Z',
    },
    {
      id: 'lst-211',
      tenantId: DEFAULT_TENANT_ID,
      sellerId: 'usr-vikram',
      title: 'TI-84 Plus Graphing Calculator',
      description: 'Graphing calculator for quantitative finance electives.',
      categoryId: 'cat-electronics',
      listingType: 'sell',
      condition: 'Good',
      price: 2200,
      pickupArea: 'Main Canteen',
      images: [STITCH_IMAGES.itemCalculator],
      isClearance: false,
      isBundle: false,
      bundleItems: [],
      status: 'reserved',
      viewsCount: 31,
      favoritesCount: 0,
      createdAt: '2026-11-22T10:00:00.000Z',
      updatedAt: '2026-11-24T09:00:00.000Z',
    },
    {
      id: 'lst-212',
      tenantId: DEFAULT_TENANT_ID,
      sellerId: 'usr-meera',
      title: 'Organizational Behavior Textbook',
      description: 'Clean OB textbook handed over after mutual confirmation.',
      categoryId: 'cat-books',
      listingType: 'sell',
      condition: 'Like New',
      price: 300,
      pickupArea: 'MET Library Foyer',
      images: [STITCH_IMAGES.itemTextbooks],
      isClearance: false,
      isBundle: false,
      bundleItems: [],
      status: 'completed',
      viewsCount: 25,
      favoritesCount: 1,
      createdAt: '2026-11-20T09:00:00.000Z',
      updatedAt: '2026-11-30T15:00:00.000Z',
    },
    {
      id: 'lst-213',
      tenantId: DEFAULT_TENANT_ID,
      sellerId: 'usr-ananya',
      title: 'Logitech M331 Silent Mouse',
      description: 'Wireless silent mouse used for presentations.',
      categoryId: 'cat-electronics',
      listingType: 'sell',
      condition: 'Like New',
      price: 450,
      pickupArea: 'Auditorium Steps',
      images: [STITCH_IMAGES.itemHeadphones],
      isClearance: false,
      isBundle: false,
      bundleItems: [],
      status: 'approved',
      viewsCount: 19,
      favoritesCount: 0,
      createdAt: '2026-12-01T07:00:00.000Z',
      updatedAt: '2026-12-01T09:00:00.000Z',
    },
    {
      id: 'lst-214',
      tenantId: DEFAULT_TENANT_ID,
      sellerId: 'usr-rohan',
      title: 'MBA Case Study Compendium (Completed Clearance)',
      description: 'Case study binder successfully passed to a junior.',
      categoryId: 'cat-books',
      listingType: 'donate',
      condition: 'Good',
      pickupArea: 'MET Library Foyer',
      images: [STITCH_IMAGES.itemTextbooks],
      isClearance: true,
      graduationYear: 2027,
      isBundle: false,
      bundleItems: [],
      status: 'completed',
      viewsCount: 22,
      favoritesCount: 0,
      createdAt: '2026-11-15T10:00:00.000Z',
      updatedAt: '2026-11-28T14:00:00.000Z',
    },
  ];

  const requests: ReLoopDatabase['requests'] = [
    {
      id: 'req-1',
      tenantId: DEFAULT_TENANT_ID,
      listingId: 'lst-207',
      buyerId: 'usr-rohan',
      sellerId: 'usr-asha',
      requestType: 'buy',
      offerPrice: 650,
      message: 'Hi Asha, I can collect the calculator tomorrow after 4 PM near MET Library Foyer.',
      status: 'accepted',
      createdAt: '2026-12-01T15:00:00.000Z',
      updatedAt: '2026-12-02T07:30:00.000Z',
    },
    {
      id: 'req-2',
      tenantId: DEFAULT_TENANT_ID,
      listingId: 'lst-208',
      buyerId: 'usr-meera',
      sellerId: 'usr-asha',
      requestType: 'buy',
      offerPrice: 350,
      message: 'Hi Asha, I have class in Block A until 3:15 PM and can collect it at the Library Foyer.',
      status: 'pending',
      createdAt: '2026-12-02T05:45:00.000Z',
      updatedAt: '2026-12-02T05:45:00.000Z',
    },
    {
      id: 'req-3',
      tenantId: DEFAULT_TENANT_ID,
      listingId: 'lst-202',
      buyerId: 'usr-asha',
      sellerId: 'usr-rohan',
      requestType: 'exchange',
      exchangeOffer: 'Sem 3 Corporate Strategy & Operations Casebooks',
      message: 'Hi Rohan, I have the Sem 3 Strategy casebook set in great condition if you want to swap.',
      status: 'pending',
      createdAt: '2026-12-02T12:00:00.000Z',
      updatedAt: '2026-12-02T12:00:00.000Z',
    },
    {
      id: 'req-4',
      tenantId: DEFAULT_TENANT_ID,
      listingId: 'lst-214',
      buyerId: 'usr-asha',
      sellerId: 'usr-rohan',
      requestType: 'claim',
      message: 'Could I claim the case study binder for electives prep?',
      status: 'completed',
      createdAt: '2026-11-26T09:00:00.000Z',
      updatedAt: '2026-11-28T14:00:00.000Z',
    },
    {
      id: 'req-5',
      tenantId: DEFAULT_TENANT_ID,
      listingId: 'lst-211',
      buyerId: 'usr-kabir',
      sellerId: 'usr-vikram',
      requestType: 'buy',
      offerPrice: 2200,
      message: 'Interested in the TI-84 Plus, can meet at Main Canteen.',
      status: 'accepted',
      createdAt: '2026-11-23T11:00:00.000Z',
      updatedAt: '2026-11-24T09:00:00.000Z',
    },
    {
      id: 'req-6',
      tenantId: DEFAULT_TENANT_ID,
      listingId: 'lst-212',
      buyerId: 'usr-meera',
      sellerId: 'usr-ananya',
      requestType: 'buy',
      offerPrice: 300,
      message: 'Can pick up near Library Foyer after 2 PM.',
      status: 'completed',
      createdAt: '2026-11-28T10:00:00.000Z',
      updatedAt: '2026-11-30T15:00:00.000Z',
    },
  ];

  const handovers: ReLoopDatabase['handovers'] = [
    {
      id: 'hnd-1042',
      code: '#HND-1042',
      tenantId: DEFAULT_TENANT_ID,
      listingId: 'lst-207',
      requestId: 'req-1',
      sellerId: 'usr-asha',
      buyerId: 'usr-rohan',
      status: 'planned',
      plan: {
        location: 'MET Library Foyer, Ground Floor',
        scheduledAt: '2026-12-03T11:00:00.000Z',
        note: "I'll be near the library entrance desk right after Finance lecture.",
        proposedBy: 'usr-asha',
        proposedAt: '2026-12-02T07:45:00.000Z',
        confirmedBy: 'usr-rohan',
        confirmedAt: '2026-12-02T08:10:00.000Z',
      },
      sellerConfirmedAt: '2026-12-02T11:40:00.000Z',
      createdAt: '2026-12-02T07:30:00.000Z',
      updatedAt: '2026-12-02T11:40:00.000Z',
    },
    {
      id: 'hnd-1019',
      code: '#HND-1019',
      tenantId: DEFAULT_TENANT_ID,
      listingId: 'lst-211',
      requestId: 'req-5',
      sellerId: 'usr-vikram',
      buyerId: 'usr-kabir',
      status: 'awaiting_plan',
      sellerConfirmedAt: '2026-11-26T10:00:00.000Z',
      createdAt: '2026-11-24T09:00:00.000Z',
      updatedAt: '2026-11-26T10:00:00.000Z',
    },
    {
      id: 'hnd-1004',
      code: '#HND-1004',
      tenantId: DEFAULT_TENANT_ID,
      listingId: 'lst-212',
      requestId: 'req-6',
      sellerId: 'usr-meera',
      buyerId: 'usr-ananya',
      status: 'completed',
      sellerConfirmedAt: '2026-11-30T14:30:00.000Z',
      buyerConfirmedAt: '2026-11-30T15:00:00.000Z',
      completedAt: '2026-11-30T15:00:00.000Z',
      completedBy: 'mutual',
      createdAt: '2026-11-29T10:00:00.000Z',
      updatedAt: '2026-11-30T15:00:00.000Z',
    },
    {
      id: 'hnd-0998',
      code: '#HND-0998',
      tenantId: DEFAULT_TENANT_ID,
      listingId: 'lst-214',
      requestId: 'req-4',
      sellerId: 'usr-rohan',
      buyerId: 'usr-asha',
      status: 'completed',
      sellerConfirmedAt: '2026-11-28T13:30:00.000Z',
      buyerConfirmedAt: '2026-11-28T14:00:00.000Z',
      completedAt: '2026-11-28T14:00:00.000Z',
      completedBy: 'mutual',
      createdAt: '2026-11-27T09:00:00.000Z',
      updatedAt: '2026-11-28T14:00:00.000Z',
    },
  ];

  const reviews: ReLoopDatabase['reviews'] = [
    {
      id: 'rev-1',
      tenantId: DEFAULT_TENANT_ID,
      handoverId: 'hnd-0998',
      listingId: 'lst-214',
      reviewerId: 'usr-asha',
      revieweeId: 'usr-rohan',
      rating: 5,
      comment: 'On time at the Library Foyer and textbooks were in great condition.',
      hidden: false,
      createdAt: '2026-11-28T15:00:00.000Z',
    },
    {
      id: 'rev-2',
      tenantId: DEFAULT_TENANT_ID,
      handoverId: 'hnd-1004',
      listingId: 'lst-212',
      reviewerId: 'usr-ananya',
      revieweeId: 'usr-meera',
      rating: 5,
      comment: 'Smooth campus handover and quick completion confirmation.',
      hidden: false,
      createdAt: '2026-11-30T16:00:00.000Z',
    },
    {
      id: 'rev-3',
      tenantId: DEFAULT_TENANT_ID,
      handoverId: 'hnd-0998',
      listingId: 'lst-214',
      reviewerId: 'usr-rohan',
      revieweeId: 'usr-asha',
      rating: 5,
      comment: 'Very punctual and smooth exchange near the library desk.',
      hidden: false,
      createdAt: '2026-11-28T16:15:00.000Z',
    },
  ];

  const favorites: ReLoopDatabase['favorites'] = [
    { id: 'fav-1', tenantId: DEFAULT_TENANT_ID, userId: 'usr-asha', listingId: 'lst-202', createdAt: '2026-12-01T16:00:00.000Z' },
    { id: 'fav-2', tenantId: DEFAULT_TENANT_ID, userId: 'usr-asha', listingId: 'lst-204', createdAt: '2026-12-01T17:00:00.000Z' },
    { id: 'fav-3', tenantId: DEFAULT_TENANT_ID, userId: 'usr-asha', listingId: 'lst-212', createdAt: '2026-11-29T18:00:00.000Z' },
  ];

  const reports: ReLoopDatabase['reports'] = [
    {
      id: 'rep-042',
      code: '#REP-042',
      tenantId: DEFAULT_TENANT_ID,
      listingId: 'lst-213',
      reporterId: 'usr-rohan',
      reason: 'Misleading condition',
      detail: 'Photo shows new box, item has scroll wheel wear.',
      status: 'open',
      createdAt: '2026-12-02T12:40:00.000Z',
    },
  ];

  const notifications: ReLoopDatabase['notifications'] = [
    {
      id: 'notif-1',
      tenantId: DEFAULT_TENANT_ID,
      userId: 'usr-asha',
      type: 'handover_plan_confirmed',
      message: 'Rohan Kulkarni confirmed the handover plan for Casio fx-991EX.',
      targetRoute: '/handovers/hnd-1042',
      read: false,
      createdAt: '2026-12-02T08:10:00.000Z',
    },
    {
      id: 'notif-2',
      tenantId: DEFAULT_TENANT_ID,
      userId: 'usr-asha',
      type: 'request_submitted',
      message: 'New buy request from Meera Sharma on Financial Accounting 6th Ed.',
      targetRoute: '/dashboard',
      read: false,
      createdAt: '2026-12-02T05:45:00.000Z',
    },
    {
      id: 'notif-3',
      tenantId: DEFAULT_TENANT_ID,
      userId: 'usr-asha',
      type: 'listing_approved',
      message: 'Your listing "Financial Accounting 6th Ed." was approved by campus moderation.',
      targetRoute: '/listings/lst-208',
      read: false,
      createdAt: '2026-12-01T11:50:00.000Z',
    },
    {
      id: 'notif-4',
      tenantId: DEFAULT_TENANT_ID,
      userId: 'usr-sahil',
      type: 'verification_rejected',
      message:
        'Your verification submission was rejected: ID card photo was cropped around the enrolment number.',
      targetRoute: '/verification',
      read: false,
      createdAt: '2026-11-29T09:35:00.000Z',
    },
  ];

  const auditEvents: ReLoopDatabase['auditEvents'] = [
    {
      id: 'aud-1',
      tenantId: DEFAULT_TENANT_ID,
      actorId: 'usr-admin-nair',
      actorName: 'P. Nair',
      action: 'LISTING_APPROVED',
      entityType: 'listing',
      entityId: '#LST-208',
      summary: '"Financial Accounting 6th Ed." moved Pending Approval → Approved.',
      createdAt: '2026-12-02T11:50:00.000Z',
    },
    {
      id: 'aud-2',
      tenantId: DEFAULT_TENANT_ID,
      actorId: 'usr-admin-nair',
      actorName: 'P. Nair',
      action: 'VERIFICATION_REJECTED',
      entityType: 'verification',
      entityId: '#VER-091',
      summary: 'Sahil Verma verification rejected. Private ID purged.',
      reason: 'ID card photo cropped around enrolment number.',
      createdAt: '2026-12-02T09:35:00.000Z',
    },
    {
      id: 'aud-3',
      tenantId: DEFAULT_TENANT_ID,
      actorId: 'usr-admin-nair',
      actorName: 'S. Joshi',
      action: 'HANDOVER_FORCE_COMPLETED',
      entityType: 'handover',
      entityId: '#HND-098',
      summary: 'Exceptional handover closed by administrator.',
      reason: 'Both students confirmed via campus desk after phone loss.',
      createdAt: '2026-12-01T06:10:00.000Z',
    },
  ];

  return {
    users,
    verifications,
    categories,
    listings,
    requests,
    handovers,
    reviews,
    favorites,
    reports,
    notifications,
    auditEvents,
    sessions: [],
  };
}

class Store {
  private db: ReLoopDatabase;
  private writeLock: Promise<void> = Promise.resolve();

  constructor() {
    this.db = this.loadOrSeed();
  }

  private loadOrSeed(): ReLoopDatabase {
    try {
      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, 'utf8');
        const parsed = JSON.parse(raw) as ReLoopDatabase;
        if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.listings)) {
          return parsed;
        }
      }
    } catch {
      // Fall back to fresh seed
    }
    const seed = buildSeedDatabase();
    this.persistSync(seed);
    return seed;
  }

  private persistSync(snapshot: ReLoopDatabase): void {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmpFile = `${DB_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(snapshot, null, 2), 'utf8');
    fs.renameSync(tmpFile, DB_FILE);
  }

  public getState(): ReLoopDatabase {
    return this.db;
  }

  public async mutate<T>(fn: (db: ReLoopDatabase) => T): Promise<T> {
    let resolveFn!: (value: T) => void;
    let rejectFn!: (err: unknown) => void;
    const resultPromise = new Promise<T>((res, rej) => {
      resolveFn = res;
      rejectFn = rej;
    });

    this.writeLock = this.writeLock.then(async () => {
      const clone = JSON.parse(JSON.stringify(this.db)) as ReLoopDatabase;
      try {
        const result = fn(clone);
        this.persistSync(clone);
        this.db = clone;
        resolveFn(result);
      } catch (err) {
        rejectFn(err);
      }
    });

    return resultPromise;
  }

  public resetDemoData(): void {
    const seed = buildSeedDatabase();
    this.persistSync(seed);
    this.db = seed;
  }
}

export const store = new Store();
