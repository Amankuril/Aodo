/**
 * Dev / test only: 10 APPROVED Dailyneeds (Quick Commerce) stores spread across Indore, each with 12 products, open and taking orders,
 * so the customer app's Dailyneeds tab, the store pages and the full order flow can be tried with several sellers.
 *   node scripts/seedQcIndoreStores.js            add (a store whose number already has a store is left alone)
 *   node scripts/seedQcIndoreStores.js --remove   remove exactly the stores, products and categories this script made
 *
 * Indore needs a Dailyneeds delivery zone: when there is none, one is made from the Food "indore" zone's outline (the admin drew it),
 * or a rough outline around the city centre when there is no Food zone either. Every store's position is checked against that zone.
 * Pictures: every product, category and store points at a picture that already ships in seed-assets/public/qc (committed, so every
 * server has it: the API copies seed-assets into its uploads when it starts). Nothing is uploaded, so the pictures show on the deployed
 * server too, not only on this machine. Sign in on the partner app with a store's number (6666666670 ... 6666666679) and the dev OTP.
 */
import mongoose from 'mongoose';
import { config } from '../src/platform/config/env.js';
import { connectMongo, disconnectMongo } from '../src/platform/db/mongo.js';
import { QCSeller } from '../src/verticals/quickCommerce/domains/restaurants/restaurant.model.js';
import { QCCategory } from '../src/verticals/quickCommerce/domains/menu/category.model.js';
import { QCItem } from '../src/verticals/quickCommerce/domains/menu/food.model.js';
import { QCZone } from '../src/verticals/quickCommerce/domains/admin/pricingConfig.models.js';
import { FoodRestaurant } from '../src/verticals/food/domains/restaurants/restaurant.model.js';
import { approveAll } from '../src/core/partners/documentChecks.js';
import { zoneContains } from '../src/core/zones/geo.js';

if (config.nodeEnv === 'production') { console.error('Dev only: refused in production.'); process.exit(1); }
const remove = process.argv.includes('--remove');
const TAG = 'seedQcIndore';
const ZONE_NAME = 'Indore';

// [category, colour (the store logo), [name, brand, unit, mrp, price]...]. Every product here has a picture in PHOTOS.
const CATALOGUE = {
    fruitveg: ['Fruits & Vegetables', '#2e9e5b', [
        ['Onion', 'Fresh', '1 kg', 45, 38], ['Potato', 'Fresh', '1 kg', 40, 32], ['Tomato', 'Fresh', '500 g', 35, 28], ['Green Chilli', 'Fresh', '100 g', 20, 15],
        ['Coriander Leaves', 'Fresh', '100 g', 15, 12], ['Banana (Robusta)', 'Fresh', '6 pcs', 50, 42], ['Apple (Shimla)', 'Fresh', '4 pcs', 160, 139], ['Lemon', 'Fresh', '4 pcs', 25, 20],
        ['Cauliflower', 'Fresh', '1 pc', 40, 32], ['Spinach (Palak)', 'Fresh', '250 g', 25, 20], ['Mango (Alphonso)', 'Fresh', '4 pcs', 240, 210],
    ]],
    dairy: ['Dairy, Bread & Eggs', '#3b82c4', [
        ['Amul Taaza Milk', 'Amul', '500 ml', 29, 28], ['Amul Gold Milk', 'Amul', '1 L', 68, 66], ['Amul Butter', 'Amul', '100 g', 58, 56], ['Mother Dairy Curd', 'Mother Dairy', '400 g', 40, 38],
        ['Paneer', 'Amul', '200 g', 95, 88], ['Brown Bread', 'Harvest Gold', '400 g', 50, 45], ['White Sandwich Bread', 'Britannia', '400 g', 45, 40], ['Farm Eggs', 'Fresh', '6 pcs', 60, 54],
        ['Cheese Slices', 'Amul', '10 slices', 140, 128], ['Lassi Sweet', 'Amul', '200 ml', 25, 25],
    ]],
    staples: ['Atta, Rice & Dal', '#c28a2c', [
        ['Aashirvaad Atta', 'Aashirvaad', '5 kg', 290, 262], ['Basmati Rice', 'India Gate', '1 kg', 160, 142], ['Sona Masoori Rice', 'Fortune', '5 kg', 380, 340], ['Toor Dal', 'Tata Sampann', '1 kg', 190, 172],
        ['Moong Dal', 'Tata Sampann', '500 g', 95, 86], ['Chana Dal', 'Tata Sampann', '500 g', 80, 72], ['Besan', 'Tata Sampann', '500 g', 70, 62], ['Indori Poha', 'Tata Sampann', '500 g', 55, 48],
    ]],
    masala: ['Oil, Ghee & Masala', '#d9661f', [
        ['Fortune Sunflower Oil', 'Fortune', '1 L', 165, 148], ['Saffola Gold Oil', 'Saffola', '1 L', 215, 196], ['Amul Ghee', 'Amul', '500 ml', 330, 310], ['Tata Salt', 'Tata', '1 kg', 28, 26],
        ['Turmeric Powder', 'Everest', '100 g', 38, 34], ['Red Chilli Powder', 'Everest', '100 g', 55, 49], ['Garam Masala', 'Everest', '50 g', 62, 56], ['Jeera (Cumin)', 'Catch', '100 g', 70, 62],
        ['Sugar', 'Madhur', '1 kg', 54, 48],
    ]],
    snacks: ['Snacks & Biscuits', '#e0a800', [
        ['Lays Classic Salted', 'Lays', '52 g', 20, 20], ['Kurkure Masala Munch', 'Kurkure', '90 g', 20, 20], ['Parle-G', 'Parle', '250 g', 25, 24], ['Good Day Cashew', 'Britannia', '200 g', 40, 36],
        ['Oreo', 'Cadbury', '120 g', 40, 38], ['Ratlami Sev', 'Haldiram', '200 g', 55, 50], ['Maggi Noodles', 'Nestle', '4 pack', 56, 52], ['Salted Peanuts', 'Haldiram', '200 g', 60, 54],
        ['Bikaneri Bhujia', 'Bikaji', '200 g', 60, 55],
    ]],
    drinks: ['Beverages', '#8e44ad', [
        ['Coca-Cola', 'Coca-Cola', '750 ml', 40, 38], ['Pepsi', 'Pepsi', '750 ml', 40, 38], ['Frooti Mango', 'Parle Agro', '600 ml', 40, 38], ['Real Orange Juice', 'Real', '1 L', 125, 112],
        ['Tata Tea Gold', 'Tata', '250 g', 150, 136], ['Nescafe Classic', 'Nescafe', '50 g', 190, 172], ['Bisleri Water', 'Bisleri', '1 L', 20, 20], ['Red Bull', 'Red Bull', '250 ml', 125, 125],
    ]],
    personal: ['Personal Care', '#d6457a', [
        ['Dove Soap', 'Dove', '3 x 100 g', 165, 148], ['Colgate Toothpaste', 'Colgate', '200 g', 120, 108], ['Clinic Plus Shampoo', 'Clinic Plus', '340 ml', 215, 192], ['Dettol Handwash', 'Dettol', '200 ml', 99, 89],
        ['Nivea Body Lotion', 'Nivea', '200 ml', 260, 232], ['Gillette Razor', 'Gillette', '1 pc', 60, 55], ['Whisper Pads', 'Whisper', '15 pads', 130, 118],
    ]],
    cleaning: ['Cleaning & Household', '#16a085', [
        ['Surf Excel Detergent', 'Surf Excel', '1 kg', 135, 122], ['Vim Dishwash Gel', 'Vim', '500 ml', 105, 94], ['Harpic Toilet Cleaner', 'Harpic', '500 ml', 105, 96], ['Lizol Floor Cleaner', 'Lizol', '975 ml', 220, 198],
        ['Good Knight Refill', 'Good Knight', '45 ml', 82, 76], ['Garbage Bags', 'Ezee', '30 bags', 99, 85], ['Scotch-Brite Scrub', 'Scotch-Brite', '3 pcs', 60, 54],
    ]],
    babypet: ['Baby & Pet Care', '#5dade2', [
        ['Pampers Diapers M', 'Pampers', '20 pcs', 399, 359], ['Cerelac Wheat Apple', 'Nestle', '300 g', 255, 238], ['Johnson Baby Powder', 'Johnson', '200 g', 180, 164], ['Pedigree Chicken & Veg', 'Pedigree', '1.2 kg', 380, 345],
    ]],
    sweets: ['Sweets & Chocolates', '#a0522d', [
        ['Dairy Milk', 'Cadbury', '50 g', 50, 50], ['KitKat', 'Nestle', '4 fingers', 30, 30], ['Ferrero Rocher', 'Ferrero', '3 pcs', 90, 84], ['Soan Papdi', 'Haldiram', '250 g', 120, 108],
        ['Gulab Jamun Tin', 'Haldiram', '1 kg', 250, 225],
    ]],
};

// The picture of each product and category ('#' + category name): a file in seed-assets/public/qc/products (real photos where there is
// one, else the catalogue's name tile). Served by every server at /api/v1/files/public/qc/products/<file>.
const PHOTOS = {
    "Onion": '92b5c2fef8330e127142f0d5df5badfa.webp',
    "Potato": '2e8a069c6b9ff9bc5080b1b0df3d0c49.webp',
    "Tomato": '0d38c94282c613fd9e8de5be59201186.webp',
    "Green Chilli": '98e12128b703b18b41bb4b39fc0daa09.webp',
    "Coriander Leaves": '78149eac421b0a858f8811e007463bfb.webp',
    "Banana (Robusta)": '377abb964eeeb0e01e45de8e9267fc65.webp',
    "Apple (Shimla)": '59cd4d98af905c32a64581d62f30b0d7.webp',
    "Lemon": 'b51547af396ce6988d6e72e862a37bae.webp',
    "Cauliflower": '0285266c2a5b7a4ef2f86a0cd8c47e2a.webp',
    "Spinach (Palak)": '630897004a92301bcb0c51e91682f179.webp',
    "Mango (Alphonso)": '0ffbea4539a94741af494a8457b101ff.webp',
    "Amul Taaza Milk": '0b7b26410af7f3aa9b2617eb9baa3234.webp',
    "Amul Gold Milk": '62d662bbe89292eb6d233b6526e3ff3b.webp',
    "Amul Butter": '48852494883ff3c1e7d5440ecbefc5b2.webp',
    "Mother Dairy Curd": '41011bd96148d05b1fd5eadadca612ab.webp',
    "Paneer": '52ac7921cc96b378ab6ec0f962a4bae7.webp',
    "Brown Bread": '74e994e09c611075469502abbb356931.webp',
    "White Sandwich Bread": '54b6efcef03a0b305dafb4ebf63fd2f2.webp',
    "Farm Eggs": '66acbd343777804a2c7c2843f2d50768.webp',
    "Cheese Slices": 'f50b044a39fe6c61b7e47118b775c1eb.webp',
    "Lassi Sweet": '0e078e9405b3659296f1ea39ce349db5.webp',
    "Aashirvaad Atta": '9f9aec388cedc578464198f750e5b4d4.webp',
    "Basmati Rice": '1dde3d180813f4e9493e9d27fc6a9ed8.webp',
    "Sona Masoori Rice": '5de04693a6aff3abf94b0f5bb3b5095d.webp',
    "Toor Dal": '8d4e049c43072f601c1ae1eb76157e03.webp',
    "Moong Dal": 'ad5885832558c0db8205169ac3d7b087.webp',
    "Chana Dal": '4f6b93fe148b59a3895fe4a87e104c1e.webp',
    "Besan": '493c0197e9e5a7a5a37284b0e0383a12.webp',
    "Indori Poha": '92dc8a8bb3b857b032c18d139a2b54f5.webp',
    "Fortune Sunflower Oil": '8962bf6ffc2741ea0086210edb47eba9.webp',
    "Saffola Gold Oil": 'c6c73641af9f2f05556b58f622e80bfb.webp',
    "Amul Ghee": '70e1e3d8823e910c7e1a0ec77034aaf1.webp',
    "Tata Salt": '2a4771053234272feef48f43f1abf12a.webp',
    "Turmeric Powder": '425d3a1fe01b9047c9e2d105c25e90b4.webp',
    "Red Chilli Powder": '2ba6d77c600b71120de0a591e0dc6e6f.webp',
    "Garam Masala": '46650ce9eed4e80b1426ccdb97e6f6f8.webp',
    "Jeera (Cumin)": 'eafeb5d69412848977af2d7759a0e4f3.webp',
    "Sugar": '2d19dd1094d3d3b734e6219674434910.webp',
    "Lays Classic Salted": '05c4b3bd7323217f07ebc6b4ed5aeda3.webp',
    "Kurkure Masala Munch": '47231f4e7f44ddd19cf29f2cd156b7fe.webp',
    "Parle-G": '24861ae2e50431308ef4167d53cb9c1d.webp',
    "Good Day Cashew": 'bfa3bd2447d97bd27c8f34f4be504264.webp',
    "Oreo": 'c3bd37e0753f78372013a21c77029e8e.webp',
    "Ratlami Sev": '7d6c698c889af17beeb5f07046c2dbd0.webp',
    "Maggi Noodles": '197d85aa4dde7cb44837b6cb8382070a.webp',
    "Salted Peanuts": 'c9434c9a7e43a5428e1353766680283c.webp',
    "Bikaneri Bhujia": 'ecb626cfb3c8c85cd94b7bb62ad0336b.webp',
    "Coca-Cola": '10a6a1374973d8338286ec930f7378c7.webp',
    "Pepsi": 'd5930fd062d7f38a3a71ffdfaf1678d1.webp',
    "Frooti Mango": '2f86ef5ff01b7477d9b876ca11e2756d.webp',
    "Real Orange Juice": '1697dfec043c116f9630862390ee9ee8.webp',
    "Tata Tea Gold": '7ed7ff2492587bb176c73d0f630548ab.webp',
    "Nescafe Classic": '0a9285a9aec8a580953f730aaea5db6b.webp',
    "Bisleri Water": '95f02006325cb55e68154b1d367d1881.webp',
    "Red Bull": '50b77258e1bec11286ebf27db3192fd7.webp',
    "Dove Soap": '3cf132139c51236d4b4898901115b85b.webp',
    "Colgate Toothpaste": '0c178a3c58875a22b8195612bb8b0a81.webp',
    "Clinic Plus Shampoo": '18c246bdbc7bedd61a30086318cb68df.webp',
    "Dettol Handwash": '30093716287a3433d60f3b45844d1a57.webp',
    "Nivea Body Lotion": '3484f19315e5443aba3cbe9932edc338.webp',
    "Gillette Razor": '37336920f4fcf4fff4ca3b92cc18d1d4.webp',
    "Whisper Pads": '0d71681a79d108a5a4110e673a819b94.webp',
    "Surf Excel Detergent": '91406ae4f32a8962b32867c499bee095.webp',
    "Vim Dishwash Gel": '1d3213f8d12b212d1cd8eec969810736.webp',
    "Harpic Toilet Cleaner": 'd55e4f0949301f28dbe595b0af3bf712.webp',
    "Lizol Floor Cleaner": 'eb08b55f8d3b914d61482113da720a90.webp',
    "Good Knight Refill": '851b2ffd1c2b573ed95496d097502a57.webp',
    "Garbage Bags": '35fdac33ba8838cd62f20c92a0d2b8ce.webp',
    "Scotch-Brite Scrub": '267e8c006fdf20a059d20818a250daee.webp',
    "Pampers Diapers M": '11829478dcbc297f2b63a782c6ee14c5.webp',
    "Cerelac Wheat Apple": '2a11d5114dca7798cb618fc21ac0db0b.webp',
    "Johnson Baby Powder": 'dcbdd25ae99049333fde5cd5bf9cc2dc.webp',
    "Pedigree Chicken & Veg": '12a6a38838e11ded5b84fdcad6604928.webp',
    "Dairy Milk": 'b65c157dd47be70ba29869184b73fefb.webp',
    "KitKat": '777a5d197483697affd22764a0d96be5.webp',
    "Ferrero Rocher": 'c98d15ff995d02301c54b2c15d5337a2.webp',
    "Soan Papdi": '281826339b95abfc988cca66e4aa1710.webp',
    "Gulab Jamun Tin": 'e86aa43004acba6c50bc4d2a05aa692d.webp',
    "#Fruits & Vegetables": '1b85bccbbb9623f690d43d4f2e34f9cd.webp',
    "#Dairy, Bread & Eggs": '36b2748fd5d9fa376d3f61e1973bd279.webp',
    "#Atta, Rice & Dal": '4d29909d298dcb499ecc75da8fc52ad7.webp',
    "#Oil, Ghee & Masala": '8162fe74f0a1a4caaf4f99ce95baf454.webp',
    "#Snacks & Biscuits": '38afbc37680c4c0b84bca48701a7ce90.webp',
    "#Beverages": '1e07f6462ca031e5ab39bb7d0ff85293.webp',
    "#Personal Care": 'a77038bd0dd7486d3f430801acb7b682.webp',
    "#Cleaning & Household": '24d2c3ff2861e193b61f25750e6ebb88.webp',
    "#Baby & Pet Care": '4f2d7703d1724fee276e42e99aab53a0.webp',
    "#Sweets & Chocolates": '39539211abca9a555b79dd9beb725b8d.webp',
};
const productPic = (name) => (PHOTOS[name] ? `/api/v1/files/public/qc/products/${PHOTOS[name]}` : '');
// the real shop photos in seed-assets/public/qc/stores: one per store, as its cover and its logo
const STORE_PHOTOS = [
    '021d898e85c5662a71b28f7a8001d80f.webp', '3b35251c050ab4bd122532a659444e59.webp', '50b6cd977a12ca03c7fc9bea2a5b69a4.webp', '5407e5b546edb14e2c4caacc9fd76ba1.webp',
    '62716172b67db48a2131bdac6c44d179.webp', '77d89cd51310e13a943df3698e17bd23.webp', 'c6987741e52fb4342da6d2c1a999d9f7.webp', 'c92863ffd3cb928878dfcb2fd6829ec4.webp',
    'd0a527158a191a0bf011aaf7b81d3f62.webp', 'e58f3f54a43688dc2a17d4ef82001853.webp', 'edc036f8f0882aa68f475fd12d9c162f.webp', 'f6d276016445de0d41fb62f3fa992524.webp',
].map((f) => `/api/v1/files/public/qc/stores/${f}`);

// name, shop type, phone, owner, [lat, lng], area, pincode, address line, opens, closes, delivery time, the shelves it carries
const STORES = [
    ['Vijay Nagar Supermart', 'supermarket', '6666666670', 'Rohit Malviya', [22.7533, 75.8937], 'Vijay Nagar', '452010', '18, Scheme 54, AB Road', '07:00', '23:00', '20 mins', ['fruitveg', 'dairy', 'staples', 'snacks', 'drinks', 'cleaning']],
    ['Palasia Fresh Kirana', 'kirana', '6666666671', 'Kavita Joshi', [22.7243, 75.8839], 'Old Palasia', '452018', '9, Old Palasia Main Road', '07:00', '22:30', '15 mins', ['staples', 'masala', 'dairy', 'snacks']],
    ['Rajwada Daily Needs', 'kirana', '6666666672', 'Suresh Rathore', [22.7196, 75.8577], 'Rajwada', '452002', '3, Jawahar Marg, near Rajwada', '08:00', '22:00', '25 mins', ['staples', 'masala', 'snacks', 'sweets']],
    ['Bhawarkuan Organic Greens', 'grocery', '6666666673', 'Neha Gupta', [22.6919, 75.8627], 'Bhawarkuan', '452001', '27, Bhawarkuan Square', '07:30', '21:00', '30 mins', ['fruitveg', 'dairy']],
    ['Annapurna Dairy & Bakery', 'grocery', '6666666674', 'Pankaj Yadav', [22.6946, 75.8366], 'Annapurna', '452009', '61, Annapurna Road', '06:00', '22:00', '20 mins', ['dairy', 'sweets', 'drinks']],
    ['Sudama Nagar Mart', 'general', '6666666675', 'Meena Choudhary', [22.7005, 75.8286], 'Sudama Nagar', '452009', '112, Sudama Nagar Main Road', '08:00', '22:30', '30 mins', ['staples', 'personal', 'cleaning', 'snacks']],
    ['Navlakha Snack Corner', 'grocery', '6666666676', 'Imran Khan', [22.7036, 75.879], 'Navlakha', '452001', '5, Navlakha Square', '09:00', '23:30', '15 mins', ['snacks', 'drinks', 'sweets']],
    ['Bengali Square Home Essentials', 'general', '6666666677', 'Ritu Saxena', [22.7206, 75.9055], 'Bengali Square', '452016', '44, Bengali Square, Ring Road', '09:00', '21:30', '25 mins', ['cleaning', 'personal', 'babypet']],
    ['Khajrana Family Store', 'general', '6666666678', 'Arjun Mehta', [22.734, 75.907], 'Khajrana', '452016', '20, Khajrana Main Road', '09:00', '22:00', '30 mins', ['babypet', 'personal', 'cleaning', 'snacks']],
    ['Malharganj Masala Bhandar', 'kirana', '6666666679', 'Gopal Agrawal', [22.723, 75.846], 'Malharganj', '452002', '7, Malharganj Main Road', '07:00', '21:30', '25 mins', ['masala', 'staples', 'fruitveg']],
];
const PER_STORE = 12;

/** The Dailyneeds zone for Indore: the one there is, else a copy of the Food "indore" outline, else a rough outline around the centre. */
async function ensureZone() {
    const existing = await QCZone.findOne({ name: new RegExp(`^${ZONE_NAME}$`, 'i'), isActive: true }).lean();
    if (existing) return { zone: existing, made: false };
    const food = await mongoose.connection.db.collection('food_zones').findOne({ name: /^indore$/i, boundary_mode: 'polygon', isActive: true });
    const base = { name: ZONE_NAME, zoneName: ZONE_NAME, country: 'India', serviceLocation: 'Indore, Madhya Pradesh', unit: 'kilometer', isActive: true, approvalStatus: 'approved' };
    let doc;
    if (food?.coordinates?.length >= 3) doc = { ...base, boundary_mode: 'polygon', coordinates: food.coordinates.map((c) => ({ latitude: c.latitude, longitude: c.longitude })) };
    else doc = { ...base, boundary_mode: 'circle', circle_center: { lat: 22.7196, lng: 75.8577 }, circle_radius_meters: 14000, coordinates: [] };
    const zone = (await QCZone.create(doc)).toObject();
    return { zone, made: true, from: food ? 'the Food "indore" zone' : 'a 14 km circle around the city centre' };
}

await connectMongo();
try {
    if (remove) {
        // the names this script ever gave its stores (Khajrana was "Khajrana Pet & Baby Store" in the first version)
        const names = [...STORES.map((s) => s[0]), 'Khajrana Pet & Baby Store'];
        const made = await QCSeller.find({ ownerPhoneLast10: { $in: STORES.map((s) => s[2]) }, restaurantName: { $in: names } }).select('_id').lean();
        const ids = made.map((m) => m._id);
        const items = await QCItem.deleteMany({ restaurantId: { $in: ids }, sku: new RegExp(`^${TAG}-`) });
        const sellers = await QCSeller.deleteMany({ _id: { $in: ids } });
        const cats = await QCCategory.deleteMany({ type: TAG });
        console.log(`Removed ${sellers.deletedCount} stores, ${items.deletedCount} products and ${cats.deletedCount} categories. The Indore zone is kept.`);
    } else {
        const { zone, made, from } = await ensureZone();
        console.log(made ? `Made the Dailyneeds zone "${zone.name}" from ${from}.` : `Using the Dailyneeds zone "${zone.name}".`);
        const outside = STORES.filter(([, , , , [lat, lng]]) => !zoneContains(zone, lat, lng));
        if (outside.length) throw new Error(`These stores are outside the "${zone.name}" zone: ${outside.map((s) => s[0]).join(', ')}`);

        // the shelves as categories (shared by the stores, like the demo catalogue's)
        const catIds = {};
        let sort = 0;
        for (const [key, [name]] of Object.entries(CATALOGUE)) {
            let cat = await QCCategory.findOne({ name, type: TAG });
            if (!cat) cat = await QCCategory.create({ name, type: TAG, image: productPic(`#${name}`), foodTypeScope: 'Both', sortOrder: sort, approvalStatus: 'approved', isApproved: true, isActive: true });
            catIds[key] = cat._id;
            sort += 1;
        }

        const now = new Date();
        let storeNo = 0;
        for (const [name, storeType, phone, owner, [lat, lng], area, pincode, line, opens, closes, eta, shelves] of STORES) {
            storeNo += 1;
            if (await QCSeller.exists({ ownerPhoneLast10: phone, deletedAt: null })) { console.log(`${phone} already has a store, skipped.`); continue; }
            if (await FoodRestaurant.exists({ ownerPhoneLast10: phone, deletedAt: null })) { console.log(`${phone} belongs to a Food restaurant, skipped.`); continue; }
            const coverImage = STORE_PHOTOS[(storeNo - 1) % STORE_PHOTOS.length];
            const seller = await QCSeller.create({
                restaurantName: name, storeType, description: `${name}: groceries and daily needs in ${area}, delivered fast.`,
                ownerName: owner, ownerEmail: `seller${phone}@example.com`, ownerPhone: phone, primaryContactNumber: phone,
                pureVegRestaurant: false, openingTime: opens, closingTime: closes, estimatedDeliveryTime: eta,
                location: { type: 'Point', coordinates: [lng, lat], latitude: lat, longitude: lng, addressLine1: line, area, city: 'Indore', state: 'Madhya Pradesh', pincode, formattedAddress: `${line}, ${area}, Indore` },
                panNumber: 'ABCDE1234F', nameOnPan: owner, gstRegistered: false, fssaiNumber: '12345678901234', fssaiExpiry: new Date('2030-12-31'),
                bankName: 'HDFC Bank', accountHolderName: owner, accountNumber: '50492166730100', ifscCode: 'HDFC0001234', accountType: 'savings',
                status: 'approved', approvedAt: now, applicationSubmittedAt: now, termsAcceptedAt: now, isAcceptingOrders: true, zoneId: zone._id,
                coverImage, profileImage: coverImage, documentChecks: approveAll({}, { at: now }),
            });

            // PER_STORE products taken round-robin from the store's shelves, starting at a different place per store, so no two look the same
            const picks = [];
            const cursor = shelves.map((_, i) => storeNo + i);
            for (let round = 0; picks.length < PER_STORE && round < 40; round += 1) {
                for (let s = 0; s < shelves.length && picks.length < PER_STORE; s += 1) {
                    const [, , list] = CATALOGUE[shelves[s]];
                    const p = list[cursor[s] % list.length];
                    cursor[s] += 1;
                    if (!picks.some((x) => x.p[0] === p[0])) picks.push({ key: shelves[s], p });
                }
            }
            let n = 0;
            for (const { key, p: [pname, brand, unit, mrp, basePrice] } of picks) {
                n += 1;
                const [catName] = CATALOGUE[key];
                // prices differ a little from store to store (never above the MRP); stock: most plenty, a few low, the odd one sold out
                const price = Math.min(mrp, Math.max(1, Math.round(basePrice * (1 + (((storeNo + n) % 3) - 1) * 0.03))));
                const stock = (storeNo + n) % 11 === 0 ? 0 : (storeNo + n) % 7 === 0 ? 3 : 15 + (((storeNo * 13) + (n * 7)) % 60);
                await QCItem.create({
                    restaurantId: seller._id, categoryId: catIds[key], categoryName: catName, name: pname, brand, unitLabel: unit,
                    description: `${brand} ${pname}, ${unit}.`, price, basePrice: mrp, discountPercent: mrp > price ? Math.round((1 - price / mrp) * 100) : 0,
                    image: productPic(pname), foodType: 'Veg', isActive: true, isAvailable: stock > 0, approvalStatus: 'approved', approvedAt: now,
                    isRecommended: n % 4 === 0, stockQty: stock, lowStockThreshold: 5, sku: `${TAG}-${phone.slice(-2)}-${String(n).padStart(3, '0')}`, maxOrderQuantity: 10,
                });
            }
            console.log(`Created "${name}" (${storeType}, ${area}) on ${phone} with ${n} products.`);
        }
    }
} finally {
    await disconnectMongo();
}
