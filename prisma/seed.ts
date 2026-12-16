import "dotenv/config";
import crypto from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import {
  AppointmentStatus,
  DiscountType,
  GenderSegment,
  MediaProvider,
  NotificationChannel,
  NotificationStatus,
  NotificationType,
  PaymentMode,
  PaymentProvider,
  PaymentStatus,
  PaymentType,
  PrismaClient,
  SalonBusinessType,
  UserRoleType,
} from "../src/generated/prisma/client";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL must be set to run prisma/seed.ts");
}

const pool = new Pool({ connectionString });
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

function hashSeedPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const key = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
  return `${salt}:${key.toString("hex")}`;
}

async function main() {
  const permissionDefs = [
    { key: "bookings:manage", description: "View, confirm, reschedule, and cancel bookings" },
    { key: "services:manage", description: "Create, update, and archive services and categories" },
    { key: "staff:view", description: "View staff profiles, schedules, breaks, and leaves" },
    { key: "staff:manage", description: "Manage staff profiles, schedules, breaks, and leaves" },
    { key: "customers:manage", description: "View and manage customer profiles" },
    { key: "payments:manage", description: "Track payments and issue Razorpay/cash refunds" },
    { key: "coupons:manage", description: "Create and manage promotional coupons" },
    { key: "reviews:manage", description: "Moderate and publish customer reviews" },
    { key: "cms:manage", description: "Edit homepage, banners, FAQ, policies, and media library" },
    { key: "settings:manage", description: "Update salon settings, hours, and booking rules" },
    { key: "users:manage", description: "Manage admin users and role permissions" },
    { key: "reports:view", description: "View revenue and operational analytics" },
  ];

  const permissions = await Promise.all(
    permissionDefs.map((p) =>
      prisma.permission.upsert({
        where: { key: p.key },
        update: { description: p.description },
        create: p,
      }),
    ),
  );

  const superAdminRole = await prisma.role.upsert({
    where: { name: "SUPER_ADMIN" },
    update: { description: "Full salon platform ownership and security control", isSystem: true },
    create: {
      name: "SUPER_ADMIN",
      description: "Full salon platform ownership and security control",
      isSystem: true,
    },
  });

  const managerRole = await prisma.role.upsert({
    where: { name: "SALON_MANAGER" },
    update: { description: "Operations, bookings, services, staff, and CMS management", isSystem: true },
    create: {
      name: "SALON_MANAGER",
      description: "Operations, bookings, services, staff, and CMS management",
      isSystem: true,
    },
  });

  const receptionistRole = await prisma.role.upsert({
    where: { name: "RECEPTIONIST" },
    update: { description: "Front-desk bookings, check-ins, and customer support", isSystem: true },
    create: {
      name: "RECEPTIONIST",
      description: "Front-desk bookings, check-ins, and customer support",
      isSystem: true,
    },
  });

  for (const perm of permissions) {
    await prisma.rolePermission.upsert({
      where: { roleId_permissionId: { roleId: superAdminRole.id, permissionId: perm.id } },
      update: {},
      create: { roleId: superAdminRole.id, permissionId: perm.id },
    });
    if (perm.key !== "users:manage") {
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: managerRole.id, permissionId: perm.id } },
        update: {},
        create: { roleId: managerRole.id, permissionId: perm.id },
      });
    }
    if (["bookings:manage", "customers:manage", "payments:manage", "staff:view"].includes(perm.key)) {
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: receptionistRole.id, permissionId: perm.id } },
        update: {},
        create: { roleId: receptionistRole.id, permissionId: perm.id },
      });
    }
  }

  const businessHours = {
    "0": { isOpen: true, open: "10:00", close: "19:00" },
    "1": { isOpen: true, open: "09:30", close: "20:30" },
    "2": { isOpen: true, open: "09:30", close: "20:30" },
    "3": { isOpen: true, open: "09:30", close: "20:30" },
    "4": { isOpen: true, open: "09:30", close: "20:30" },
    "5": { isOpen: true, open: "09:30", close: "21:00" },
    "6": { isOpen: true, open: "09:00", close: "21:00" },
  };

  const salon = await prisma.salon.upsert({
    where: { slug: "main" },
    update: {
      name: "Atelier Luxe Salon",
      tagline: "Quiet luxury for hair, skin & modern rituals",
      businessHours,
    },
    create: {
      slug: "main",
      businessType: SalonBusinessType.UNISEX,
      name: "Atelier Luxe Salon",
      tagline: "Quiet luxury for hair, skin & modern rituals",
      description:
        "A serene, appointment-first beauty studio crafted around precision hair artistry, clinical botanical facials, and calm sensory care.",
      email: "concierge@atelierluxe.salon",
      phone: "+91 80 4123 9800",
      whatsapp: "+91 98450 01100",
      addressLine1: "100 Feet Road, 12th Main, HAL 2nd Stage",
      addressLine2: "Indiranagar",
      city: "Bengaluru",
      state: "Karnataka",
      postalCode: "560038",
      country: "India",
      googleMapsUrl: "https://maps.google.com/?q=100+Feet+Road+Indiranagar+Bengaluru",
      latitude: 12.9716,
      longitude: 77.6412,
      timezone: "Asia/Kolkata",
      currency: "INR",
      slotIntervalMin: 15,
      bookingBufferMin: 10,
      advanceBookingDays: 30,
      minCancelHours: 4,
      allowAdvancePayment: true,
      advancePaymentPercent: 30,
      allowPayAtSalon: true,
      businessHours,
      logoUrl: "/icons/icon-192x192.png",
      primaryColor: "#1C1917",
      accentColor: "#B45309",
    },
  });

  // Seed independent MEN and WOMEN experiences (preserve existing admin toggles on re-seed)
  const genderExperiencesInput = [
    {
      segment: GenderSegment.MEN,
      title: "MEN",
      subtitle: "Haircut, Beard, Grooming & More",
      description:
        "Tailored taper cuts, hot-towel beard sculpting, charcoal detox facials, and scalp reset therapies.",
      imageUrl: "/images/salon/gender-men.png",
      isEnabled: true,
      sortOrder: 1,
    },
    {
      segment: GenderSegment.WOMEN,
      title: "WOMEN",
      subtitle: "Hair, Beauty, Makeup & More",
      description:
        "Editorial hair artistry, luminous balayage, clinical botanical facials, and BIAB nail craft.",
      imageUrl: "/images/salon/gender-women.png",
      isEnabled: true,
      sortOrder: 2,
    },
  ];

  for (const exp of genderExperiencesInput) {
    await prisma.genderExperience.upsert({
      where: { salonId_segment: { salonId: salon.id, segment: exp.segment } },
      update: {},
      create: { ...exp, salonId: salon.id },
    });
  }

  const adminUser = await prisma.user.upsert({
    where: { email: "admin@atelierluxe.salon" },
    update: { name: "Riya Deshmukh", roleType: UserRoleType.ADMIN, isActive: true },
    create: {
      email: "admin@atelierluxe.salon",
      phone: "+919845001100",
      name: "Riya Deshmukh",
      passwordHash: hashSeedPassword("Admin@123456"),
      roleType: UserRoleType.ADMIN,
      emailVerifiedAt: new Date(),
    },
  });

  await prisma.adminUser.upsert({
    where: { userId: adminUser.id },
    update: { salonId: salon.id, roleId: superAdminRole.id, title: "Founder & Creative Director" },
    create: {
      salonId: salon.id,
      userId: adminUser.id,
      roleId: superAdminRole.id,
      title: "Founder & Creative Director",
    },
  });

  const deskUser = await prisma.user.upsert({
    where: { email: "desk@atelierluxe.salon" },
    update: { name: "Neha Kulkarni", roleType: UserRoleType.ADMIN, isActive: true },
    create: {
      email: "desk@atelierluxe.salon",
      phone: "+919845001101",
      name: "Neha Kulkarni",
      passwordHash: hashSeedPassword("Staff@123456"),
      roleType: UserRoleType.ADMIN,
      emailVerifiedAt: new Date(),
    },
  });

  await prisma.adminUser.upsert({
    where: { userId: deskUser.id },
    update: { salonId: salon.id, roleId: receptionistRole.id, title: "Concierge Lead" },
    create: {
      salonId: salon.id,
      userId: deskUser.id,
      roleId: receptionistRole.id,
      title: "Concierge Lead",
    },
  });

  const customerOne = await prisma.user.upsert({
    where: { email: "ananya@example.com" },
    update: { name: "Ananya Sharma" },
    create: {
      email: "ananya@example.com",
      phone: "+919900112233",
      name: "Ananya Sharma",
      passwordHash: hashSeedPassword("Customer@123456"),
      roleType: UserRoleType.CUSTOMER,
      emailVerifiedAt: new Date(),
      phoneVerifiedAt: new Date(),
    },
  });

  await prisma.customerProfile.upsert({
    where: { userId: customerOne.id },
    update: {},
    create: {
      userId: customerOne.id,
      loyaltyPoints: 240,
      notes: "Prefers warm ammonia-free gloss and chamomile herbal tea.",
    },
  });

  const customerTwo = await prisma.user.upsert({
    where: { email: "rohan@example.com" },
    update: { name: "Rohan Verma" },
    create: {
      email: "rohan@example.com",
      phone: "+919900112244",
      name: "Rohan Verma",
      passwordHash: hashSeedPassword("Customer@123456"),
      roleType: UserRoleType.CUSTOMER,
      emailVerifiedAt: new Date(),
    },
  });

  await prisma.customerProfile.upsert({
    where: { userId: customerTwo.id },
    update: {},
    create: {
      userId: customerTwo.id,
      loyaltyPoints: 90,
    },
  });

  const categoriesInput = [
    {
      segment: GenderSegment.WOMEN,
      slug: "hair-artistry",
      name: "Hair Artistry",
      description: "Bespoke cuts, glossing, and signature dimensional color.",
      imageUrl: "/images/salon/service-hair.png",
      sortOrder: 1,
    },
    {
      segment: GenderSegment.WOMEN,
      slug: "skin-facials",
      name: "Skin & Facials",
      description: "Barrier-restoring clinical facials and lymphatic sculpting.",
      imageUrl: "/images/salon/service-facial.png",
      sortOrder: 2,
    },
    {
      segment: GenderSegment.WOMEN,
      slug: "nails-hands",
      name: "Nails & Hands",
      description: "Clean-cuticle BIAB gel care and minimalist nail artistry.",
      imageUrl: "/images/salon/service-nails.png",
      sortOrder: 3,
    },
    {
      segment: GenderSegment.WOMEN,
      slug: "scalp-rituals",
      name: "Scalp & Rituals",
      description: "Japanese-inspired head spa and keratin restoration.",
      imageUrl: "/images/salon/hero-interior.png",
      sortOrder: 4,
    },
    {
      segment: GenderSegment.MEN,
      slug: "men-hair-beard",
      name: "Haircut & Beard",
      description: "Tailored fades, scissor cuts, and hot-towel beard sculpting.",
      imageUrl: "/images/salon/service-men-grooming.png",
      sortOrder: 5,
    },
    {
      segment: GenderSegment.MEN,
      slug: "men-skin-grooming",
      name: "Men's Skin & Facials",
      description: "Deep charcoal detox and hydration therapies engineered for men's skin.",
      imageUrl: "/images/salon/gender-men.png",
      sortOrder: 6,
    },
    {
      segment: GenderSegment.MEN,
      slug: "men-scalp-therapy",
      name: "Scalp & Head Massage",
      description: "Cooling menthol scalp detox and stress-relief neck & shoulder therapy.",
      imageUrl: "/images/salon/hero-interior.png",
      sortOrder: 7,
    },
  ];

  const categories: Record<string, string> = {};
  for (const cat of categoriesInput) {
    const created = await prisma.serviceCategory.upsert({
      where: { salonId_slug: { salonId: salon.id, slug: cat.slug } },
      update: { ...cat, salonId: salon.id },
      create: { ...cat, salonId: salon.id },
    });
    categories[cat.slug] = created.id;
  }

  const servicesInput = [
    {
      segment: GenderSegment.WOMEN,
      slug: "signature-atelier-haircut-blowout",
      categorySlug: "hair-artistry",
      name: "Signature Atelier Cut & Blowout",
      shortDesc: "Tailored precision cut, detox wash, and effortless movement finish.",
      description:
        "Includes a thorough scalp and texture consultation, restorative botanical cleanse, custom precision cut tailored to facial bone structure, and a glossy round-brush blowout.",
      durationMin: 60,
      bufferAfterMin: 10,
      pricePaise: 180000,
      discountPricePaise: 150000,
      imageUrl: "/images/salon/service-hair.png",
      isFeatured: true,
      isPopular: true,
      sortOrder: 1,
    },
    {
      segment: GenderSegment.WOMEN,
      slug: "luminous-balayage-gloss",
      categorySlug: "hair-artistry",
      name: "Luminous Balayage & Bond Gloss",
      shortDesc: "Hand-painted dimensional colour with bond-building protection.",
      description:
        "Seamless sun-lit dimension hand-painted for low-maintenance grow-out, finished with an ammonia-free shine gloss and peptide bond shield.",
      durationMin: 150,
      bufferAfterMin: 15,
      pricePaise: 650000,
      discountPricePaise: 580000,
      imageUrl: "/images/salon/service-hair.png",
      isFeatured: true,
      isPopular: false,
      sortOrder: 2,
    },
    {
      segment: GenderSegment.WOMEN,
      slug: "keratin-silk-infusion",
      categorySlug: "hair-artistry",
      name: "Keratin Silk Infusion",
      shortDesc: "Formaldehyde-free frizz control with mirror-like softness.",
      description:
        "Smooths humidity frizz for up to 14 weeks while preserving natural volume and bounce.",
      durationMin: 120,
      bufferAfterMin: 15,
      pricePaise: 520000,
      discountPricePaise: null,
      imageUrl: "/images/salon/service-hair.png",
      isFeatured: false,
      isPopular: true,
      sortOrder: 3,
    },
    {
      segment: GenderSegment.WOMEN,
      slug: "glass-skin-hydra-sculpt",
      categorySlug: "skin-facials",
      name: "Glass-Skin Hydra Sculpt Facial",
      shortDesc: "Ultrasonic exfoliation, cryo-toning, and hyaluronic infusion.",
      description:
        "Multi-step clinical facial combining gentle enzymatic resurfacing, vortex hydration, sculpting gua sha drainage, and LED recovery.",
      durationMin: 75,
      bufferAfterMin: 10,
      pricePaise: 360000,
      discountPricePaise: 310000,
      imageUrl: "/images/salon/service-facial.png",
      isFeatured: true,
      isPopular: true,
      sortOrder: 4,
    },
    {
      segment: GenderSegment.WOMEN,
      slug: "calm-barrier-botanical-facial",
      categorySlug: "skin-facials",
      name: "Calm Barrier Botanical Facial",
      shortDesc: "Ceramide & centella therapy for sensitive, stressed skin.",
      description:
        "Restores compromised skin barriers with cold-pressed chamomile actives, cooling cryo globes, and deep lipid replenishment.",
      durationMin: 60,
      bufferAfterMin: 10,
      pricePaise: 280000,
      discountPricePaise: null,
      imageUrl: "/images/salon/service-facial.png",
      isFeatured: false,
      isPopular: false,
      sortOrder: 5,
    },
    {
      segment: GenderSegment.WOMEN,
      slug: "biab-architectural-manicure",
      categorySlug: "nails-hands",
      name: "BIAB Architectural Gel Manicure",
      shortDesc: "Russian-style cuticle precision with strengthening builder gel.",
      description:
        "Ultra-clean e-file cuticle refinement paired with breathable builder gel in sheer neutral tones for 3+ weeks of chip-free wear.",
      durationMin: 60,
      bufferAfterMin: 10,
      pricePaise: 160000,
      discountPricePaise: 135000,
      imageUrl: "/images/salon/service-nails.png",
      isFeatured: true,
      isPopular: true,
      sortOrder: 6,
    },
    {
      segment: GenderSegment.WOMEN,
      slug: "spa-pedicure-ritual",
      categorySlug: "nails-hands",
      name: "Mineral Stone Spa Pedicure",
      shortDesc: "Warm mineral soak, callus smoothing, and sheer gel polish.",
      description:
        "Restorative foot ritual using volcanic pumice exfoliation, magnesium balm massage, and flawless gel finish.",
      durationMin: 60,
      bufferAfterMin: 10,
      pricePaise: 190000,
      discountPricePaise: null,
      imageUrl: "/images/salon/service-nails.png",
      isFeatured: false,
      isPopular: true,
      sortOrder: 7,
    },
    {
      segment: GenderSegment.WOMEN,
      slug: "japanese-mist-head-spa",
      categorySlug: "scalp-rituals",
      name: "Japanese Mist Head Spa",
      shortDesc: "Micro-mist steam detox, scalp acupressure, and collagen mask.",
      description:
        "Microscopic scalp analysis followed by detox clay exfoliation, warm waterfall rinse, neck-and-shoulder tension release, and steam conditioning.",
      durationMin: 60,
      bufferAfterMin: 15,
      pricePaise: 320000,
      discountPricePaise: 275000,
      imageUrl: "/images/salon/hero-interior.png",
      isFeatured: true,
      isPopular: true,
      sortOrder: 8,
    },
    {
      segment: GenderSegment.MEN,
      slug: "men-executive-taper-haircut",
      categorySlug: "men-hair-beard",
      name: "Executive Taper & Style Cut",
      shortDesc: "Tailored shear & fade cut, cooling wash, and matte finish styling.",
      description:
        "Precision men's haircut tailored to head shape and growth pattern, paired with an invigorating peppermint scalp cleanse and textured matte styling.",
      durationMin: 45,
      bufferAfterMin: 10,
      pricePaise: 95000,
      discountPricePaise: 79900,
      imageUrl: "/images/salon/service-men-grooming.png",
      isFeatured: true,
      isPopular: true,
      sortOrder: 9,
    },
    {
      segment: GenderSegment.MEN,
      slug: "men-signature-beard-sculpt",
      categorySlug: "men-hair-beard",
      name: "Signature Beard Sculpt & Hot Towel",
      shortDesc: "Straight-razor cheek lines, cedarwood oil, and triple hot-towel steam.",
      description:
        "Architectural beard shaping with balanced fading, soothing eucalyptus hot towels, straight-razor detailing, and organic sandalwood conditioning balm.",
      durationMin: 30,
      bufferAfterMin: 10,
      pricePaise: 65000,
      discountPricePaise: 54900,
      imageUrl: "/images/salon/gender-men.png",
      isFeatured: true,
      isPopular: true,
      sortOrder: 10,
    },
    {
      segment: GenderSegment.MEN,
      slug: "men-charcoal-detox-facial",
      categorySlug: "men-skin-grooming",
      name: "Charcoal Detox Grooming Facial",
      shortDesc: "Pore-refining bamboo charcoal peel, ultrasonic clean, and matte hydration.",
      description:
        "Formulated for thicker skin and razor irritation—clears congestion, calms post-shave redness, and restores balanced matte moisture.",
      durationMin: 60,
      bufferAfterMin: 10,
      pricePaise: 240000,
      discountPricePaise: 199900,
      imageUrl: "/images/salon/service-facial.png",
      isFeatured: true,
      isPopular: false,
      sortOrder: 11,
    },
    {
      segment: GenderSegment.MEN,
      slug: "men-scalp-reset-ritual",
      categorySlug: "men-scalp-therapy",
      name: "Men's Scalp Reset & Strength Therapy",
      shortDesc: "Micro-mist detox, deep tension massage, and rosemary peptide serum.",
      description:
        "Relieves stress and product buildup with exfoliating clay, warm mist hydration, and stimulating acupressure massage.",
      durationMin: 45,
      bufferAfterMin: 10,
      pricePaise: 175000,
      discountPricePaise: null,
      imageUrl: "/images/salon/hero-interior.png",
      isFeatured: false,
      isPopular: true,
      sortOrder: 12,
    },
  ];

  const servicesMap: Record<string, string> = {};
  for (const svc of servicesInput) {
    const { categorySlug, ...rest } = svc;
    const created = await prisma.service.upsert({
      where: { salonId_slug: { salonId: salon.id, slug: svc.slug } },
      update: {
        ...rest,
        salonId: salon.id,
        categoryId: categories[categorySlug],
      },
      create: {
        ...rest,
        salonId: salon.id,
        categoryId: categories[categorySlug],
      },
    });
    servicesMap[svc.slug] = created.id;
  }

  const staffInput = [
    {
      segment: GenderSegment.WOMEN,
      slug: "aarav-mehta",
      name: "Aarav Mehta",
      title: "Creative Hair Director",
      specialty: "Precision Cuts & Editorial Blowouts",
      bio: "11 years crafting wearable editorial hair across Mumbai and London.",
      avatarUrl: "/images/salon/service-hair.png",
      experienceYears: 11,
      rating: 4.9,
      sortOrder: 1,
      serviceSlugs: [
        "signature-atelier-haircut-blowout",
        "luminous-balayage-gloss",
        "keratin-silk-infusion",
        "japanese-mist-head-spa",
      ],
      offDay: 1,
    },
    {
      segment: GenderSegment.MEN,
      slug: "kabir-malhotra",
      name: "Kabir Malhotra",
      title: "Master Grooming & Scalp Director",
      specialty: "Executive Tapers & Scalp Therapy",
      bio: "8 years specializing in architectural men's haircuts, hot-towel rituals, and scalp care.",
      avatarUrl: "/images/salon/gender-men.png",
      experienceYears: 8,
      rating: 4.9,
      sortOrder: 2,
      serviceSlugs: [
        "men-executive-taper-haircut",
        "men-signature-beard-sculpt",
        "men-scalp-reset-ritual",
      ],
      offDay: 2,
    },
    {
      segment: GenderSegment.WOMEN,
      slug: "meera-nair",
      name: "Meera Nair",
      title: "Lead Dermal Aesthetician",
      specialty: "Lymphatic Sculpting & Barrier Facials",
      bio: "CIDESCO-certified aesthetician blending clinical actives with calming facial massage.",
      avatarUrl: "/images/salon/service-facial.png",
      experienceYears: 9,
      rating: 5.0,
      sortOrder: 3,
      serviceSlugs: [
        "glass-skin-hydra-sculpt",
        "calm-barrier-botanical-facial",
        "japanese-mist-head-spa",
      ],
      offDay: 3,
    },
    {
      segment: GenderSegment.WOMEN,
      slug: "sana-kapoor",
      name: "Sana Kapoor",
      title: "Senior Nail & Hand Artist",
      specialty: "BIAB Extensions & Minimalist Nail Art",
      bio: "Known for immaculate cuticle care and long-lasting natural neutral manicures.",
      avatarUrl: "/images/salon/service-nails.png",
      experienceYears: 6,
      rating: 4.9,
      sortOrder: 4,
      serviceSlugs: ["biab-architectural-manicure", "spa-pedicure-ritual"],
      offDay: 0,
    },
    {
      segment: GenderSegment.MEN,
      slug: "vikram-rathore",
      name: "Vikram Rathore",
      title: "Senior Men's Barber & Skin Specialist",
      specialty: "Skin Fades, Beard Craft & Charcoal Facials",
      bio: "Trained in London barbering craft with expertise in men's skin detoxification.",
      avatarUrl: "/images/salon/service-men-grooming.png",
      experienceYears: 7,
      rating: 4.8,
      sortOrder: 5,
      serviceSlugs: [
        "men-executive-taper-haircut",
        "men-signature-beard-sculpt",
        "men-charcoal-detox-facial",
        "men-scalp-reset-ritual",
      ],
      offDay: 1,
    },
  ];

  const staffMap: Record<string, string> = {};
  for (const s of staffInput) {
    const { serviceSlugs, offDay, ...staffData } = s;
    const member = await prisma.staff.upsert({
      where: { salonId_slug: { salonId: salon.id, slug: s.slug } },
      update: { ...staffData, salonId: salon.id },
      create: { ...staffData, salonId: salon.id },
    });
    staffMap[s.slug] = member.id;

    // Remove any stale cross-segment service links on re-seed so Men & Women stay isolated
    await prisma.staffService.deleteMany({
      where: { staffId: member.id, service: { segment: { not: s.segment } } },
    });

    for (const slug of serviceSlugs) {
      await prisma.staffService.upsert({
        where: { staffId_serviceId: { staffId: member.id, serviceId: servicesMap[slug] } },
        update: {},
        create: { staffId: member.id, serviceId: servicesMap[slug] },
      });
    }

    for (let day = 0; day <= 6; day++) {
      const isWorking = day !== offDay;
      await prisma.staffSchedule.upsert({
        where: { staffId_dayOfWeek: { staffId: member.id, dayOfWeek: day } },
        update: {
          startTime: day === 0 ? "10:00" : "09:30",
          endTime: day >= 5 ? "20:30" : "19:30",
          isWorking,
        },
        create: {
          staffId: member.id,
          dayOfWeek: day,
          startTime: day === 0 ? "10:00" : "09:30",
          endTime: day >= 5 ? "20:30" : "19:30",
          isWorking,
        },
      });
    }

    const existingBreaks = await prisma.staffBreak.count({ where: { staffId: member.id } });
    if (existingBreaks === 0) {
      await prisma.staffBreak.create({
        data: {
          staffId: member.id,
          dayOfWeek: null,
          label: "Lunch Break",
          startTime: "13:30",
          endTime: "14:15",
          isActive: true,
        },
      });
    }
  }

  // Favorite service for customerOne
  await prisma.favoriteService.upsert({
    where: {
      userId_serviceId: {
        userId: customerOne.id,
        serviceId: servicesMap["glass-skin-hydra-sculpt"],
      },
    },
    update: {},
    create: {
      userId: customerOne.id,
      serviceId: servicesMap["glass-skin-hydra-sculpt"],
    },
  });

  // Coupons
  await prisma.coupon.upsert({
    where: { salonId_code: { salonId: salon.id, code: "WELCOME15" } },
    update: { isActive: true, segment: GenderSegment.WOMEN },
    create: {
      salonId: salon.id,
      segment: GenderSegment.WOMEN,
      code: "WELCOME15",
      title: "First Visit Women's Privilege",
      description: "15% off your first women's ritual booking up to ₹500.",
      discountType: DiscountType.PERCENT,
      discountValue: 15,
      minOrderPaise: 100000,
      maxDiscountPaise: 50000,
      usageLimit: 500,
      isActive: true,
    },
  });

  await prisma.coupon.upsert({
    where: { salonId_code: { salonId: salon.id, code: "GLOW300" } },
    update: { isActive: true, segment: GenderSegment.WOMEN },
    create: {
      salonId: salon.id,
      segment: GenderSegment.WOMEN,
      code: "GLOW300",
      title: "Botanical Glow Credit",
      description: "Flat ₹300 off women's skin or ritual bookings above ₹2,000.",
      discountType: DiscountType.FLAT,
      discountValue: 30000,
      minOrderPaise: 200000,
      usageLimit: 200,
      isActive: true,
    },
  });

  await prisma.coupon.upsert({
    where: { salonId_code: { salonId: salon.id, code: "GENT15" } },
    update: { isActive: true, segment: GenderSegment.MEN },
    create: {
      salonId: salon.id,
      segment: GenderSegment.MEN,
      code: "GENT15",
      title: "Men's Grooming Privilege",
      description: "15% off men's haircut, beard & grooming bookings above ₹700.",
      discountType: DiscountType.PERCENT,
      discountValue: 15,
      minOrderPaise: 70000,
      maxDiscountPaise: 40000,
      usageLimit: 500,
      isActive: true,
    },
  });

  await prisma.coupon.upsert({
    where: { salonId_code: { salonId: salon.id, code: "GROOM250" } },
    update: { isActive: true, segment: GenderSegment.MEN },
    create: {
      salonId: salon.id,
      segment: GenderSegment.MEN,
      code: "GROOM250",
      title: "Men's Detox & Scalp Credit",
      description: "Flat ₹250 off men's grooming orders above ₹1,500.",
      discountType: DiscountType.FLAT,
      discountValue: 25000,
      minOrderPaise: 150000,
      usageLimit: 250,
      isActive: true,
    },
  });

  // Sample upcoming & completed appointments
  const now = new Date();
  const tomorrow = new Date(now);
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  // 11:00 AM IST = 05:30 UTC
  tomorrow.setUTCHours(5, 30, 0, 0);

  const tomorrowEnd = new Date(tomorrow.getTime() + 60 * 60 * 1000);
  const tomorrowBufferEnd = new Date(tomorrowEnd.getTime() + 10 * 60 * 1000);

  const pastDate = new Date(now);
  pastDate.setUTCDate(pastDate.getUTCDate() - 5);
  pastDate.setUTCHours(6, 0, 0, 0);
  const pastEnd = new Date(pastDate.getTime() + 75 * 60 * 1000);
  const pastBufferEnd = new Date(pastEnd.getTime() + 10 * 60 * 1000);

  const pastAppt = await prisma.appointment.upsert({
    where: { salonId_bookingCode: { salonId: salon.id, bookingCode: "SLN-2026-1001" } },
    update: {},
    create: {
      bookingCode: "SLN-2026-1001",
      salonId: salon.id,
      segment: GenderSegment.WOMEN,
      customerId: customerOne.id,
      staffId: staffMap["meera-nair"],
      customerName: customerOne.name,
      customerEmail: customerOne.email,
      customerPhone: customerOne.phone ?? "+919900112233",
      startAt: pastDate,
      endAt: pastEnd,
      bufferEndAt: pastBufferEnd,
      timezone: "Asia/Kolkata",
      status: AppointmentStatus.COMPLETED,
      paymentMode: PaymentMode.ONLINE_FULL,
      subtotalPaise: 310000,
      discountPaise: 0,
      totalPaise: 310000,
      amountPaidPaise: 310000,
      amountDuePaise: 0,
      services: {
        create: {
          serviceId: servicesMap["glass-skin-hydra-sculpt"],
          serviceName: "Glass-Skin Hydra Sculpt Facial",
          durationMin: 75,
          pricePaise: 360000,
          discountPricePaise: 310000,
        },
      },
      payments: {
        create: {
          provider: PaymentProvider.RAZORPAY,
          paymentType: PaymentType.FULL,
          status: PaymentStatus.CAPTURED,
          amountPaise: 310000,
          currency: "INR",
          receiptNumber: "RCPT-2026-1001",
          paidAt: pastDate,
        },
      },
    },
  });

  await prisma.appointment.upsert({
    where: { salonId_bookingCode: { salonId: salon.id, bookingCode: "SLN-2026-1002" } },
    update: {},
    create: {
      bookingCode: "SLN-2026-1002",
      salonId: salon.id,
      segment: GenderSegment.WOMEN,
      customerId: customerOne.id,
      staffId: staffMap["aarav-mehta"],
      customerName: customerOne.name,
      customerEmail: customerOne.email,
      customerPhone: customerOne.phone ?? "+919900112233",
      startAt: tomorrow,
      endAt: tomorrowEnd,
      bufferEndAt: tomorrowBufferEnd,
      timezone: "Asia/Kolkata",
      status: AppointmentStatus.CONFIRMED,
      paymentMode: PaymentMode.PAY_AT_SALON,
      subtotalPaise: 150000,
      discountPaise: 0,
      totalPaise: 150000,
      amountPaidPaise: 0,
      amountDuePaise: 150000,
      services: {
        create: {
          serviceId: servicesMap["signature-atelier-haircut-blowout"],
          serviceName: "Signature Atelier Cut & Blowout",
          durationMin: 60,
          pricePaise: 180000,
          discountPricePaise: 150000,
        },
      },
      payments: {
        create: {
          provider: PaymentProvider.SALON_CASH,
          paymentType: PaymentType.FULL,
          status: PaymentStatus.PENDING,
          amountPaise: 150000,
          currency: "INR",
          receiptNumber: "RCPT-2026-1002",
        },
      },
    },
  });

  await prisma.appointment.upsert({
    where: { salonId_bookingCode: { salonId: salon.id, bookingCode: "SLN-2026-1003" } },
    update: {},
    create: {
      bookingCode: "SLN-2026-1003",
      salonId: salon.id,
      segment: GenderSegment.MEN,
      customerId: customerTwo.id,
      staffId: staffMap["vikram-rathore"],
      customerName: customerTwo.name,
      customerEmail: customerTwo.email,
      customerPhone: customerTwo.phone ?? "+919900112244",
      startAt: new Date(tomorrow.getTime() + 90 * 60 * 1000),
      endAt: new Date(tomorrow.getTime() + 135 * 60 * 1000),
      bufferEndAt: new Date(tomorrow.getTime() + 145 * 60 * 1000),
      timezone: "Asia/Kolkata",
      status: AppointmentStatus.CONFIRMED,
      paymentMode: PaymentMode.PAY_AT_SALON,
      subtotalPaise: 79900,
      discountPaise: 0,
      totalPaise: 79900,
      amountPaidPaise: 0,
      amountDuePaise: 79900,
      services: {
        create: {
          serviceId: servicesMap["men-executive-taper-haircut"],
          serviceName: "Executive Taper & Style Cut",
          durationMin: 45,
          pricePaise: 95000,
          discountPricePaise: 79900,
        },
      },
      payments: {
        create: {
          provider: PaymentProvider.SALON_CASH,
          paymentType: PaymentType.FULL,
          status: PaymentStatus.PENDING,
          amountPaise: 79900,
          currency: "INR",
          receiptNumber: "RCPT-2026-1003",
        },
      },
    },
  });

  // Reviews
  const existingReviews = await prisma.review.count();
  if (existingReviews === 0) {
    await prisma.review.createMany({
      data: [
        {
          salonId: salon.id,
          userId: customerOne.id,
          appointmentId: pastAppt.id,
          serviceId: servicesMap["glass-skin-hydra-sculpt"],
          staffId: staffMap["meera-nair"],
          authorName: "Ananya Sharma",
          rating: 5,
          comment:
            "Booked in under a minute on my phone. Meera's lymphatic facial left my skin glowing without any irritation, and the space feels so calm.",
          isVerified: true,
          isPublished: true,
        },
        {
          salonId: salon.id,
          userId: customerTwo.id,
          serviceId: servicesMap["signature-atelier-haircut-blowout"],
          staffId: staffMap["aarav-mehta"],
          authorName: "Rohan Verma",
          rating: 5,
          comment:
            "Zero waiting time — Aarav started right on my slot. Easily the cleanest haircut and scalp ritual in Indiranagar.",
          isVerified: true,
          isPublished: true,
        },
        {
          salonId: salon.id,
          serviceId: servicesMap["biab-architectural-manicure"],
          staffId: staffMap["sana-kapoor"],
          authorName: "Kavya Iyer",
          rating: 5,
          comment:
            "My BIAB manicure still looks brand new after three weeks. Transparent pricing and zero pushy upsells.",
          isVerified: true,
          isPublished: true,
        },
      ],
    });
  }

  // CMS Pages & Sections
  const cmsPagesData = [
    {
      slug: "home",
      title: "Home",
      seoTitle: "Atelier Luxe Salon | Quiet Luxury Hair, Skin & Nail Booking",
      seoDescription:
        "Book precision haircuts, clinical botanical facials, and BIAB nail rituals online with real-time stylist availability.",
      content: {
        heroHeadline: "Effortless rituals, booked in seconds.",
        heroSubheadline:
          "Precision hair artistry, clinical botanical skin care, and serene BIAB nail craft — with live stylist slots and instant confirmation.",
        heroCtaText: "Book Appointment",
        heroImageUrl: "/images/salon/hero-interior.png",
        offerBadge: "First Visit Privilege",
        offerTitle: "15% off your first ritual",
        offerCode: "WELCOME15",
        offerDescription: "Apply WELCOME15 at checkout on any service above ₹1,000.",
      },
    },
    {
      slug: "about",
      title: "About Atelier Luxe",
      seoTitle: "About Us | Atelier Luxe Salon",
      seoDescription: "Discover our philosophy, artisans, and calm studio architecture.",
      content: {
        headline: "Designed for unhurried care.",
        story:
          "Founded in Bengaluru, Atelier Luxe strips away the rush of traditional salons. Every appointment begins with a diagnostic consultation, zero double-booking, and clean botanical formulations.",
        values: [
          { title: "Zero Rush Scheduling", body: "Built-in buffer time between every appointment." },
          { title: "Clean Formulations", body: "Ammonia-free glosses and barrier-safe clinical skincare." },
          { title: "Transparent Pricing", body: "Clear duration, honest rates, and instant digital receipts." },
        ],
      },
    },
    {
      slug: "faq",
      title: "Frequently Asked Questions",
      seoTitle: "FAQ | Atelier Luxe Salon",
      seoDescription: "Booking, rescheduling, payment, and cancellation policy answers.",
      content: {
        items: [
          {
            question: "How far in advance can I cancel or reschedule?",
            answer:
              "You can reschedule or cancel free of charge up to 4 hours before your appointment directly from My Bookings.",
          },
          {
            question: "Can I pay at the salon instead of online?",
            answer:
              "Yes. You can choose full online payment via Razorpay, a 30% booking advance, or Pay at Salon.",
          },
          {
            question: "What if I have no stylist preference?",
            answer:
              "Select 'Any Available Stylist' in Step 2 and our slot engine will match you with the best qualified artist for your time.",
          },
        ],
      },
    },
    {
      slug: "privacy",
      title: "Privacy Policy",
      seoTitle: "Privacy Policy | Atelier Luxe Salon",
      seoDescription: "How Atelier Luxe collects, secures, and uses your booking data.",
      content: {
        lastUpdated: "2026-12-01",
        sections: [
          {
            heading: "Data We Collect",
            body: "We store your name, contact details, appointment preferences, and payment status strictly to manage bookings, receipts, and reminders.",
          },
          {
            heading: "Payment Security",
            body: "All online payments are processed via Razorpay with server-side HMAC signature verification. We never store raw card or UPI credentials.",
          },
        ],
      },
    },
    {
      slug: "terms",
      title: "Terms & Conditions",
      seoTitle: "Terms & Conditions | Atelier Luxe Salon",
      seoDescription: "Appointment terms, cancellations, and salon etiquette.",
      content: {
        lastUpdated: "2026-12-01",
        sections: [
          {
            heading: "Arrivals & Grace Period",
            body: "Please arrive 5 minutes before your slot. Delays beyond 15 minutes may require shortening or rescheduling your service.",
          },
          {
            heading: "Refunds",
            body: "Prepaid bookings cancelled at least 4 hours before start time are eligible for a full refund to the original payment method.",
          },
        ],
      },
    },
  ];

  for (const page of cmsPagesData) {
    await prisma.cmsPage.upsert({
      where: { salonId_slug: { salonId: salon.id, slug: page.slug } },
      update: { ...page, salonId: salon.id },
      create: { ...page, salonId: salon.id },
    });
  }

  const homeSections = [
    {
      pageSlug: "home",
      segment: null,
      key: "hero",
      title: "Effortless rituals, booked in seconds.",
      subtitle:
        "Precision hair artistry, clinical botanical skin care, and tailored grooming — with live stylist slots.",
      badge: "Indiranagar • Bengaluru",
      ctaText: "Book Appointment",
      ctaHref: "/book",
      imageUrl: "/images/salon/hero-interior.png",
      sortOrder: 1,
      data: { secondaryCtaText: "Explore Services", secondaryCtaHref: "/services" },
    },
    {
      pageSlug: "home",
      segment: GenderSegment.WOMEN,
      key: "special_offer",
      title: "15% off your first women's ritual",
      subtitle: "Use code WELCOME15 during checkout on any women's booking above ₹1,000.",
      badge: "Women's Privilege",
      ctaText: "Claim & Book",
      ctaHref: "/book?gender=women",
      imageUrl: "/images/salon/service-facial.png",
      sortOrder: 2,
      data: { couponCode: "WELCOME15" },
    },
    {
      pageSlug: "home",
      segment: GenderSegment.MEN,
      key: "special_offer_men",
      title: "15% off your first men's grooming session",
      subtitle: "Use code GENT15 during checkout on haircuts, beard sculpts & detox facials above ₹700.",
      badge: "Men's Privilege",
      ctaText: "Claim & Book",
      ctaHref: "/book?gender=men",
      imageUrl: "/images/salon/service-men-grooming.png",
      sortOrder: 3,
      data: { couponCode: "GENT15" },
    },
    {
      pageSlug: "home",
      segment: null,
      key: "gallery",
      title: "Inside the Studio",
      subtitle: "Warm limestone, daylight stations, and calm private treatment suites.",
      badge: "Atelier Space",
      ctaText: "Book a Visit",
      ctaHref: "/book",
      imageUrl: "/images/salon/hero-interior.png",
      sortOrder: 4,
      data: {
        images: [
          { url: "/images/salon/hero-interior.png", caption: "Main Styling Suite" },
          { url: "/images/salon/gender-men.png", caption: "Private Men's Lounge" },
          { url: "/images/salon/service-facial.png", caption: "Botanical Skin Bar" },
          { url: "/images/salon/service-nails.png", caption: "Minimalist Nail Lounge" },
        ],
      },
    },
  ];

  for (const sec of homeSections) {
    await prisma.cmsSection.upsert({
      where: {
        salonId_pageSlug_key: { salonId: salon.id, pageSlug: sec.pageSlug, key: sec.key },
      },
      update: { ...sec, salonId: salon.id },
      create: { ...sec, salonId: salon.id },
    });
  }

  // Media library initial records
  const mediaSeed = [
    {
      title: "Atelier Luxe Main Studio",
      altText: "Minimalist luxury salon interior with travertine and oak stations",
      folder: "studio",
      url: "/images/salon/hero-interior.png",
      publicId: "local-hero-interior",
      provider: MediaProvider.LOCAL,
      mimeType: "image/png",
    },
    {
      title: "Men's Grooming Suite",
      altText: "Modern men's salon suite with leather barber chair",
      folder: "studio",
      url: "/images/salon/gender-men.png",
      publicId: "local-gender-men",
      provider: MediaProvider.LOCAL,
      mimeType: "image/png",
    },
    {
      title: "Men's Precision Cut & Beard",
      altText: "Men's haircut and beard grooming",
      folder: "services",
      url: "/images/salon/service-men-grooming.png",
      publicId: "local-service-men-grooming",
      provider: MediaProvider.LOCAL,
      mimeType: "image/png",
    },
    {
      title: "Hair Artistry Showcase",
      altText: "Glossy dimensional hair styling",
      folder: "services",
      url: "/images/salon/service-hair.png",
      publicId: "local-service-hair",
      provider: MediaProvider.LOCAL,
      mimeType: "image/png",
    },
    {
      title: "Botanical Facial Ritual",
      altText: "Serums and warm linen on travertine stone",
      folder: "services",
      url: "/images/salon/service-facial.png",
      publicId: "local-service-facial",
      provider: MediaProvider.LOCAL,
      mimeType: "image/png",
    },
    {
      title: "BIAB Neutral Manicure",
      altText: "Minimalist neutral gel manicure",
      folder: "services",
      url: "/images/salon/service-nails.png",
      publicId: "local-service-nails",
      provider: MediaProvider.LOCAL,
      mimeType: "image/png",
    },
  ];

  for (const item of mediaSeed) {
    await prisma.media.upsert({
      where: { salonId_publicId: { salonId: salon.id, publicId: item.publicId } },
      update: { ...item, salonId: salon.id },
      create: { ...item, salonId: salon.id, createdById: adminUser.id },
    });
  }

  // Settings
  const settingsSeed = [
    {
      key: "theme",
      value: {
        primaryColor: "#1C1917",
        accentColor: "#B45309",
        surfaceTint: "#FAF9F7",
        borderRadius: "1rem",
      },
    },
    {
      key: "social_links",
      value: {
        instagram: "https://instagram.com/atelierluxe.salon",
        facebook: "",
        youtube: "",
        whatsapp: "https://wa.me/919845001100",
      },
    },
    {
      key: "seo",
      value: {
        titleTemplate: "%s | Atelier Luxe Salon",
        defaultDescription:
          "Book luxury hair, skin, grooming, and nail appointments online with real-time slot availability.",
      },
    },
    {
      key: "notifications",
      value: {
        emailEnabled: true,
        smsOtpEnabled: true,
        webPushEnabled: true,
        reminderHoursBefore: 3,
      },
    },
  ];

  for (const setting of settingsSeed) {
    await prisma.setting.upsert({
      where: { salonId_key: { salonId: salon.id, key: setting.key } },
      update: { value: setting.value },
      create: { ...setting, salonId: salon.id },
    });
  }

  // Sample in-app notification for customerOne
  const existingNotifs = await prisma.notification.count({ where: { userId: customerOne.id } });
  if (existingNotifs === 0) {
    await prisma.notification.create({
      data: {
        salonId: salon.id,
        userId: customerOne.id,
        channel: NotificationChannel.IN_APP,
        type: NotificationType.BOOKING_CONFIRMED,
        title: "Appointment Confirmed — SLN-2026-1002",
        body: "Your Signature Atelier Cut & Blowout with Aarav Mehta is scheduled for tomorrow at 11:00 AM.",
        status: NotificationStatus.SENT,
        sentAt: new Date(),
      },
    });
  }

  console.log("Seed completed successfully.");
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
