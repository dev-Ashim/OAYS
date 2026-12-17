/* ============================================================
   OAYS store data — edit prices, stock and content here.
   Note: stock, price and MRP here are only the starting values. Once the site
   runs, the live values are in MongoDB and are changed from the admin panel
   (admin.html). Use Settings → "Reset prices & stock" to go back to these.
   ============================================================ */
const STORE = {
  name: "OAYS – Om Ayurvedic and Yogic Sciences",
  phone: "+91 95540 98999",
  care: "+91 80520 11911",
  email: "care@oays.in", // TODO: replace with the real support email
  freeShippingAbove: 999,
  shippingFee: 60,
  codFee: 40,
  coupons: {
    WELCOME10: { type: "percent", value: 10, label: "10% off – login offer", loginOnly: true },
    HERBAL50: { type: "flat", value: 50, min: 799, label: "₹50 off on orders above ₹799" }
  },
  youtube: "https://www.youtube.com/@drskpandeylucknow",
  google: "https://share.google/VCwzPxi2Ai7r1LMnh",
  clinics: [
    {
      name: "Gomti Nagar Clinic",
      address: "3/879, near Kathauta Chauraha Road, behind Petrol Pump, Vastu Khand, Gomti Nagar, Lucknow, Uttar Pradesh 226010",
      phone: "+91 94150 05976",
      tel: "+919415005976",
      timing: "Opens 5 pm",
      link: "https://share.google/VCwzPxi2Ai7r1LMnh",
      mapQuery: "3/879 Vastu Khand Kathauta Chauraha Gomti Nagar Lucknow 226010"
    },
    {
      name: "Hazratganj Clinic",
      address: "Jopling Rd, opp. Butler Palace Colony, Parehta, Gokhale Vihar, Hazratganj, Lucknow, Uttar Pradesh 226001",
      phone: "+91 95540 98999",
      tel: "+919554098999",
      timing: "Opens 10 am",
      link: "https://share.google/rOijDlZTpw2bOMoDi",
      mapQuery: "Jopling Road opp Butler Palace Colony Hazratganj Lucknow 226001"
    }
  ]
};

const CATEGORIES = [
  { id: "digestive-care", name: "Digestive Care", desc: "IBS, colitis, gastritis & constipation", cls: "cat-digestive", img: "assets/img/colicose-3d.jpg",
    sub: ["IBS & Colitis", "Gastritis & Acidity", "Constipation"] },
  { id: "liver-care", name: "Liver Care", desc: "Fatty liver & chronic liver support", cls: "cat-liver", img: "assets/img/olc-premium.jpg",
    sub: ["Fatty Liver", "Liver Detox"] },
  { id: "skin-anti-aging", name: "Skin & Anti-Aging", desc: "Wrinkles, dullness & joint wellness", cls: "cat-skin", img: "assets/img/stop-aging.jpg",
    sub: ["Anti-Aging", "Joint & Spine"] }
];

const BRANDS = [
  { id: "oays", name: "OAYS", desc: "Om Ayurvedic and Yogic Sciences LLP, Lucknow — GMP certified manufacturer of classical herbal formulations.", logo: "assets/img/oays-logo.png" }
];

const PRODUCTS = [
  {
    id: 1,
    slug: "colicose-powder",
    name: "Colicose Powder",
    tagline: "A pure herbal solution for IBS, Colitis, Gastritis & Constipation",
    brand: "oays",
    category: "digestive-care",
    subcategory: ["IBS & Colitis", "Gastritis & Acidity", "Constipation"],
    price: 499,
    mrp: 499,
    netQty: "14 Doses (5 g each)",
    bestSeller: true,
    isNew: false,
    stock: 50,
    images: ["assets/img/colicose-3d.jpg", "assets/img/colicose-front.jpg", "assets/img/colicose-banner.png", "assets/img/colicose-views.jpg"],
    indications: ["IBS", "Colitis", "Gastritis", "Constipation"],
    highlights: ["No Preservatives", "No Chemicals", "No Bhasm", "Only Herbs"],
    benefits: ["Relieves bloating", "Improves digestion", "Gentle & natural"],
    dosageHi: "सेवन विधि : एक-एक पाउच सुबह-शाम भोजन के बाद जल से लें।",
    dosageEn: "Take one pouch (5 g) in the morning and evening after meals with water, or as directed by the physician.",
    description:
      "Colicose Powder is a proprietary Ayurvedic formulation by OAYS that brings together Triphala (Amla, Bibhitaki, Haritaki), Isabgol, Clove, Nishoth, Punarnava, Saunf, Sonth, Bael and Chitrak in a balanced blend. It is traditionally used to support healthy bowel movement, soothe the gut lining and ease digestive discomfort associated with IBS, colitis, gastritis and constipation. Made only from herbs — with no preservatives, no chemicals and no bhasm.",
    composition: [
      ["Phyllanthus emblica (Amla)", "200 mg"],
      ["Terminalia belerica (Bibhitaki)", "200 mg"],
      ["Terminalia chebula (Haritaki)", "200 mg"],
      ["Plantago ovata (Isabgol)", "200 mg"],
      ["Syzygium aromaticum (Clove)", "300 mg"],
      ["Operculina turpethum (Nishoth)", "400 mg"],
      ["Boerhaavia diffusa (Punarnava)", "500 mg"],
      ["Foeniculum vulgare (Saunf)", "500 mg"],
      ["Zingiber officinale (Sonth)", "500 mg"],
      ["Aegle marmelos (Bael)", "500 mg"],
      ["Plumbago zeylanica (Chitrak)", "500 mg"],
      ["Mishri", "1000 mg"]
    ],
    compositionBasis: "Each 5 g contains",
    specs: {
      "Form": "Powder (Churna)",
      "Net Quantity": "14 Doses",
      "Type": "Ayurvedic Proprietary Medicine",
      "Shelf Life": "Best before 6 months from date of manufacture",
      "Storage": "Store in a cool and dry place. Do not freeze.",
      "Mfg. Lic No.": "A-4864/2020",
      "Manufactured By": "Om Ayurvedic and Yogic Sciences LLP, 3/879, Vastu Khand, Behind Petrol Pump, Kathauta Chauraha, Gomti Nagar, Lucknow",
      "Marketed By": "Sushain Wellness and Wholeness Pvt. Ltd., 3/196, Viram Khand, Gomti Nagar, Lucknow – 226010, U.P., India",
      "Certification": "GMP Certified",
      "Country of Origin": "India"
    }
  },
  {
    id: 2,
    slug: "olc-premium-liver-care-powder",
    name: "OLC Premium – Om Liver Care Powder",
    tagline: "Herbal support for fatty liver and chronic liver conditions",
    brand: "oays",
    category: "liver-care",
    subcategory: ["Fatty Liver", "Liver Detox"],
    price: 599, // TODO: confirm MRP with client
    mrp: 599,
    netQty: "3 g per dose",
    bestSeller: true,
    isNew: true,
    stock: 40,
    images: ["assets/img/olc-premium.jpg"],
    indications: ["Fatty Liver", "Liver Cirrhosis", "Non Alcoholic Liver Cirrhosis", "Chronic Liver Disease"],
    highlights: ["Only Herbs", "Premium Formula", "GMP Certified"],
    benefits: ["Supports liver function", "Aids natural detox", "Supports digestion"],
    dosageHi: "सेवन विधि : एक-एक पाउच सुबह-शाम भोजन से पहले जल से लें।",
    dosageEn: "Take one pouch in the morning and evening before meals with water, or as directed by the physician.",
    description:
      "OLC Premium (Om Liver Care Powder) is an Ayurvedic blend of Punarnava, Bhumi Amla, Amla, Bhringraj, Haritaki, Makoy, Saunf, Clove, Nishoth and Ikshu, formulated to support liver health. It is indicated in fatty liver, liver cirrhosis, non-alcoholic liver cirrhosis and chronic liver disease as supportive care alongside a physician's advice.",
    composition: [
      ["Boerhaavia diffusa (Punarnava)", "1000 mg"],
      ["Phyllanthus niruri (Bhumi Amla)", "500 mg"],
      ["Phyllanthus emblica (Amla)", "300 mg"],
      ["Eclipta alba (Bhringraj)", "200 mg"],
      ["Terminalia chebula (Haritaki)", "200 mg"],
      ["Solanum nigrum (Makoy)", "200 mg"],
      ["Foeniculum vulgare (Saunf)", "100 mg"],
      ["Syzygium aromaticum (Clove)", "100 mg"],
      ["Operculina turpethum (Nishoth)", "100 mg"],
      ["Saccharum officinarum", "300 mg"]
    ],
    compositionBasis: "Each 3 g contains",
    specs: {
      "Form": "Powder (Churna)",
      "Dose Size": "3 g",
      "Type": "Ayurvedic Proprietary Medicine",
      "Storage": "Store in a cool and dry place. Do not freeze.",
      "Manufactured By": "Om Ayurvedic and Yogic Sciences LLP, Lucknow",
      "Country of Origin": "India"
    }
  },
  {
    id: 3,
    slug: "stop-aging-powder",
    name: "Stop Aging Powder",
    tagline: "Ayurvedic care for wrinkles, skin dullness & early aging",
    brand: "oays",
    category: "skin-anti-aging",
    subcategory: ["Anti-Aging", "Joint & Spine"],
    price: 549, // TODO: confirm MRP with client
    mrp: 549,
    netQty: "3 g per dose",
    bestSeller: false,
    isNew: true,
    stock: 35,
    images: ["assets/img/stop-aging.jpg"],
    indications: ["Wrinkles", "Skin Dullness", "Early Aging Effect", "Cervical Spondylosis", "Lumbar Spondylosis"],
    highlights: ["Proprietary Ayurvedic Medicine", "Only Herbs", "GMP Certified"],
    benefits: ["Supports skin glow", "Rich in natural antioxidants", "Supports joint wellness"],
    dosageHi: "सेवन विधि : एक-एक पाउडर सुबह-शाम भोजन के बाद जल से लें।",
    dosageEn: "Take one dose (3 g) in the morning and evening after meals with water, or as directed by the physician.",
    description:
      "Stop Aging Powder is a proprietary Ayurvedic medicine by OAYS made from Brassica oleracea, Spinach, Beetroot, Punarnava and Ginkgo biloba. It is indicated for wrinkles, skin dullness, early aging effects, cervical spondylosis and lumbar spondylosis.",
    composition: [
      ["Brassica oleracea", "1 mg"], // TODO: verify — pack shows "1 mg"; likely 1000 mg (3 g total)
      ["Spinacia oleracea (Spinach)", "500 mg"],
      ["Beta vulgaris (Beetroot)", "500 mg"],
      ["Boerhaavia diffusa (Punarnava)", "500 mg"],
      ["Ginkgo biloba", "500 mg"]
    ],
    compositionBasis: "Each 3 g contains",
    specs: {
      "Form": "Powder",
      "Dose Size": "3 g",
      "Type": "Proprietary Ayurvedic Medicine",
      "Storage": "Store in a cool and dry place. Do not freeze.",
      "Manufactured By": "Om Ayurvedic and Yogic Sciences LLP, Lucknow",
      "Country of Origin": "India"
    }
  }
];

const BLOG_POSTS = [
  {
    slug: "ayurvedic-diet-tips-for-ibs",
    title: "Ayurvedic Diet Tips for IBS: What to Eat and Avoid",
    date: "2026-10-20", emoji: "🥣", bg: "#f6e7cf",
    excerpt: "Simple, time-tested food habits from Ayurveda that can make life with IBS more comfortable.",
    body: `<p>Irritable Bowel Syndrome (IBS) affects digestion, comfort and confidence. Ayurveda views most digestive troubles as an imbalance of <b>Agni</b> (digestive fire) and recommends gentle, regular eating habits.</p>
<h2>Eat warm, freshly cooked meals</h2><p>Light khichdi, moong dal, cooked vegetables and buttermilk (chaas) with roasted cumin are easy on the gut.</p>
<h2>Keep a routine</h2><p>Eat at fixed times, avoid late-night dinners and don't skip meals.</p>
<h2>Foods to limit</h2><p>Fried and very spicy food, excess tea/coffee, carbonated drinks, and cold leftovers often aggravate symptoms.</p>
<h2>Herbs that help</h2><p>Saunf (fennel), Sonth (dry ginger), Bael and Triphala have traditionally been used to support digestion — they are all part of <a href="#/product/colicose-powder" class="green">Colicose Powder</a>.</p>
<p class="muted"><i>Always consult your physician for persistent or severe symptoms.</i></p>`
  },
  {
    slug: "triphala-benefits",
    title: "Triphala: The Three Fruits That Support Your Gut",
    date: "2026-10-05", emoji: "🌿", bg: "#e5f2d9",
    excerpt: "Amla, Bibhitaki and Haritaki — why this classical trio is the backbone of Ayurvedic gut care.",
    body: `<p>Triphala combines <b>Amla</b> (Phyllanthus emblica), <b>Bibhitaki</b> (Terminalia belerica) and <b>Haritaki</b> (Terminalia chebula). It is one of the most widely used formulations in Ayurveda.</p>
<h2>Traditional uses</h2><p>Triphala is traditionally used to support regular bowel movement, gentle cleansing and healthy digestion.</p>
<h2>How to take it</h2><p>It is usually taken with warm water at night, or as part of a combined formulation as advised by your Vaidya.</p>`
  },
  {
    slug: "fatty-liver-lifestyle",
    title: "Fatty Liver: 7 Lifestyle Changes That Matter",
    date: "2026-09-18", emoji: "🫀", bg: "#dcecf2",
    excerpt: "Fatty liver is increasingly common. Here are practical daily changes recommended by Ayurveda and modern science alike.",
    body: `<p>Non-alcoholic fatty liver is often linked to lifestyle. Small, consistent changes make a real difference.</p>
<h2>1. Move every day</h2><p>30–45 minutes of brisk walking or yoga.</p>
<h2>2. Cut refined sugar and maida</h2><p>Replace with whole grains and seasonal fruit.</p>
<h2>3. Avoid alcohol</h2><h2>4. Sleep on time</h2><h2>5. Eat bitter greens</h2><p>Methi, karela and Bhumi Amla are traditional liver-friendly foods.</p>
<h2>6. Stay hydrated</h2><h2>7. Get regular check-ups</h2><p>Learn about <a href="#/product/olc-premium-liver-care-powder" class="green">OLC Premium Liver Care</a>.</p>`
  }
];

const FAQS = [
  ["Are OAYS products 100% herbal?", "Yes. Our formulations such as Colicose Powder contain only herbs — no preservatives, no chemicals and no bhasm."],
  ["How do I take Colicose Powder?", "Take one pouch in the morning and evening after meals with water, or as directed by your physician."],
  ["How long should I use it to see results?", "Ayurvedic medicines work gradually. Most people use a course of at least 4–6 weeks. Results vary from person to person — please consult a physician."],
  ["Are there any side effects?", "Our products are made from herbs used traditionally in Ayurveda. However, if you are pregnant, nursing, diabetic (some products contain mishri/sugar) or on other medication, consult your doctor before use."],
  ["Do you offer Cash on Delivery?", "Yes, Cash on Delivery is available across most pin codes in India for a small handling fee."],
  ["How long does delivery take?", "Orders are dispatched within 24–48 hours and are usually delivered within 3–7 working days."],
  ["Can I return a product?", "Unopened products can be returned within 7 days of delivery. See our Return & Refund Policy for details."],
  ["Can I consult Dr. S. K. Pandey?", "Yes. Visit Om Ayurved Center in Gomti Nagar, Lucknow, or call our customer care to book a consultation."]
];

/* ============================================================
   VIDEOS — real videos from Dr. S. K. Pandey's YouTube channel
   https://www.youtube.com/@drskpandeylucknow
   To add a video: copy the 11-character ID from the YouTube URL
   (youtube.com/watch?v=ID or youtube.com/shorts/ID).
   type: "testimonial" | "doctor"   short: true for vertical Shorts
   products: slugs of products this video should appear on
   ============================================================ */
const VIDEOS = [
  { id: "R_xEBkliaA4", type: "doctor", short: true, products: ["colicose-powder"], title: "Sirf Ek Dose Colicose Se Aaram? | IBS, Gas, Kabz & Colitis | Doctor Explains" },
  { id: "M0H6BrSv19s", type: "doctor", short: true, products: ["colicose-powder"], title: "कोलिकोज़ का उपयोग इर्रिटेबल बाउल सिंड्रोम (IBS) के इलाज में – Dr. S. K. Pandey" },
  { id: "xlyO7wgIKOc", type: "doctor", short: true, products: ["colicose-powder"], title: "एक डोज़ COLICOSE! गैस, पेट दर्द और ऐंठन से राहत? | आयुर्वेदिक डॉक्टर की सलाह" },
  { id: "a1h80glJuHQ", type: "testimonial", short: true, products: ["colicose-powder"], title: "IBS se Pareshan Patient ko Finally Mila Aaram | Real Testimonial" },
  { id: "bu4NWlE86TA", type: "testimonial", short: false, products: ["colicose-powder"], title: "IBS Patient Review 2026 | IBS Ka Sach! Patient Ki Zubani Real Experience" },
  { id: "NmezcDxY2gk", type: "testimonial", short: true, products: ["colicose-powder"], title: "पेट की समस्या से मिला छुटकारा | Real Patient Testimonial | Gas & Acidity Relief" },
  { id: "QMPkOEqy_ec", type: "testimonial", short: false, products: ["olc-premium-liver-care-powder"], title: "Hepatic Steatosis (Fatty Liver) से मिली राहत | एक मरीज का अनुभव | Patient Testimonial" },
  { id: "vQUZ9YEv16k", type: "testimonial", short: true, products: [], title: "Patient Testimonial | 5 साल से परेशान मरीज को मिला आराम" },
  { id: "_Hw1RDpl5tY", type: "testimonial", short: true, products: [], title: "आयुर्वेदिक इलाज से मिला चमत्कारी फायदा | मरीज की जुबानी" },
  { id: "kA7ZmtPSOv0", type: "doctor", short: false, products: ["colicose-powder"], title: "IBS Explained in Detail | Complete Guide by Dr. S. K. Pandey | Full Episode" },
  { id: "UOFvhwg6M7U", type: "doctor", short: false, products: ["colicose-powder"], title: "What is IBS? Symptoms People Ignore for Years | Expert Advice by Dr. S. K. Pandey" },
  { id: "8SVOoFhWevM", type: "doctor", short: false, products: ["colicose-powder"], title: "Stress और IBS का सीधा कनेक्शन | Gut Health Explained" },
  { id: "VpzOYG1WVH0", type: "doctor", short: false, products: ["colicose-powder"], title: "IBS से परेशान हैं? ये आयुर्वेदिक इलाज ज़रूर जानें | Dr. S. K. Pandey (RML Lucknow)" },
  { id: "lpWfRNip2Dk", type: "doctor", short: true, products: ["olc-premium-liver-care-powder"], title: "भुई आंवला के मुख्य उपयोग और फायदे | Liver, Immunity & Digestion" },
  { id: "NXTc9ICSCSo", type: "doctor", short: false, products: [], title: "राष्ट्रीय आयुर्वेद दिवस विशेष | आयुर्वेद क्यों है स्वस्थ जीवन के लिए महत्वपूर्ण?" },
  { id: "wDPTVHDL2kA", type: "doctor", short: false, products: [], title: "बवासीर ने जीना मुश्किल कर दिया? जानिए इसके कारण, लक्षण और समाधान" },
  { id: "8VYJwD5qc2g", type: "doctor", short: false, products: [], title: "Diabetes patients ke liye life-changing tips | Must Watch" }
];

/* The server (/api) reads prices, stock defaults and coupons from this same file. */
if (typeof module === "object" && module.exports) module.exports = { STORE, CATEGORIES, BRANDS, PRODUCTS };
