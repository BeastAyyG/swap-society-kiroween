/**
 * Instant English -> Telugu dictionary & pattern translator for SwapSociety UI.
 * Keeps React text nodes intact and preserves existing typography/font styles.
 */

const EXACT_DICTIONARY: Record<string, string> = {
    // Navbar & Navigation
    'Explore': 'అన్వేషించండి',
    'Essentials': 'నిత్యావసరాలు',
    'Black Market': 'బ్లాక్ మార్కెట్',
    'Messages': 'సందేశాలు',
    'Chat': 'చాట్',
    'Home': 'హోమ్',
    'Sell': 'అమ్మండి',
    'Profile': 'ప్రొఫైల్',
    'My Profile': 'నా ప్రొఫైల్',
    'My Listings': 'నా లిస్టింగ్‌లు',
    'My Offers': 'నా ఆఫర్లు',
    'Wishlist': 'విష్‌లిస్ట్',
    'Log Out': 'లాగ్ అవుట్',
    'Log In': 'లాగిన్',
    'Sign Up': 'సైన్ అప్',
    'Sign in with Google': 'Google తో సైన్ ఇన్ చేయండి',
    'Switch to Dark Mode': 'డార్క్ మోడ్‌కు మారండి',
    'Switch to Light Mode': 'లైట్ మోడ్‌కు మారండి',
    'Categories': 'వర్గాలు',
    'View All': 'అన్నీ చూడండి',

    // Hero & Landing Page
    'welcome to campus flea market': 'క్యాంపస్ ఫ్లీ మార్కెట్‌కు స్వాగతం',
    'Black Market opens at': 'బ్లాక్ మార్కెట్ ·',
    'Open Black Market': 'బ్లాక్ మార్కెట్ తెరవండి',
    'Open': 'తెరవండి',
    'BUY, SELL & RENT': 'క్యాంపస్‌లో కొనండి, అమ్మండి &',
    'ON CAMPUS.': 'అద్దెకు ఇవ్వండి.',
    'Buy fresh snacks, rent gear, and trade pre-loved essentials directly with fellow students on campus.':
        'క్యాంపస్‌లోని తోటి విద్యార్థులతో నేరుగా తాజా స్నాక్స్ కొనండి, గేర్ అద్దెకు తీసుకోండి మరియు అవసరమైన వస్తువులను మార్చుకోండి.',
    'Explore Marketplace': 'మార్కెట్‌ప్లేస్ చూడండి',
    '+ Sell or Rent an Item': '+ అమ్మండి లేదా అద్దెకు ఇవ్వండి',
    'Search food, tech, books, gear...': 'ఆహారం, టెక్, పుస్తకాలు వెతకండి...',
    'Live Listings': 'లైవ్ లిస్టింగ్‌లు',
    'Commission Fee': 'కమీషన్ ఫీజు',
    'Direct': 'నేరుగా',
    'WhatsApp Chat': 'వాట్సాప్ చాట్',
    'Same Hostel': 'అదే హాస్టల్',
    'Buy & Chat': 'కొనుగోలు & చాట్',
    'View & Buy': 'చూడండి & కొనండి',
    'View Item': 'వస్తువు చూడండి',
    'FRESH FOOD & DAILY ESSENTIALS': 'తాజా ఆహారం & రోజువారీ నిత్యావసరాలు',
    'NO BROKERS': 'బ్రోకర్లు లేరు',
    'EDU.IN EMAIL REQUIRED': 'Campus ఇమెయిల్ తప్పనిసరి',
    'RENT ANYTHING YOU NEED': 'మీకు కావాల్సినది ఏదైనా అద్దెకు తీసుకోండి',
    'ALL': 'అన్నీ',
    'All': 'అన్నీ',
    'All items': 'అన్ని వస్తువులు',
    'All Items': 'అన్ని వస్తువులు',
    'Food': 'ఆహారం',
    'Gear': 'గేర్',
    'Gear & Tech': 'గేర్ & టెక్',
    'Filters': 'ఫిల్టర్లు',
    'All Categories': 'అన్ని వర్గాలు',
    'Buy': 'కొనండి',
    'Rent': 'అద్దెకు',
    'Both': 'రెండూ',
    'Close Form': 'ఫారమ్ మూసివేయండి',
    'List an Item': 'వస్తువును లిస్ట్ చేయండి',
    'List an item': 'వస్తువును లిస్ట్ చేయండి',
    '+ List item': '+ వస్తువు లిస్ట్ చేయండి',
    '+ List an Item': '+ వస్తువును లిస్ట్ చేయండి',
    'CAMPUS MARKETPLACE': 'క్యాంపస్ మార్కెట్‌ప్లేస్',
    'Rent or Buy directly from fellow students': 'తోటి విద్యార్థుల నుండి నేరుగా కొనండి లేదా అద్దెకు తీసుకోండి',
    'Rent or buy from fellow students': 'తోటి విద్యార్థుల నుండి నేరుగా కొనండి లేదా అద్దెకు తీసుకోండి',

    // Categories
    'Books & Notes': 'పుస్తకాలు & నోట్స్',
    'Electronics': 'ఎలక్ట్రానిక్స్',
    'Tech': 'టెక్',
    'Bikes & Sports': 'బైక్‌లు & క్రీడలు',
    'Hostel Gear': 'హాస్టల్ వస్తువులు',
    'Furniture': 'ఫర్నిచర్',
    'Audio': 'ఆడియో',
    'Room Gear': 'గది వస్తువులు',
    'Fashion': 'ఫ్యాషన్',
    'Snacks & Food': 'స్నాక్స్ & ఆహారం',
    'Food & Snacks': 'ఆహారం & స్నాక్స్',
    'Food & Perishables': 'ఆహారం & తాజా వస్తువులు',
    'Other': 'ఇతరాలు',

    // Explore & Empty States
    'Updating…': 'అప్‌డేట్ అవుతోంది…',
    'Search': 'వెతకండి',
    'Hostel Profile Required': 'హాస్టల్ ప్రొఫైల్ అవసరం',
    'Please set your hostel details in your profile to view essentials available in your building.':
        'మీ భవనంలో అందుబాటులో ఉన్న నిత్యావసరాలను చూడటానికి దయచేసి మీ ప్రొఫైల్‌లో మీ హాస్టల్ వివరాలను నమోదు చేయండి.',
    'Please set your hostel details in your profile to view Black Market items available in your building.':
        'మీ భవనంలో అందుబాటులో ఉన్న బ్లాక్ మార్కెట్ వస్తువులను చూడటానికి దయచేసి మీ ప్రొఫైల్‌లో మీ హాస్టల్ వివరాలను నమోదు చేయండి.',
    'Go to Profile': 'ప్రొఫైల్‌కు వెళ్ళండి',
    'No items match': 'సరిపోయే వస్తువులు లేవు',
    'Try a different keyword or reset your filters.': 'మరో కీవర్డ్ ప్రయత్నించండి లేదా ఫిల్టర్లు రీసెట్ చేయండి.',
    'Reset filters': 'ఫిల్టర్లు రీసెట్ చేయండి',
    'No items yet': 'ఇంకా వస్తువులు లేవు',
    'Sell or rent out something to fellow students.': 'తోటి విద్యార్థులకు మీ వస్తువును అమ్మండి లేదా అద్దెకు ఇవ్వండి.',

    // Listing Cards & Detail Page
    'WhatsApp': 'వాట్సాప్',
    'Sold Out': 'అమ్ముడైంది',
    'SOLD OUT': 'అమ్ముడైంది',
    'Manage Listing': 'లిస్టింగ్ నిర్వహించండి',
    'Fresh': 'తాజాది',
    'Chat on WhatsApp': 'వాట్సాప్‌లో చాట్ చేయండి',
    'Order on WhatsApp': 'వాట్సాప్‌లో ఆర్డర్ చేయండి',
    'Creating link...': 'లింక్ తయారవుతోంది...',
    'Chat with Seller': 'విక్రేతతో చాట్ చేయండి',
    'Opening chat...': 'చాట్ తెరవబడుతోంది...',
    'Description': 'వివరణ',
    'Condition': 'స్థితి',
    'Likes': 'లైక్‌లు',
    'Views': 'వీక్షణలు',
    'Back to Explore': 'అన్వేషణకు తిరిగి వెళ్ళండి',
    'Pause Listing': 'లిస్టింగ్ నిలిపివేయండి',
    'Resume Listing': 'లిస్టింగ్ మళ్ళీ ప్రారంభించండి',
    'Delete Listing': 'లిస్టింగ్ తొలగించండి',
    'Brand New': 'సరికొత్తది',
    'Like New': 'కొత్తదానిలా ఉంది',
    'Good': 'మంచి స్థితి',
    'Fair': 'పర్వాలేదు',
    'Well Used': 'బాగా వాడినది',
    'Reviews': 'సమీక్షలు',
    'No reviews yet for this seller.': 'ఈ విక్రేతకు ఇంకా సమీక్షలు లేవు.',
    'Email domain checked at signup. Identity not verified.': 'సైన్ అప్ సమయంలో ఇమెయిల్ డొమైన్ తనిఖీ చేయబడింది.',

    // Selling Form
    'Buyers reach you on WhatsApp.': 'కొనుగోలుదారులు మిమ్మల్ని వాట్సాప్‌లో సంప్రదిస్తారు.',
    'Take photo': 'ఫోటో తీయండి',
    'Saving…': 'సేవ్ అవుతోంది…',
    'Camera only · 1 photo only · Photo compressed before upload':
        'కెమెరా మాత్రమే · 1 ఫోటో మాత్రమే · అప్‌లోడ్‌కు ముందు ఫోటో కంప్రెస్ అవుతుంది',
    'Details': 'వివరాలు',
    'Food item': 'ఆహార వస్తువు',
    'Gear / Book': 'గేర్ / పుస్తకం',
    'Title': 'పేరు',
    'Notes on condition, pickup spot, etc.': 'స్థితి, పికప్ స్థలం మొదలైన వివరాలు.',
    'Category': 'వర్గం',
    'Price': 'ధర',
    'Original price': 'అసలు ధర',
    'Optional': 'ఐచ్ఛికం',
    'Quantity available': 'లభ్యమైన సంఖ్య',
    'Contact': 'సంప్రదింపు వివరాలు',
    'Name': 'పేరు',
    'Hostel (Auto-assigned)': 'హాస్టల్ (స్వయంచాలకంగా నిర్ధారించబడింది)',
    'Not set in profile': 'ప్రొఫైల్‌లో సెట్ చేయలేదు',
    'Set your hostel in your profile': 'మీ ప్రొఫైల్‌లో హాస్టల్ సెట్ చేయండి',
    'Add a WhatsApp number to your profile': 'మీ ప్రొఫైల్‌కు వాట్సాప్ నంబర్ జోడించండి',
    'Edit profile': 'ప్రొఫైల్ సవరించండి',
    'Cancel': 'రద్దు చేయండి',
    'Publish': 'ప్రచురించండి',
    'Publishing…': 'ప్రచురించబడుతోంది…',

    // Profile & Residence
    'Save Profile': 'ప్రొఫైల్ సేవ్ చేయండి',
    'Saving...': 'సేవ్ అవుతోంది...',
    'Complete Your Profile': 'మీ ప్రొఫైల్‌ను పూర్తి చేయండి',
    'Campus seller profile': 'క్యాంపస్ విక్రేత ప్రొఫైల్',
    'Sell / Rent': 'అమ్మండి / అద్దెకు',
    'Hostel Name': 'హాస్టల్ పేరు',
    'Room Number': 'గది నంబర్',
    'Phone / WhatsApp': 'ఫోన్ / వాట్సాప్',
    'Mobile / WhatsApp': 'మొబైల్ / వాట్సాప్',
    '10-digit mobile number': '10-అంకెల మొబైల్ నంబర్',
    'Saved to your profile so buyers can WhatsApp you.': 'మీ ప్రొఫైల్‌లో సేవ్ చేయబడింది, తద్వారా కొనుగోలుదారులు వాట్సాప్ చేయగలరు.',
    'Select your hostel...': 'మీ హాస్టల్‌ను ఎంచుకోండి...',
    'Save & Continue': 'సేవ్ చేసి కొనసాగండి',

    // Suggestions & Feedback Mail Section
    'GOT SUGGESTIONS FOR US?': 'మా కోసం సూచనలు ఉన్నాయా?',
    'Tell us what changes or new features you want in our website. Write your idea below or mail us directly.':
        'మా వెబ్‌సైట్‌లో మీరు కోరుకునే మార్పులు లేదా కొత్త ఫీచర్లను మాకు తెలియజేయండి. మీ ఆలోచనను క్రింద రాయండి లేదా నేరుగా మెయిల్ చేయండి.',
    'Write your suggestion...': 'మీ సూచనను ఇక్కడ రాయండి...',
    'Opening your mail app! Thank you for helping us improve.':
        'మీ మెయిల్ యాప్ తెరవబడుతోంది! మెరుగుపరచడానికి సహాయం చేసినందుకు ధన్యవాదాలు.',
    'Write another': 'మరో సూచన రాయండి',
    'Copy': 'కాపీ',
    'Copied': 'కాపీ అయింది',

    // Consent Banner
    'Accept': 'అంగీకరించండి',
    'Privacy Policy': 'గోప్యతా విధానం',
    'Terms of Service': 'సేవా నిబంధనలు',
    'Terms': 'నిబంధనలు',
    'Privacy': 'గోప్యత',
    'Grievance': 'ఫిర్యాదులు',
    'Auction Rules': 'వేలం నియమాలు',
};

const LOWERCASE_DICTIONARY: Record<string, string> = Object.fromEntries(
    Object.entries(EXACT_DICTIONARY).map(([k, v]) => [k.trim().toLowerCase(), v])
);

/**
 * Pattern-based instant translations for dynamic counts, hostel names, and buttons.
 */
function matchDynamicPattern(trimmed: string): string | null {
    // e.g. "2 items in Bhramaputra (Ganga B)"
    let m = trimmed.match(/^(\d+)\s+items?\s+in\s+(.+)$/i);
    if (m) {
        return `${m[2]}లో ${m[1]} వస్తువులు`;
    }

    // e.g. "0 items" / "5 items" / "1 item"
    m = trimmed.match(/^(\d+)\s+items?$/i);
    if (m) {
        return `${m[1]} వస్తువులు`;
    }

    // e.g. "No essentials in Bhramaputra (Ganga B) yet"
    m = trimmed.match(/^No\s+essentials\s+in\s+(.+)\s+yet$/i);
    if (m) {
        return `${m[1]}లో ఇంకా నిత్యావసరాలు లేవు`;
    }

    // e.g. "No listings in Bhramaputra (Ganga B) yet"
    m = trimmed.match(/^No\s+listings\s+in\s+(.+)\s+yet$/i);
    if (m) {
        return `${m[1]}లో ఇంకా లిస్టింగ్‌లు లేవు`;
    }

    // e.g. "Be the first to list an item in Vedavati."
    m = trimmed.match(/^Be the first to list an item in (.+)\.?$/i);
    if (m) {
        return `${m[1]}లో మొదటి వస్తువును లిస్ట్ చేయండి.`;
    }

    // e.g. "Bhramaputra (Ganga B) (Locked)"
    m = trimmed.match(/^(.+?)\s*\(Locked\)$/i);
    if (m) {
        return `${m[1]} (లాక్ చేయబడింది)`;
    }

    // e.g. "5 likes" / "1 like"
    m = trimmed.match(/^(\d+)\s+likes?$/i);
    if (m) {
        return `${m[1]} లైక్‌లు`;
    }

    // e.g. "5 views" / "1 view"
    m = trimmed.match(/^(\d+)\s+views?$/i);
    if (m) {
        return `${m[1]} వీక్షణలు`;
    }

    // e.g. "🔒 Ganga A Exclusive"
    m = trimmed.match(/^🔒\s*(.+)\s+Exclusive$/i);
    if (m) {
        return `🔒 ${m[1]} ప్రత్యేకమైనది`;
    }

    // e.g. "Vedavati Only"
    m = trimmed.match(/^(.+?)\s+Only$/i);
    if (m) {
        return `${m[1]} మాత్రమే`;
    }

    // e.g. "Showing 7 items across all hostels. Same-hostel students can buy or chat."
    m = trimmed.match(/^Showing\s+(\d+)\s+items?\s+across\s+all\s+hostels\.\s+Same-hostel\s+students\s+can\s+buy\s+or\s+chat\.?$/i);
    if (m) {
        return `అన్ని హాస్టళ్లలో ${m[1]} వస్తువులు చూపిస్తున్నాము. అదే హాస్టల్ విద్యార్థులు కొనవచ్చు లేదా చాట్ చేయవచ్చు.`;
    }

    return null;
}

/**
 * Determine whether a string should skip translation (pure numbers, symbols, already Telugu, emails, URLs).
 */
export function shouldSkipTranslation(raw: string): boolean {
    const trimmed = raw.trim();
    if (!trimmed) return true;
    // Already contains Telugu Unicode characters
    if (/[\u0C00-\u0C7F]/.test(trimmed)) return true;
    // Must contain at least two Latin letters (avoid translating "₹", "•", "1", "✦", "X")
    if (!/[a-zA-Z]{2,}/.test(trimmed)) return true;
    // Skip URLs and emails
    if (/^https?:\/\//i.test(trimmed) || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return true;
    // Skip pure time/currency formats like "11:20 PM", "₹500"
    if (/^(?:₹|\$|€)?\s*\d+(?:[.,:]\d+)*\s*(?:am|pm|%|kb|mb)?$/i.test(trimmed)) return true;
    return false;
}

/**
 * Synchronous instant lookup in the built-in SwapSociety Telugu dictionary.
 * Returns null if the string needs dynamic translation via /api/translate.
 */
export function lookupInstantTelugu(raw: string): string | null {
    const leadingMatch = raw.match(/^\s*/);
    const trailingMatch = raw.match(/\s*$/);
    const leading = leadingMatch ? leadingMatch[0] : '';
    const trailing = trailingMatch ? trailingMatch[0] : '';
    const trimmed = raw.trim();

    if (!trimmed) return raw;

    const exact = EXACT_DICTIONARY[trimmed] ?? LOWERCASE_DICTIONARY[trimmed.toLowerCase()];
    if (exact) {
        return `${leading}${exact}${trailing}`;
    }

    const dynamic = matchDynamicPattern(trimmed);
    if (dynamic) {
        return `${leading}${dynamic}${trailing}`;
    }

    return null;
}
