import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from '../src/platform/config/env.js';
import { connectMongo, disconnectMongo } from '../src/platform/db/mongo.js';
import { FoodRestaurant } from '../src/verticals/food/domains/restaurants/restaurant.model.js';
import { FoodRestaurantCommission } from '../src/verticals/food/domains/admin/restaurantCommission.model.js';
import { FoodZone } from '../src/verticals/food/domains/admin/pricingConfig.models.js';
import { FoodCategory } from '../src/verticals/food/domains/menu/category.model.js';
import { FoodItem } from '../src/verticals/food/domains/menu/food.model.js';
import { hashPassword } from '../src/core/identity/password.js';
import { detectZoneId } from '../src/core/zones/geo.js';
import { fileStorage } from '../src/core/files/storage.js';

/**
 * Dev-only: five APPROVED demo restaurants in the Indore city zone ("indore", the city-wide polygon), five dishes each, every dish with
 * a real photo (Wikimedia Commons, free licences; authors and licences in seedData/indoreFive/credits.json).
 *   node scripts/seedIndoreFive.js                       add them, pictures stored on THIS machine's disk
 *   node scripts/seedIndoreFive.js --api <base>          add them, pictures uploaded to the server at <base> (e.g. http://host:5200/api/v1),
 *                                                        so the live apps can show them. Needs SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD.
 *   node scripts/seedIndoreFive.js --fix-photos --api <base>   upload the pictures again to <base> and repoint the five (and their dishes and
 *                                                        categories) at them; for when they were stored on a different machine
 *   node scripts/seedIndoreFive.js --remove              take exactly these five (their dishes, and the five categories when unused) out again
 * Safe to run again: a restaurant that exists is left alone.
 *
 * Names, owners, phones, PAN, FSSAI and bank details are made up. Areas and map positions are real places in Indore.
 * Each restaurant signs in to the web portal with owner@<name>.seed.superapp.dev and the password below.
 */
const PORTAL_PASSWORD = 'Restaurant@123';
const DATA = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'seedData/indoreFive');
const ALL_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const ZONE_NAME = 'indore'; // the city-wide polygon (not the 5 km "Indore" circle)

// d(name, price, veg, image, description, { off: discount %, sizes: [[label, price]...], rec })
const d = (name, price, veg, image, description, o = {}) => ({ name, price, veg, image, description, ...o });

export const FIVE = [
    {
        name: 'Annapurna South Express', owner: 'Lakshmi Iyer', area: 'Sapna Sangeeta', address: '18, Sapna Sangeeta Road', landmark: 'Near Sapna Sangeeta Square', pincode: '452001',
        lat: 22.7046, lng: 75.8655, cuisines: ['South Indian', 'Breakfast', 'Beverages'], veg: true, open: '07:00', close: '22:30', minutes: 25, rating: 4.4, ratings: 1260,
        category: 'South Indian', offer: '20% OFF up to ₹50',
        dishes: [
            d('Masala Dosa', 120, true, 'masala-dosa', 'Crisp rice-lentil crepe filled with spiced potato, served with coconut chutney and sambar.', { off: 15, rec: true }),
            d('Idli Sambar (4 pcs)', 90, true, 'idli-sambar', 'Soft steamed rice cakes with hot sambar and coconut chutney.'),
            d('Medu Vada (3 pcs)', 100, true, 'medu-vada', 'Golden urad dal fritters, crisp outside and fluffy inside, with sambar and chutneys.', { off: 10 }),
            d('Onion Tomato Uttapam', 140, true, 'uttapam', 'Thick rice pancake topped with onion, tomato, green chilli and coriander.'),
            d('Filter Coffee', 50, true, 'filter-coffee', 'Strong South Indian decoction coffee with frothy hot milk, served in a dabarah.', { sizes: [['Regular', 50], ['Large', 80]] }),
        ],
    },
    {
        name: 'Dragon Bowl Chinese Kitchen', owner: 'Karan Chawla', area: 'Vijay Nagar', address: '42, Scheme 54, Vijay Nagar', landmark: 'Near Vijay Nagar Square', pincode: '452010',
        lat: 22.7533, lng: 75.8937, cuisines: ['Chinese', 'Momos', 'Asian'], veg: false, open: '12:00', close: '23:30', minutes: 30, rating: 4.2, ratings: 870,
        category: 'Chinese', offer: 'Free delivery above ₹299',
        dishes: [
            d('Veg Hakka Noodles', 170, true, 'hakka-noodles', 'Wok-tossed noodles with cabbage, carrot, capsicum and spring onion.', { off: 10 }),
            d('Chilli Paneer Dry', 230, true, 'chilli-paneer', 'Crispy paneer tossed with capsicum and onion in a spicy soy-chilli glaze.', { rec: true }),
            d('Gobi Manchurian Dry', 190, true, 'veg-manchurian', 'Fried cauliflower florets in a tangy garlic-soy Manchurian sauce.', { off: 12 }),
            d('Chilli Chicken Fried Rice', 260, false, 'fried-rice', 'Egg fried rice with peas and spring onion, topped with chilli chicken.', { rec: true }),
            d('Veg Steamed Momos', 120, true, 'momos', 'Thin-skinned dumplings filled with vegetables, with spicy red momo chutney.', { sizes: [['6 pcs', 120], ['10 pcs', 180]] }),
        ],
    },
    {
        name: 'Crust & Co. Pizzeria', owner: 'Riya Malhotra', area: 'Palasia', address: '9, AB Road, New Palasia', landmark: 'Near Palasia Square', pincode: '452001',
        lat: 22.7244, lng: 75.8839, cuisines: ['Pizza', 'Italian', 'Desserts'], veg: true, open: '11:00', close: '23:30', minutes: 30, rating: 4.3, ratings: 990,
        category: 'Pizza & Pasta', offer: 'Buy 1 Get 1 on Wednesdays',
        dishes: [
            d('Margherita Pizza', 249, true, 'margherita-pizza', 'Wood-fired base with San Marzano tomato sauce, fresh mozzarella and basil.', { sizes: [['Regular 8"', 249], ['Medium 10"', 399], ['Large 12"', 549]], rec: true }),
            d('Garden Veggie Pizza', 299, true, 'veg-pizza', 'Loaded with sweet corn, olives, capsicum, red paprika and mozzarella.', { sizes: [['Regular 8"', 299], ['Medium 10"', 449], ['Large 12"', 599]], off: 15 }),
            d('Cheese Garlic Bread', 150, true, 'garlic-bread', 'Toasted bread with garlic butter, herbs and melted mozzarella.'),
            d('Penne Arrabbiata', 260, true, 'penne-pasta', 'Penne in a spicy tomato, garlic and red chilli sauce with parmesan.', { off: 10 }),
            d('Walnut Brownie', 120, true, 'brownie', 'Fudgy chocolate brownie topped with crunchy walnuts.'),
        ],
    },
    {
        name: 'Bhawarkua Chaat Corner', owner: 'Sanjay Agrawal', area: 'Bhawarkua', address: '5, Bhawarkua Main Road', landmark: 'Near Bhawarkua Square', pincode: '452001',
        lat: 22.6935, lng: 75.8668, cuisines: ['Chaat', 'Street Food', 'Snacks'], veg: true, open: '10:00', close: '23:00', minutes: 20, rating: 4.5, ratings: 2140,
        category: 'Chaat & Street Food',
        dishes: [
            d('Pani Puri (8 pcs)', 50, true, 'pani-puri', 'Crisp puris filled with potato and onion, with tangy mint-tamarind pani.', { rec: true }),
            d('Bhel Puri', 70, true, 'bhel-puri', 'Puffed rice tossed with sev, onion, tomato and sweet-spicy chutneys.'),
            d('Pav Bhaji', 130, true, 'pav-bhaji', 'Buttery mashed vegetable bhaji with two toasted pavs, onion and lemon.', { off: 10, rec: true }),
            d('Vada Pav (2 pcs)', 60, true, 'vada-pav', 'Spiced potato vada in a soft pav with dry garlic chutney and fried chilli.'),
            d('Samosa (2 pcs)', 40, true, 'samosa', 'Flaky samosas stuffed with spiced potato and peas, with green and red chutney.'),
        ],
    },
    {
        name: 'Nawabi Biryani & Kebab House', owner: 'Imran Qureshi', area: 'Scheme No. 54', address: '27, AB Road, Scheme 54', landmark: 'Near Bombay Hospital Square', pincode: '452010',
        lat: 22.7505, lng: 75.8885, cuisines: ['Biryani', 'Mughlai', 'Kebabs'], veg: false, open: '12:00', close: '23:59', minutes: 35, rating: 4.3, ratings: 1580,
        category: 'Biryani & Kebabs', offer: '15% OFF up to ₹100',
        dishes: [
            d('Hyderabadi Chicken Biryani', 260, false, 'chicken-biryani', 'Long-grain basmati and marinated chicken cooked on dum with saffron and fried onion.', { sizes: [['Half', 260], ['Full', 420]], off: 12, rec: true }),
            d('Mutton Seekh Kebab (4 pcs)', 280, false, 'seekh-kebab', 'Minced mutton with ginger, green chilli and spices, grilled on skewers, with mint chutney.'),
            d('Chicken Shawarma Roll', 150, false, 'shawarma', 'Grilled chicken, garlic toum and pickled veggies wrapped in a soft rumali.', { off: 10 }),
            d('Tandoori Chicken', 280, false, 'tandoori-chicken', 'Chicken on the bone in the classic red tandoori marinade, smoky from the clay oven.', { sizes: [['Half', 280], ['Full', 480]], rec: true }),
            d('Shahi Kheer', 90, true, 'kheer', 'Slow-cooked rice pudding with saffron, cardamom, dry fruits and rose petals.'),
        ],
    },
];

const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const phoneOf = (i) => `97700200${String(11 + i).padStart(2, '0')}`; // 9770020011 ... 9770020015
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const panOf = (i) => `${LETTERS[(i * 5 + 2) % 24]}${LETTERS[(i * 7 + 3) % 24]}${LETTERS[(i * 3 + 4) % 24]}PZ${String(5200 + i * 41).padStart(4, '0')}${LETTERS[(i * 11 + 5) % 24]}`;
const arg = (name) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : undefined; };

/** Where the pictures go: this machine's disk, or the server at --api (its upload endpoint, signed in as an admin). */
const makeStore = async (api) => {
    const stored = new Map();
    let put;
    if (!api) {
        put = async (buffer) => (await fileStorage.put({ buffer, folder: 'restaurant/menu', visibility: 'public' })).url;
    } else {
        const email = process.env.SEED_ADMIN_EMAIL; const password = process.env.SEED_ADMIN_PASSWORD;
        if (!email || !password) throw new Error('--api needs SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD (an admin of that server).');
        const login = await fetch(`${api}/food/auth/admin/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
        const token = (await login.json().catch(() => ({})))?.data?.accessToken;
        if (!login.ok || !token) throw new Error(`Could not sign in to ${api} as ${email} (HTTP ${login.status}).`);
        put = async (buffer, name) => {
            const form = new FormData();
            form.append('folder', 'restaurant/menu');
            form.append('file', new Blob([buffer], { type: 'image/webp' }), `${name}.webp`);
            const res = await fetch(`${api}/uploads/image`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form });
            const url = (await res.json().catch(() => ({})))?.data?.url;
            if (!res.ok || !url) throw new Error(`Upload of ${name} failed (HTTP ${res.status}).`);
            // keep the link relative, so it follows whichever host the app talks to
            return url.replace(/^https?:\/\/[^/]+/, '');
        };
    }
    return async (key) => {
        if (!stored.has(key)) stored.set(key, await put(await fs.readFile(path.join(DATA, 'images', `${key}.webp`)), key));
        return stored.get(key);
    };
};

const run = async () => {
    if (config.nodeEnv === 'production') throw new Error('seedIndoreFive is for development only and refuses to run in production');
    const remove = process.argv.includes('--remove');
    await connectMongo();
    const phones = FIVE.map((_, i) => phoneOf(i));

    if (remove) {
        const ids = (await FoodRestaurant.find({ ownerPhone: { $in: phones } }).select('_id').lean()).map((x) => x._id);
        const items = await FoodItem.deleteMany({ restaurantId: { $in: ids } });
        await FoodRestaurantCommission.deleteMany({ restaurantId: { $in: ids } });
        const gone = await FoodRestaurant.deleteMany({ _id: { $in: ids } });
        let cats = 0;
        for (const name of new Set(FIVE.map((x) => x.category))) {
            const row = await FoodCategory.findOne({ name, restaurantId: { $exists: false }, parentId: { $exists: false } }).lean();
            if (row && !(await FoodItem.exists({ categoryId: row._id }))) { await FoodCategory.deleteOne({ _id: row._id }); cats += 1; }
        }
        console.log(`Removed ${gone.deletedCount} restaurant(s), ${items.deletedCount} dish(es), ${cats} categor(ies).`);
        return;
    }

    if (process.argv.includes('--fix-photos')) {
        // the five exist but their pictures are on another machine: upload them again (to --api) and point every link at the new copies
        const store = await makeStore(arg('--api'));
        let rests = 0; let items = 0;
        for (const [i, x] of FIVE.entries()) {
            const rest = await FoodRestaurant.findOne({ ownerPhone: phoneOf(i), deletedAt: null }).select('_id').lean();
            if (!rest) { console.warn(`  ! ${x.name} is not there; run without --fix-photos to add it.`); continue; }
            const photos = await Promise.all(x.dishes.map((dish) => store(dish.image)));
            await FoodRestaurant.updateOne({ _id: rest._id }, { $set: { profileImage: photos[0], coverImage: photos[0], coverImages: photos.slice(0, 3), galleryImages: photos.slice(1), menuImages: [photos[0]] } });
            for (const [n, dish] of x.dishes.entries()) items += (await FoodItem.updateOne({ restaurantId: rest._id, name: dish.name }, { $set: { image: photos[n], images: [photos[n]] } })).modifiedCount;
            await FoodCategory.updateOne({ name: x.category, restaurantId: { $exists: false }, parentId: { $exists: false } }, { $set: { image: photos[0] } });
            rests += 1;
            console.log(`  ~ ${x.name}: photos replaced`);
        }
        console.log(`Photos fixed for ${rests} restaurant(s), ${items} dish(es).`);
        return;
    }

    // every position must land in the city zone (where zones overlap, the one a customer there is served by) before anything is written
    const zones = await FoodZone.find({ isActive: true }).lean();
    const zone = zones.find((z) => z.name === ZONE_NAME);
    if (!zone) throw new Error(`There is no active "${ZONE_NAME}" zone.`);
    for (const x of FIVE) {
        const got = detectZoneId(zones, [x.lng, x.lat]);
        if (String(got) !== String(zone._id)) throw new Error(`${x.name} (${x.area}) is not served by the "${ZONE_NAME}" zone; nothing was written.`);
    }

    const store = await makeStore(arg('--api'));
    const passwordHash = await hashPassword(PORTAL_PASSWORD);

    await FoodRestaurant.init();
    let added = 0; let skipped = 0; let dishes = 0;
    for (const [i, x] of FIVE.entries()) {
        const phone = phoneOf(i);
        if (await FoodRestaurant.exists({ ownerPhone: phone, deletedAt: null })) { skipped += 1; continue; }

        // one shared, approved category per cuisine (it also shows in the customer app's category rail), pictured with the first dish
        let cat = await FoodCategory.findOne({ name: x.category, restaurantId: { $exists: false }, parentId: { $exists: false } });
        if (!cat) cat = await FoodCategory.create({ name: x.category, image: await store(x.dishes[0].image), foodTypeScope: x.veg ? 'Veg' : 'Both', isActive: true, sortOrder: 50 + i, approvalStatus: 'approved', isApproved: true, approvedAt: new Date() });

        const photos = await Promise.all(x.dishes.map((dish) => store(dish.image)));
        const now = new Date();
        const full = `${x.address}, ${x.area}, Indore, Madhya Pradesh ${x.pincode}`;
        const rest = await FoodRestaurant.create({
            restaurantName: x.name, ownerName: x.owner, ownerEmail: `owner@${slug(x.name)}.seed.superapp.dev`,
            ownerPhone: phone, primaryContactNumber: phone, pureVegRestaurant: x.veg,
            addressLine1: x.address, area: x.area, city: 'Indore', state: 'Madhya Pradesh', pincode: x.pincode, landmark: x.landmark,
            location: { type: 'Point', coordinates: [x.lng, x.lat], latitude: x.lat, longitude: x.lng, formattedAddress: full, addressLine1: x.address, area: x.area, city: 'Indore', state: 'Madhya Pradesh', pincode: x.pincode, landmark: x.landmark },
            zoneId: zone._id,
            cuisines: x.cuisines, openingTime: x.open, closingTime: x.close, openDays: ALL_DAYS,
            estimatedDeliveryTime: `${x.minutes}-${x.minutes + 10} mins`, estimatedDeliveryTimeMinutes: x.minutes,
            panNumber: panOf(i), nameOnPan: x.owner, gstRegistered: true, gstNumber: `23${panOf(i)}1Z5`, gstLegalName: x.name, gstAddress: `${x.address}, Indore`,
            fssaiNumber: `21524010000${String(211 + i).padStart(3, '0')}`, fssaiExpiry: new Date('2027-11-30'),
            accountNumber: `60${String(2000000000 + i * 7919).padStart(10, '0')}`, ifscCode: 'HDFC0001234', accountHolderName: x.owner, accountType: 'savings',
            profileImage: photos[0], coverImage: photos[0], coverImages: photos.slice(0, 3), galleryImages: photos.slice(1), menuImages: [photos[0]],
            rating: x.rating, totalRatings: x.ratings, ...(x.offer ? { offer: x.offer } : {}),
            isAcceptingOrders: true, status: 'approved', approvedAt: now, commissionPercent: 15, portalPassword: passwordHash, portalPasswordSetAt: now,
        });
        await FoodRestaurantCommission.create({ restaurantId: rest._id, defaultCommission: { type: 'percentage', value: 15 }, notes: 'Seeded' });

        for (const [n, dish] of x.dishes.entries()) {
            const k = 1 - (dish.off || 0) / 100;
            const sizes = dish.sizes?.map(([name, base]) => ({ name, basePrice: base, price: Math.round(base * k) }));
            const base = sizes ? Math.min(...sizes.map((s) => s.basePrice)) : dish.price;
            await FoodItem.create({
                restaurantId: rest._id, categoryId: cat._id, categoryName: cat.name, name: dish.name, description: dish.description,
                price: sizes ? Math.min(...sizes.map((s) => s.price)) : Math.round(base * k), basePrice: base, discountPercent: dish.off || 0,
                foodType: dish.veg ? 'Veg' : 'Non-Veg', image: photos[n], images: [photos[n]],
                variantsEnabled: Boolean(sizes), variants: sizes || [],
                preparationTime: '15-20 mins', isRecommended: Boolean(dish.rec), minOrderQuantity: 1, maxOrderQuantity: 0, isActive: true, isAvailable: true,
                packagingCharge: { isEnabled: true, amount: 10, unitsPerCharge: 1 },
                approvalStatus: 'approved', approvedAt: now,
            });
            dishes += 1;
        }
        added += 1;
        console.log(`  + ${x.name} (${x.area}): ${x.dishes.length} dishes`);
    }
    console.log(`Restaurants: ${added} added, ${skipped} already there. Dishes: ${dishes}.`);
    console.log(`Portal login for any of them: owner@<name>.seed.superapp.dev / ${PORTAL_PASSWORD}`);
};

run()
    .catch((err) => { console.error(err.message); process.exitCode = 1; })
    .finally(() => disconnectMongo());
