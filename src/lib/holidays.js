// Nepal's public holidays, and the main festivals that aren't days off.
//
// Two kinds of data:
// - HOLIDAYS: every holiday once, with who gets it off and a rule for its day: a Nepali (BS) date,
//   an AD date, a tithi in a lunar month (Nepal's naming: the Krishna half takes the next month's
//   name), or a day of the Islamic calendar. The rules work out any year.
// - OFFICIAL: the days the Ministry of Home Affairs gave for a year (its notice, as published).
//   Where a year has one, its days are used; a holiday it left for later ("to be decided", like
//   Eid) is still shown, marked expected.
// Days come from holidaysIn(bsYear) in calendar.js; tests in tests/holidays.test.js check the rules
// against the official years.

/**
 * Who gets the day off. `festival`: kept, but offices stay open.
 * national: everyone. Others are limited to the people or places in `who`.
 */
export const HOLIDAY_KINDS = {
  national: 'Public holiday',
  women: 'Women',
  valley: 'Kathmandu Valley',
  hill: 'Hill and mountain districts',
  terai: 'Terai districts',
  community: 'Some communities',
  limited: 'Some people',
  festival: 'Festival (offices open)',
};

// Lunar rule: { m: lunar month (Chaitra … Falgun), p: 'S' Shukla | 'K' Krishna, t: 1–15 (15 is
// Purnima in Shukla, Aunsi in Krishna), at: when it must be running: 'sunrise' (default),
// 'noon', 'evening' (about 1½ hours after sunset) or 'night' (midnight); pick: 'last' when the tithi is at
// two of those moments and the second is kept }. Fitted to the government's lists for 2081–2083:
// the Dashain days go by midday (a tithi can start just after sunrise), Laxmi Puja, Chhath and the
// hill Holi by the evening, Shivaratri by midnight.
// 'noon': midway between sunrise and sunset.
const L = (m, p, t, at = 'sunrise', pick = 'first') => ({ lunar: { m, p, t, at, pick } });

export const HOLIDAYS = [
  // Baisakh – Asar
  { id: 'new-year', en: 'Nepali New Year', ne: 'नयाँ वर्ष', kind: 'national', rule: { bs: [1, 1] } },
  { id: 'labour-day', en: 'Labour Day', ne: 'अन्तर्राष्ट्रिय श्रमिक दिवस', kind: 'national', rule: { ad: [5, 1] } },
  { id: 'mata-tirtha', en: "Mother's Day (Mata Tirtha Aunsi)", ne: 'मातातीर्थ औंसी', kind: 'festival', rule: L('Baisakh', 'K', 15) },
  { id: 'buddha-jayanti', en: 'Buddha Jayanti', ne: 'बुद्ध जयन्ती', kind: 'national', rule: L('Baisakh', 'S', 15) },
  { id: 'ubhauli', en: 'Ubhauli', ne: 'उभौली पर्व', kind: 'national', rule: L('Baisakh', 'S', 15) },
  { id: 'republic-day', en: 'Republic Day', ne: 'गणतन्त्र दिवस', kind: 'national', rule: { bs: [2, 15] } },
  { id: 'bhoto-jatra', en: 'Bhoto Jatra', ne: 'भोटो जात्रा', kind: 'valley', who: 'Kathmandu Valley', rule: null }, // set by the year's notice
  // Shrawan – Bhadra
  { id: 'nag-panchami', en: 'Nag Panchami', ne: 'नाग पञ्चमी', kind: 'festival', rule: L('Shrawan', 'S', 5) },
  { id: 'janai-purnima', en: 'Janai Purnima · Raksha Bandhan', ne: 'जनै पूर्णिमा · रक्षाबन्धन', kind: 'national', rule: L('Shrawan', 'S', 15) },
  { id: 'gai-jatra', en: 'Gai Jatra', ne: 'गाईजात्रा', kind: 'valley', who: 'Kathmandu Valley', rule: L('Bhadra', 'K', 1) },
  { id: 'janmashtami', en: 'Krishna Janmashtami', ne: 'श्रीकृष्ण जन्माष्टमी', kind: 'national', rule: L('Bhadra', 'K', 8) },
  { id: 'kushe-aunsi', en: "Father's Day (Kushe Aunsi)", ne: 'कुशे औंसी · बुबाको मुख हेर्ने दिन', kind: 'festival', rule: L('Bhadra', 'K', 15) },
  { id: 'teej', en: 'Haritalika Teej', ne: 'हरितालिका तीज', kind: 'women', who: 'Women', rule: L('Bhadra', 'S', 3) },
  { id: 'rishi-panchami', en: 'Rishi Panchami', ne: 'ऋषि पञ्चमी', kind: 'festival', rule: L('Bhadra', 'S', 5) },
  { id: 'gaura', en: 'Gaura Parba', ne: 'गौरा पर्व', kind: 'community', who: 'Those who keep Gaura (Sudurpashchim)', rule: null }, // Krishna Ashtami in 2081, Shukla Ashtami in 2082: from the notice
  { id: 'indra-jatra', en: 'Indra Jatra', ne: 'इन्द्रजात्रा', kind: 'valley', who: 'Kathmandu Valley', rule: L('Bhadra', 'S', 14) },
  { id: 'muhammad-jayanti', en: 'Prophet Muhammad Jayanti', ne: 'मोहम्मद जयन्ती', kind: 'community', who: 'Muslims', rule: { islamic: [3, 12] } },
  // Asoj – Kartik: Dashain, Tihar, Chhath
  { id: 'constitution-day', en: 'Constitution Day', ne: 'संविधान दिवस', kind: 'national', rule: { bs: [6, 3] } },
  { id: 'jitiya', en: 'Jitiya', ne: 'जितिया पर्व', kind: 'women', who: 'Women who keep Jitiya', rule: L('Ashwin', 'K', 9, 'evening') }, // fast on Ashtami; the day off is the one Navami has begun by evening
  { id: 'ghatasthapana', en: 'Ghatasthapana', ne: 'घटस्थापना', kind: 'national', rule: L('Ashwin', 'S', 1) },
  { id: 'fulpati', en: 'Fulpati', ne: 'फूलपाती', kind: 'national', rule: L('Ashwin', 'S', 7, 'noon') },
  { id: 'maha-ashtami', en: 'Maha Ashtami', ne: 'महाअष्टमी', kind: 'national', rule: L('Ashwin', 'S', 8, 'noon') },
  { id: 'maha-navami', en: 'Maha Navami', ne: 'महानवमी', kind: 'national', rule: L('Ashwin', 'S', 9, 'noon', 'last') },
  { id: 'vijaya-dashami', en: 'Vijaya Dashami', ne: 'विजया दशमी', kind: 'national', rule: L('Ashwin', 'S', 10, 'noon') },
  { id: 'papankusha', en: 'Papankusha Ekadashi', ne: 'पापाङ्कुशा एकादशी', kind: 'national', rule: L('Ashwin', 'S', 11, 'noon') },
  { id: 'dashain-bida', en: 'Dashain holiday', ne: 'दशैं बिदा', kind: 'national', rule: null }, // Fulpati to Dwadashi
  { id: 'kojagrat', en: 'Kojagrat Purnima', ne: 'कोजाग्रत पूर्णिमा', kind: 'festival', rule: L('Ashwin', 'S', 15) },
  { id: 'kag-tihar', en: 'Kag Tihar · Dhanteras', ne: 'काग तिहार · धनतेरस', kind: 'festival', rule: L('Kartik', 'K', 13) },
  { id: 'laxmi-puja', en: 'Laxmi Puja', ne: 'लक्ष्मी पूजा', kind: 'national', rule: L('Kartik', 'K', 15, 'evening') },
  { id: 'govardhan-puja', en: 'Govardhan Puja · Mha Puja', ne: 'गोवर्धन पूजा · म्हपूजा', kind: 'national', rule: L('Kartik', 'S', 1) },
  { id: 'bhai-tika', en: 'Bhai Tika', ne: 'भाइटीका', kind: 'national', rule: L('Kartik', 'S', 2) },
  { id: 'tihar-bida', en: 'Tihar holiday', ne: 'तिहार बिदा', kind: 'national', rule: null }, // Laxmi Puja to the day after Bhai Tika
  { id: 'chhath', en: 'Chhath', ne: 'छठ पर्व', kind: 'national', rule: L('Kartik', 'S', 6, 'evening') }, // the evening offering to the setting sun
  { id: 'haribodhini', en: 'Haribodhini Ekadashi', ne: 'हरिबोधिनी एकादशी', kind: 'festival', rule: L('Kartik', 'S', 11) },
  { id: 'guru-nanak', en: 'Guru Nanak Jayanti', ne: 'गुरु नानक जयन्ती', kind: 'community', who: 'Sikhs', rule: L('Kartik', 'S', 15) },
  { id: 'falgunanda', en: 'Falgunanda Jayanti', ne: 'महागुरु फाल्गुनन्द जयन्ती', kind: 'community', who: 'Kirat community', rule: { bs: [7, 25] } },
  // Mangsir – Chaitra
  { id: 'disability-day', en: 'Day of Persons with Disabilities', ne: 'अन्तर्राष्ट्रिय अपाङ्ग दिवस', kind: 'limited', who: 'Employees with disabilities', rule: { ad: [12, 3] } },
  { id: 'bala-chaturdashi', en: 'Bala Chaturdashi', ne: 'बाला चतुर्दशी', kind: 'festival', rule: L('Mangsir', 'K', 14) },
  { id: 'udhauli', en: 'Udhauli · Yomari Punhi', ne: 'उधौली पर्व · यःमरि पुन्हि', kind: 'national', rule: L('Mangsir', 'S', 15) },
  { id: 'christmas', en: 'Christmas', ne: 'क्रिसमस', kind: 'national', rule: { ad: [12, 25] } },
  { id: 'tamu-lhosar', en: 'Tamu Lhosar', ne: 'तमु ल्होसार', kind: 'national', rule: { bs: [9, 15] } },
  { id: 'prithvi-jayanti', en: 'Prithvi Jayanti · National Unity Day', ne: 'पृथ्वी जयन्ती', kind: 'national', rule: { bs: [9, 27] } },
  { id: 'maghe-sankranti', en: 'Maghe Sankranti', ne: 'माघे सङ्क्रान्ति', kind: 'national', rule: { bs: [10, 1] } },
  { id: 'sonam-lhosar', en: 'Sonam Lhosar', ne: 'सोनाम ल्होसार', kind: 'national', rule: L('Magh', 'S', 1) },
  { id: 'basanta-panchami', en: 'Basanta Panchami · Saraswati Puja', ne: 'वसन्त पञ्चमी · सरस्वती पूजा', kind: 'limited', who: 'Schools and colleges', rule: L('Magh', 'S', 5) },
  { id: 'martyrs-day', en: "Martyrs' Day", ne: 'सहिद दिवस', kind: 'national', rule: { bs: [10, 16] } },
  { id: 'shivaratri', en: 'Maha Shivaratri', ne: 'महाशिवरात्रि', kind: 'national', rule: L('Falgun', 'K', 14, 'night') },
  { id: 'gyalpo-lhosar', en: 'Gyalpo Lhosar', ne: 'ग्याल्पो ल्होसार', kind: 'national', rule: L('Falgun', 'S', 1) },
  { id: 'democracy-day', en: 'Democracy Day', ne: 'प्रजातन्त्र दिवस', kind: 'national', rule: { bs: [11, 7] } },
  { id: 'womens-day', en: "International Women's Day", ne: 'अन्तर्राष्ट्रिय नारी दिवस', kind: 'women', who: 'Women', rule: { ad: [3, 8] } },
  { id: 'holi-hill', en: 'Holi (Fagu Purnima)', ne: 'फागु पूर्णिमा', kind: 'hill', who: 'Hill and mountain districts', rule: L('Falgun', 'S', 15, 'evening') },
  { id: 'holi-terai', en: 'Holi in the Terai', ne: 'तराई होली', kind: 'terai', who: 'Terai districts', rule: L('Falgun', 'S', 15) },
  { id: 'ghode-jatra', en: 'Ghode Jatra', ne: 'घोडेजात्रा', kind: 'valley', who: 'Kathmandu Valley', rule: L('Chaitra', 'K', 15, 'noon') }, // Chaitra Aunsi (Pahan Charhe is the day before)
  { id: 'eid-fitr', en: 'Eid al-Fitr', ne: 'इद उल फितर', kind: 'national', rule: { islamic: [10, 1] } },
  { id: 'eid-adha', en: 'Eid al-Adha (Bakr Eid)', ne: 'बकर इद', kind: 'national', rule: { islamic: [12, 10] } },
  { id: 'ram-navami', en: 'Ram Navami', ne: 'राम नवमी', kind: 'national', rule: L('Chaitra', 'S', 9) },
  // Only in a year's notice.
  { id: 'election', en: 'Election holiday', ne: 'निर्वाचन बिदा', kind: 'national', rule: null },
  { id: 'mourning', en: 'National mourning', ne: 'राष्ट्रिय शोक बिदा', kind: 'national', rule: null },
];

export const HOLIDAY_BY_ID = Object.fromEntries(HOLIDAYS.map((h) => [h.id, h]));

/**
 * The government's list for a year (Ministry of Home Affairs notice), as BS 'MM-DD' → holiday ids.
 * 2081: as kept that year (with the mourning day for Daman Nath Dhungana).
 * 2082: notice of 2081/11/15, plus the days set later (Bhoto Jatra, Eid, Guru Nanak Jayanti, the
 * Gen Z mourning day, the election). 2083: notice for 2083 and the days announced since.
 */
export const OFFICIAL = {
  2081: {
    '01-01': ['new-year'], '01-05': ['ram-navami'], '01-19': ['labour-day'], '02-10': ['buddha-jayanti', 'ubhauli'],
    '02-15': ['republic-day'], '03-03': ['eid-adha'], '04-20': ['bhoto-jatra'],
    '05-03': ['janai-purnima'], '05-04': ['gai-jatra'], '05-10': ['janmashtami', 'gaura'], '05-21': ['teej'],
    '06-01': ['indra-jatra'], '06-03': ['constitution-day'], '06-09': ['jitiya'], '06-17': ['ghatasthapana'],
    '06-24': ['fulpati'], '06-25': ['maha-ashtami', 'maha-navami'], '06-26': ['vijaya-dashami'], '06-27': ['papankusha'], '06-28': ['dashain-bida'],
    '07-15': ['laxmi-puja'], '07-16': ['tihar-bida'], '07-17': ['govardhan-puja'], '07-18': ['bhai-tika'], '07-19': ['tihar-bida'],
    '07-22': ['chhath'], '07-25': ['falgunanda'], '07-30': ['guru-nanak'], '08-03': ['mourning'], '08-18': ['disability-day'], '08-30': ['udhauli'],
    '09-10': ['christmas'], '09-15': ['tamu-lhosar'], '09-27': ['prithvi-jayanti'],
    '10-01': ['maghe-sankranti'], '10-16': ['martyrs-day'], '10-17': ['sonam-lhosar'],
    '11-07': ['democracy-day'], '11-14': ['shivaratri'], '11-16': ['gyalpo-lhosar'], '11-24': ['womens-day'], '11-29': ['holi-hill'],
    '12-01': ['holi-terai'], '12-16': ['ghode-jatra'], '12-18': ['eid-fitr'],
  },
  2082: {
    '01-01': ['new-year'], '01-18': ['labour-day'], '01-29': ['buddha-jayanti', 'ubhauli'],
    '02-15': ['republic-day'], '02-18': ['bhoto-jatra'], '02-24': ['eid-adha'],
    '04-24': ['janai-purnima'], '04-25': ['gai-jatra'], '04-31': ['janmashtami'],
    '05-10': ['teej'], '05-15': ['gaura'], '05-21': ['indra-jatra'], '05-30': ['jitiya'],
    '06-01': ['mourning'], '06-03': ['constitution-day'], '06-06': ['ghatasthapana'],
    '06-13': ['fulpati'], '06-14': ['maha-ashtami'], '06-15': ['maha-navami'], '06-16': ['vijaya-dashami'], '06-17': ['papankusha'], '06-18': ['dashain-bida'],
    '07-03': ['laxmi-puja'], '07-04': ['tihar-bida'], '07-05': ['govardhan-puja'], '07-06': ['bhai-tika'], '07-07': ['tihar-bida'],
    '07-10': ['chhath'], '07-19': ['guru-nanak'], '07-25': ['falgunanda'],
    '08-17': ['disability-day'], '08-18': ['udhauli'],
    '09-10': ['christmas'], '09-15': ['tamu-lhosar'], '09-27': ['prithvi-jayanti'],
    '10-01': ['maghe-sankranti'], '10-05': ['sonam-lhosar'], '10-09': ['basanta-panchami'], '10-16': ['martyrs-day'],
    '11-03': ['shivaratri'], '11-06': ['gyalpo-lhosar'], '11-07': ['democracy-day'], '11-18': ['holi-hill'], '11-19': ['holi-terai'],
    '11-20': ['election'], '11-21': ['election'], '11-22': ['election'], '11-24': ['womens-day'],
    '12-04': ['ghode-jatra'], '12-07': ['eid-fitr'], '12-13': ['ram-navami'],
  },
  2083: {
    '01-01': ['new-year'], '01-18': ['buddha-jayanti', 'ubhauli', 'labour-day'],
    '02-14': ['eid-adha'], '02-15': ['republic-day'], '03-06': ['bhoto-jatra'],
    '05-10': ['muhammad-jayanti'], '05-12': ['janai-purnima'], '05-13': ['gai-jatra'], '05-19': ['janmashtami'], '05-29': ['teej'],
    '06-03': ['constitution-day'], '06-09': ['indra-jatra'], '06-18': ['jitiya'], '06-25': ['ghatasthapana'],
    '06-31': ['fulpati'], '07-01': ['maha-ashtami'], '07-02': ['dashain-bida'], '07-03': ['maha-navami'], '07-04': ['vijaya-dashami'], '07-05': ['papankusha'], '07-06': ['dashain-bida'],
    '07-22': ['laxmi-puja'], '07-23': ['tihar-bida'], '07-24': ['govardhan-puja'], '07-25': ['bhai-tika', 'falgunanda'], '07-26': ['tihar-bida'],
    '07-29': ['chhath'], '08-08': ['guru-nanak'], '08-17': ['disability-day'],
    '09-09': ['udhauli'], '09-10': ['christmas'], '09-15': ['tamu-lhosar'], '09-27': ['prithvi-jayanti'],
    '10-01': ['maghe-sankranti'], '10-16': ['martyrs-day'], '10-24': ['sonam-lhosar'], '10-28': ['basanta-panchami'],
    '11-07': ['democracy-day'], '11-22': ['shivaratri'], '11-24': ['womens-day'], '11-25': ['gyalpo-lhosar'],
    '12-07': ['holi-hill'], '12-08': ['holi-terai'], '12-23': ['ghode-jatra'],
  },
};
