// What each published line means, in Roman Urdu and in Urdu. These are this site's own
// translations, not the publishers', so answers show them after the English line and never
// in quotation marks. They are fixed text, because models garbled the advice at times.

const MEANINGS = [
  ["It’s a great day to be active outside.",
    "Bahar nikalne aur khel kood ke liye bohat acha din hai.",
    "باہر نکلنے اور کھیل کود کے لیے بہت اچھا دن ہے۔"],
  ["It’s a good day to be active outside.",
    "Bahar nikalne aur khel kood ke liye acha din hai.",
    "باہر نکلنے اور کھیل کود کے لیے اچھا دن ہے۔"],
  ["Unusually sensitive people: Consider making outdoor activities shorter and less intense. Watch for symptoms such as coughing or shortness of breath. These are signs to take it easier.",
    "Jo log aaloodgi se bohat jaldi mutasir hote hain, woh bahar ki activities kam waqt ki aur halki rakhne ka sochein. Khansi ya saans phoolne par nazar rakhein. Aisa ho to raftar kam kar dein.",
    "جو لوگ آلودگی سے بہت جلدی متاثر ہوتے ہیں، وہ باہر کی سرگرمیاں مختصر اور ہلکی رکھنے کا سوچیں۔ کھانسی یا سانس پھولنے پر نظر رکھیں۔ ایسا ہو تو رفتار کم کر دیں۔"],
  ["Sensitive groups: Make outdoor activities shorter and less intense. It’s OK to be active outdoors, but take more breaks. Watch for symptoms such as coughing or shortness of breath.",
    "Hassas log (jaise dil ya saans ke mareez, bachay aur buzurg) bahar ki activities kam waqt ki aur halki rakhein. Bahar jana theek hai, lekin ziada waqfay lein. Khansi ya saans phoolne par nazar rakhein.",
    "حساس لوگ (جیسے دل یا سانس کے مریض، بچے اور بزرگ) باہر کی سرگرمیاں مختصر اور ہلکی رکھیں۔ باہر جانا ٹھیک ہے، لیکن زیادہ وقفے لیں۔ کھانسی یا سانس پھولنے پر نظر رکھیں۔"],
  ["Make outdoor activities shorter and less intense. It’s OK to be active outdoors, but take more breaks. Watch for symptoms such as coughing or shortness of breath.",
    "Bahar ki activities kam waqt ki aur halki rakhein. Bahar jana theek hai, lekin ziada waqfay lein. Khansi ya saans phoolne par nazar rakhein.",
    "باہر کی سرگرمیاں مختصر اور ہلکی رکھیں۔ باہر جانا ٹھیک ہے، لیکن زیادہ وقفے لیں۔ کھانسی یا سانس پھولنے پر نظر رکھیں۔"],
  ["People with asthma: Follow your asthma action plan and keep quick relief medicine handy.",
    "Damay ke mareez apne asthma action plan par amal karein aur foran aaram dene wali dawa paas rakhein.",
    "دمے کے مریض اپنے asthma action plan پر عمل کریں اور فوری آرام دینے والی دوا پاس رکھیں۔"],
  ["People with heart disease: Symptoms such as palpitations, shortness of breath, or unusual fatigue may indicate a serious problem. If you have any of these, contact your health care provider.",
    "Dil ke mareez: dil ki tez dharkan, saans phoolna ya ghair mamooli thakan kisi baray maslay ki nishani ho sakti hai. Aisa ho to apne doctor se rabta karein.",
    "دل کے مریض: دل کی تیز دھڑکن، سانس پھولنا یا غیر معمولی تھکن کسی بڑے مسئلے کی نشانی ہو سکتی ہے۔ ایسا ہو تو اپنے ڈاکٹر سے رابطہ کریں۔"],
  ["Reduce long or intense activities. Take more breaks during outdoor activities.",
    "Lambi ya sakht activities kam karein. Bahar ki activities mein ziada waqfay lein.",
    "لمبی یا سخت سرگرمیاں کم کریں۔ باہر کی سرگرمیوں میں زیادہ وقفے لیں۔"],
  ["Avoid long or intense outdoor activities. Consider rescheduling or moving activities indoors.",
    "Bahar ki lambi ya sakht activities se parhez karein. Inhein kisi aur waqt ya indoors karne ka sochein.",
    "باہر کی لمبی یا سخت سرگرمیوں سے پرہیز کریں۔ انہیں کسی اور وقت یا اندر کرنے کا سوچیں۔"],
  ["Avoid long or intense activities. Consider rescheduling or moving activities indoors.",
    "Lambi ya sakht activities se parhez karein. Inhein kisi aur waqt ya indoors karne ka sochein.",
    "لمبی یا سخت سرگرمیوں سے پرہیز کریں۔ انہیں کسی اور وقت یا اندر کرنے کا سوچیں۔"],
  ["Avoid all physical activity outdoors. Reschedule to a time when air quality is better or move activities indoors.",
    "Bahar har qisam ki jismani activity se parhez karein. Usay behtar hawa wale waqt par rakhein ya indoors karein.",
    "باہر ہر قسم کی جسمانی سرگرمی سے پرہیز کریں۔ اسے بہتر ہوا والے وقت پر رکھیں یا اندر کریں۔"],
  ["Avoid all physical activity outdoors.",
    "Bahar har qisam ki jismani activity se parhez karein.",
    "باہر ہر قسم کی جسمانی سرگرمی سے پرہیز کریں۔"],
  ["Remain indoors and keep activity levels low. Follow tips for keeping particle levels low indoors.",
    "Ghar ke andar rahein aur kam mehnat wale kaam karein. Ghar ke andar ki hawa saaf rakhne ki hidayat par amal karein.",
    "گھر کے اندر رہیں اور کم محنت والے کام کریں۔ گھر کے اندر کی ہوا صاف رکھنے کی ہدایات پر عمل کریں۔"],
  ["Great day to be active outside!",
    "Bahar khelne ke liye bohat acha din hai!",
    "باہر کھیلنے کے لیے بہت اچھا دن ہے!"],
  ["Good day to be active outside!",
    "Bahar khelne ke liye acha din hai!",
    "باہر کھیلنے کے لیے اچھا دن ہے!"],
  ["Students who are unusually sensitive to air pollution could have symptoms.",
    "Jo bachay aaloodgi se bohat jaldi mutasir hote hain, unhein takleef ho sakti hai.",
    "جو بچے آلودگی سے بہت جلدی متاثر ہوتے ہیں، انہیں تکلیف ہو سکتی ہے۔"],
  ["It’s OK to be active outside, especially for short activities such as recess and physical education (PE).",
    "Bahar khelna theek hai, khaas tor par kam waqt ki activities jaise break aur PE.",
    "باہر کھیلنا ٹھیک ہے، خاص طور پر کم وقت کی سرگرمیاں جیسے وقفہ اور پی ای۔"],
  ["For longer activities such as athletic practice, take more breaks and do less intense activities. Watch for symptoms and take action as needed.",
    "Lambi activities, jaise sports practice, mein ziada waqfay lein aur halki activities karein. Takleef ki alamaat par nazar rakhein aur zaroorat ho to qadam uthayein.",
    "لمبی سرگرمیوں، جیسے کھیلوں کی مشق، میں زیادہ وقفے لیں اور ہلکی سرگرمیاں کریں۔ تکلیف کی علامات پر نظر رکھیں اور ضرورت ہو تو قدم اٹھائیں۔"],
  ["Students with asthma should follow their asthma action plans and keep their quick-relief medicine handy.",
    "Damay wale bachay apne asthma action plan par amal karein aur foran aaram dene wali dawa paas rakhein.",
    "دمے والے بچے اپنے asthma action plan پر عمل کریں اور فوری آرام دینے والی دوا پاس رکھیں۔"],
  ["For all outdoor activities, take more breaks and do less intense activities.",
    "Bahar ki tamam activities mein ziada waqfay lein aur halki activities karein.",
    "باہر کی تمام سرگرمیوں میں زیادہ وقفے لیں اور ہلکی سرگرمیاں کریں۔"],
  ["Consider moving longer or more intense activities indoors or rescheduling them to another day or time. Watch for symptoms and take action as needed.",
    "Lambi ya sakht activities ko indoors, ya kisi aur din ya waqt par karne ka sochein. Takleef ki alamaat par nazar rakhein aur zaroorat ho to qadam uthayein.",
    "لمبی یا سخت سرگرمیوں کو اندر، یا کسی اور دن یا وقت پر کرنے کا سوچیں۔ تکلیف کی علامات پر نظر رکھیں اور ضرورت ہو تو قدم اٹھائیں۔"],
  ["Move all activities indoors or reschedule them to another day.",
    "Tamam activities indoors karein ya kisi aur din par rakhein.",
    "تمام سرگرمیاں اندر کریں یا کسی اور دن پر رکھیں۔"],
];

const COLUMN = { roman_urdu: 1, urdu: 2 };
// In front of every meaning, so that it is not taken for the published words.
const LABELS = { roman_urdu: "Matlab:", urdu: "مطلب:" };

/** The languages a guidance answer can add a meaning in. English needs none. */
export const LANGUAGE_IDS = ["english", ...Object.keys(COLUMN)];

export class GuidanceMeaning {
  /** The meaning of published lines as { meaning }, or {} for English. */
  static of(lines, language) {
    const column = COLUMN[language];
    if (!column) return {};
    return { meaning: `${LABELS[language]} ` + lines.map((line) => MEANINGS.find((entry) => entry[0] === line)[column]).join(" ") };
  }
}
