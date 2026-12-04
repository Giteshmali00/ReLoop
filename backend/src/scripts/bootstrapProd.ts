import { connectDatabase, disconnectDatabase } from '../config/database.ts';
import { env } from '../config/env.ts';
import { ensureDefaultTenant } from '../config/seed.ts';
import { CategoryModel, UserModel } from '../models/index.ts';
import { hashPassword, newId } from '../utils/crypto.ts';
import { validateEmail, validateName, validatePassword } from '../validators/schemas.ts';

const DEFAULT_CATEGORIES = [
  { id: 'cat-books', name: 'Textbooks & Notes' },
  { id: 'cat-electronics', name: 'Electronics' },
  { id: 'cat-hostel', name: 'Hostel & Dorm' },
  { id: 'cat-stationery', name: 'Stationery' },
  { id: 'cat-apparel', name: 'Campus Apparel' },
];

async function runBootstrap() {
  const adminEmail = validateEmail(process.env.ADMIN_EMAIL);
  const adminPassword = validatePassword(process.env.ADMIN_PASSWORD, adminEmail || undefined);
  const adminName = validateName(process.env.ADMIN_NAME || 'Campus Administrator');

  if (!adminEmail || !adminPassword || !adminName) {
    console.error(
      'Usage: set MONGODB_URI, ADMIN_EMAIL, ADMIN_PASSWORD (8+ chars, letter+digit), and optional ADMIN_NAME before running bootstrap.'
    );
    process.exit(1);
  }

  await connectDatabase();
  try {
    await ensureDefaultTenant();

    let createdCategories = 0;
    for (const cat of DEFAULT_CATEGORIES) {
      const normalizedName = cat.name.toLowerCase();
      const exists = await CategoryModel.exists({
        tenantId: env.defaultTenantId,
        normalizedName,
      });
      if (!exists) {
        await CategoryModel.create({
          id: cat.id,
          tenantId: env.defaultTenantId,
          name: cat.name,
          normalizedName,
          active: true,
          createdAt: new Date(),
        });
        createdCategories += 1;
      }
    }

    const existingAdmin = await UserModel.findOne({
      tenantId: env.defaultTenantId,
      email: adminEmail,
    }).lean();

    if (existingAdmin) {
      console.log(`Admin user ${adminEmail} already exists (role=${existingAdmin.role}).`);
    } else {
      await UserModel.create({
        id: newId('usr-adm', 3),
        tenantId: env.defaultTenantId,
        name: adminName,
        email: adminEmail,
        passwordHash: hashPassword(adminPassword),
        role: 'admin',
        accountStatus: 'active',
        verificationStatus: 'verified',
        college: env.defaultCollegeName,
        showCoursePublicly: false,
        createdAt: new Date(),
      });
      console.log(`Created admin user ${adminEmail}.`);
    }

    console.log(
      `Bootstrap complete for tenant ${env.defaultTenantId}: ${createdCategories} categories created.`
    );
  } finally {
    await disconnectDatabase();
  }
}

runBootstrap().catch((err) => {
  console.error('Bootstrap failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
