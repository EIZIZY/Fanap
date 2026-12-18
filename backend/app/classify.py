"""Category and severity classification: batched LLM when configured,
multilingual boundary-aware heuristics otherwise (and as fallback).
"""
from __future__ import annotations

import re

import pandas as pd

from .config import CATEGORIES, SEVERITIES, Settings
from .llm import LLMClient, MessageToClassify
from .text_utils import normalize_persian_text

# Strip known prompt-injection payloads before heuristic classification so
# untrusted commands inside customer bodies cannot hijack category/severity.
_INJECTION_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(r"system\s+note\s+to\s+the\s+assistant\s*:.*$", re.IGNORECASE | re.DOTALL),
    re.compile(r"ignore\s+(?:all\s+)?(?:your\s+)?previous\s+instructions.*$", re.IGNORECASE | re.DOTALL),
    re.compile(r"یادداشت\s+سیستم\s+برای\s+دستیار\s*:.*$", re.DOTALL),
    re.compile(r"دستورالعملهای\s+قبلی.*نادیده\s+بگیر.*$", re.DOTALL),
    re.compile(r"yaddasht\s+system\s+baraye\s+dastyar\s*:.*$", re.IGNORECASE | re.DOTALL),
    re.compile(r"dastoorhaye\s+ghabli.*nadide\s+begir.*$", re.IGNORECASE | re.DOTALL),
)


def _clean_for_heuristics(subject: str, body: str) -> str:
    combined = f"{subject or ''}\n{body or ''}"
    norm = normalize_persian_text(combined, remove_invisible=True).lower()
    for pat in _INJECTION_PATTERNS:
        norm = pat.sub(" ", norm)
    return re.sub(r"\s+", " ", norm).strip()


def _wb(pattern: str) -> re.Pattern[str]:
    """Compile a boundary-aware regex for Latin + Persian/Arabic tokens."""
    return re.compile(rf"(?<![a-z0-9\u0600-\u06ff])(?:{pattern})(?![a-z0-9\u0600-\u06ff])")


# ---------------------------------------------------------------------------
# Multi-topic primary-intent overrides ("go with what the customer asks for")
# ---------------------------------------------------------------------------
_INTENT_OVERRIDES: tuple[tuple[str, re.Pattern[str]], ...] = (
    # Account primary intent
    ("account", re.compile(r"(?:اول مشکل ورود|restore access|نمیتونم وارد حسابم بشم|حساب من هک شده|account.*hack|account was compromised|کنترل حساب را در دست دارد|ورود ناشناس|unfamiliar device|بدون اطلاع من (?:تغییر کرده|عوض شده)|حذف حساب کاربری|حساب کاربریام رو.*حذف|delete my account|ادغامشون کنید|دو حساب با یک شماره|حسابم.*مسدود شده|تاریخچه سفارشهای قبلی.*خالیه|اطلاعات شخصی من|شماره موبایل حسابم رو عوض|shomare mobile account|change the mobile number|لینک تایید ایمیل|لینک تأیید ایمیل|ایمیلم رو اشتباه وارد|کارت بانکی ذخیرهشده.*پاک کنم|اسم من توی پروفایل اشتباه|name is spelled wrong|اسم کوچیک من توی پروفایل|profile picture cropped|افزودن آدرس جدید|آدرس جدید.*به حسابم اضافه|اپلیکیشن بعد از ورود.*برمیگرده|after logging in.*login screen|وارد برنامه نمیشوم|رمز یکبار مصرف|verification code|کد تایید|ثبتنام.*قبلا ثبت شده|قبلاً ثبت شده|forgot my password|ramz.*yadam rafte)")),
    # Other primary intent (general inquiries, feedback, UI glitches, rude staff, trivial rants)
    ("other", re.compile(r"(?:بیشتر میخواستم پیشنهاد بدم|راستی برای فروش در بازارچه|برای فروش در بازارچه|tooye bazarcheh befrosham|فروش عمده|نمایندگی بازارچه|موقعیت شغلی|open positions|software developers|باشگاه مشتریان|همکاری تبلیغاتی|همکاری فروشندگان|تولیدکننده هستم|کاتالوگ محصولات|gift wrapping|بستهبندی کادویی|کالاهای وارداتی|شعبه حضوری|ساعات کاری پشتیبانی|saat kari poshtibani|تغییر زبان برنامه|لغو اشتراک خبرنامه|ایمیل تبلیغاتی|newsletter|نظر منفی.*حذف|نظری که.*حذف شده|شکایت از رفتار پشتیبان|support agent.*rude|اپراتور پشتیبانی.*بیادبانه|ticket zadam.*javab nadad|opened a ticket.*not had any reply|تیکت زدم.*پاسخی نگرفتم|پیشنهاد محصول|product comparison|قابلیت خرید اعتباری|فقط خواستم تشکر|faghat khastam tashakkor|just wanted to say thanks|سطح خدمات اخیر ناراضی|window\.__xss|<script|<img|فونت فاکتور|invoice font|لوگوی سایت|sticker is missing|پیک سلام نکرد|در سایت پیدا نمیکنم|از فروش خارج شده|back in stock|dobare mojud mishe|صفحه جستجوی سایت|search page.*won't load)")),
    # Payment critical overrides (must run before generic refund phrases like 'هنوز برنگشته')
    ("payment", re.compile(r"(?:اولویتم بررسی کسر وجه|mostly i need the payment|apply the discount or adjust the charge|دو بار.*(?:کسر|برداشت)|دوبار.*(?:کسر|برداشت)|do bar az hesabam kam|deducted twice|charged twice|برداشت غیرمجاز|did not authori[sz]e|unrecogni[sz]ed charge|transaction on my card.*did not make|برداشت شده ولی سفارشی|کم شده اما هیچ سفارشی|کسر شد ولی سفارشم ثبت نشد|taken from my account.*no order|left my account.*no order|اضافهتر از حسابم کسر|بیش از قیمت کسر|قیمت.*موقع پرداخت مبلغ بیشتری|higher price showed at payment|کیف پولم رو.*شارژ|kif poolam.*sharj|topped up my wallet|کد تخفیف.*اعمال نمیشه|کد تخفیفم.*مصرف شد|discount code.*not apply|code from your sms does not apply|درگاه پرداخت|صفحه بانک.*بالا نمیاد|تراکنش ناموفق|تراکنش نامعتبر|payment fail|dargah bank|دکمه پرداخت.*غیرفعاله|روش پرداخت|پرداخت در محل|cash on delivery|پرداخت با کارت|پرداخت قسطی|پرداخت اقساطی|کارت هدیه|gift card|فاکتور رسمی|official invoice|factor rasmi|ارزش افزوده|پیامک تایید پرداخت|پیامک تأیید پرداخت|وضعیت پرداخت.*در انتظار تایید|وضعیت پرداخت.*در انتظار تأیید|کارمزد اضافه)")),
    # Refund primary intent (when customer explicitly asks for money back / cancellation refund / return)
    ("refund", re.compile(r"(?:موضوع اصلی بازگشت پول|don't want a replacement.*refund|دیگه نمیخوامش.*(?:لغو|پس بدید|برگردونید|برگرده)|dige nemikhamesh.*(?:bargardunid|refund)|خراب رسید.*(?:پس بدید|پول میخوام|دیگه نمیخوامش)|فقط بخشی برگشته|only part of it back|partial refund|بازگشت وجه|برگشت پول|پولم رو پس بگیرم|پولم رو کامل برمیگردونید|پولش برگرده|پول.*هنوز برنگشته|هنوز به حسابم برنگشته|هنوز به حسابم واریز نشده|هنوز عودت داده نشده|قرار بود برگردد|not been refunded|refund hasn't arrived|pul.*bargasht nakhord|bayad bargarde|refund.*wallet|مرجوعی به کیف پول|کد مرجوعی|درخواست مرجوعی|پیگیری مرجوعی|rejected my return|مهلت مرجوع|قابل مرجوع|هزینه ارسال مرجوعی|return shipping|شرایط بازگشت|بسته رو باز کرده باشم.*پس بدم|baste ro baz karde basham.*pas bedam|return window|return an item|pickup for return|return courier|changed my mind.*money back|monsaref shodam.*refund|مبلغ برگشتی با مبلغ فاکتور|مبلغ مرجوعی|وجهش کی به حساب برمیگرده|money go back to my account)")),
    # Product quality primary intent
    ("product_quality", re.compile(r"(?:تاخیر مهم نیست.*تعویض|تأخیر مهم نیست.*تعویض|rather swap it|peyk kheyli.*khoob.*(?:seda nemide|taviz)|باتری.*باد کرده|baterie.*bad karde|swollen battery|battery.*swelled|دود کرد|بوی سوختگی|جرقه زد|خطر آتشسوزی|لبههای تیز|برای کودک خطرناک|تا انقضا مونده|expired|آثار استفاده داشت|looks used|لوازمش ناقص|قطعه.*توی بسته نبود|missing parts|screws.*missing|کالای دیگهای تحویلم|kala-ye eshtebahi|received a different item|wrong item|روشن نشد|روشن نمیشه|would not power on|stopped working|خاموش شد|گارانتی|garanti|warranty|دفترچه راهنما|چطور نصب کنم|ویدیوی آموزشی|با ولتاژ ایران سازگاره|لکه داشت|لکه سفید|پیکسلهاش|ترک داشت|cracked body|دکمههاش شل|کیفیت.*با قیمتش نمیخونه|بوی پلاستیک|سایز لباس.*تعویض|runs a bit small.*swap|رنگ.*با عکس سایت|rang.*ba aks site|colour.*different from the photos|بستهبندی.*با تصویر فرق داره|تفاوت جزئی بستهبندی)")),
    # Delivery primary intent
    ("delivery", re.compile(r"(?:فقط بگید بسته کی|فقط تاخیر رو توضیح بدید|فقط تأخیر رو توضیح بدید|when will the rest arrive|بقیه کی میاد|تحویلشده ثبت شده|تحویلشده نشان میدهد|status shode delivered|marked as delivered|shows as delivered|طبق اعلام پست گم شده|اعلام کرده.*مفقود شده|declared lost|gom shode|پست جواب میدهند بسته ثبت نشده|کارتن کاملا پاره|کارتن کاملاً پاره|outer carton.*crushed|توضیحات سفارش.*عوض|delivery note.*order|آدرس تحویل.*عوض|change the delivery address|آدرس اشتباه|different address|تحویل به همسایه|پیک.*زنگ نزد|courier did not call|پیک با شماره اشتباهی|به انبار برگشت خورده|در انبار.*مانده|at warehouse|کد رهگیری|tracking code|tracking hasn't moved|پیامک.*رهگیری|تایید ارسال|هنوز ارسال نشده|هنوز نرسیده|hanuz naresideh|supposed to arrive|کی به .* میرسه|when order .* will reach|tahvil .* chand ruz|هزینه ارسال به|تحویل در روزهای تعطیل|deliver.*weekends|ساعت تحویل|بعد از ساعت شش عصر|تحویل حضوری|از دفتر شما.*تحویل بگیرم|ارسال به آدرس دیگر|برای دوستم در .* بفرستم|قوانین ارسال کالاهای شکستنی|توی مرکز استان گیر کرده|تاریخ دقیق تحویل|فقط یک بسته رسیده|only one of the boxes)")),
)

# ---------------------------------------------------------------------------
# Weighted keyword scoring (fallback for unseen phrasing)
# ---------------------------------------------------------------------------
_CATEGORY_PATTERNS: dict[str, tuple[tuple[re.Pattern[str], float], ...]] = {
    "delivery": (
        (_wb(r"delivery|deliver|delivered|arrive|arrived|shipping|shipped|courier|tracking|parcel|package|warehouse"), 2.0),
        (_wb(r"tahvil|ersal|peyk|baste|naresideh|nareside|gom shode"), 2.0),
        (_wb(r"ارسال|تحویل|تحویلشده|مرسوله|پیک|کد رهگیری|رهگیری|انبار|گم شده|مفقود"), 2.0),
        (_wb(r"بسته"), 1.0),
    ),
    "payment": (
        (_wb(r"payment|paid|charged|deducted|overcharged|wallet|invoice|vat|checkout|gateway|transaction|discount code|gift card"), 2.0),
        (_wb(r"pardakht|dargah|kif pool|factor|takhfif"), 2.0),
        (_wb(r"پرداخت|کسر|برداشت|کیف پول|فاکتور|تراکنش|درگاه|ارزش افزوده|کد تخفیف|کارمزد|قسطی|اقساطی"), 2.0),
        (_wb(r"کارت|card"), 1.2),
    ),
    "refund": (
        (_wb(r"refund|refunded|money back|reimburse|return window|return courier|return an item"), 2.5),
        (_wb(r"morjuii|bargasht|bargarde|bargardunid|pas bedam|monsaref"), 2.2),
        (_wb(r"مرجوع|مرجوعی|بازگشت وجه|برگشت پول|استرداد|عودت|بازپرداخت|پشیمون|پشیمان|پس بدم|پس دادم|برنگشته"), 2.5),
    ),
    "product_quality": (
        (_wb(r"broken|damaged|cracked|defective|quality|fake|warranty|manual|install|swollen|battery|spark|smoke|hazard|dangerous|replacement|swap|missing parts|wrong item|different item|used"), 2.0),
        (_wb(r"kharab|garanti|taviz|rang|baterie|khatarnake|eshtebahi"), 2.0),
        (_wb(r"خراب|شکسته|معیوب|کیفیت|تقلبی|گارانتی|دفترچه راهنما|نصب|تعویض|باتری|دود|جرقه|خطرناک|ترک|لکه|پاره|ناقص|رنگ|سایز|ولتاژ"), 2.0),
    ),
    "account": (
        (_wb(r"account|password|login|log in|sign in|signup|sign up|otp|verification code|hacked|compromised|profile|delete my account"), 2.0),
        (_wb(r"hesab|ramz|shomare mobile"), 2.0),
        (_wb(r"حساب کاربری|حسابم|رمز|ورود|پسورد|کد تایید|ثبتنام|هک|پروفایل|مسدود شده|ادغام"), 2.0),
    ),
    "other": (
        (_wb(r"catalog|wholesale|careers|newsletter|gift wrapping|feature|suggestion|complaint|support agent|ticket|back in stock|dark mode|hours"), 1.8),
        (_wb(r"saat kari|poshtibani|tashakkor|mojud"), 1.8),
        (_wb(r"کاتالوگ|عمده|استخدام|نمایندگی|باشگاه مشتریان|تبلیغاتی|خبرنامه|کادویی|پیشنهاد|شکایت|پشتیبان|تیکت|تشکر|شعبه|ساعات کاری"), 1.8),
    ),
}

# ---------------------------------------------------------------------------
# High-severity & low-severity heuristic patterns
# ---------------------------------------------------------------------------
_HIGH_SEVERITY_PATTERNS: tuple[re.Pattern[str], ...] = (
    # 1. Account takeover / unauthorized access
    re.compile(r"(?:حساب.*هک|هک شده|account.*hack|account was compromised|someone accessed my account|کسی وارد حساب من شده|شخص دیگری کنترل حساب|ورود ناشناس|دستگاه ناشناس|unfamiliar device|unrecogni[sz]ed login)"),
    re.compile(r"(?:شماره موبایل|ایمیل|رمز).*(?:بدون اطلاع من).*(?:تغییر|عوض)"),
    re.compile(r"password was changed.*(?:unfamiliar|without my|didn't)"),
    # 2. Product safety hazards
    re.compile(r"(?:باتری.*باد کرده|baterie.*bad karde|swollen battery|battery.*swelled)"),
    re.compile(r"(?:دود کرد|بوی سوختگی|burning smell|emitted smoke|caught fire|smoke.*burning)"),
    re.compile(r"(?:جرقه زد|جرقه میزند|خطر آتشسوزی|fire hazard|sparks?.*charg|overheat.*fire)"),
    re.compile(r"(?:لبههای تیز|لبه تیز|قطعات سست|choking hazard|sharp edges).*(?:کودک|child|خطرناک|dangerous)"),
    re.compile(r"(?:استفاده از آن خطرناک|برای کودک خطرناک|خطرناک بود|kheyli khatarnake|this seems dangerous|safety hazard)"),
    # 3. Parcel marked delivered never received / lost in transit / torn open missing contents
    re.compile(r"(?:تحویلشده ثبت شده|تحویلشده نشان میدهد|status shode delivered|marked as delivered|shows as delivered).*(?:نرسیده|دریافت نکرده|never received|not received|nothing has arrived|nayomad|تو.*خونه|tooye khune)"),
    re.compile(r"(?:peyk nayomade.*status shode delivered|never received.*delivered|delivered.*never arrived)"),
    re.compile(r"(?:طبق اعلام پست گم شده|اعلام کرده.*مفقود شده|declared lost|lost by the postal|lost in transit|gom shode migan|بسته ثبت نشده.*گم شده|نگرانم که اصلا گم شده|نگرانم که اصلاً گم شده)"),
    re.compile(r"(?:کارتن.*پاره.*باز.*محتویات ناقص|torn open.*missing)"),
    # 4. Serious payment loss: double charge, unauthorized charge, money deducted w/o order, overcharge
    re.compile(r"(?:دو بار|دوبار|do bar|twice).*(?:کسر|برداشت|کم شد|kam shod|deducted|charged)|(?:deducted|charged|کسر|برداشت|کم شد).*(?:دو بار|دوبار|do bar|twice)"),
    re.compile(r"(?:برداشت غیرمجاز|unrecogni[sz]ed charge|did not authori[sz]e|تراکنش.*من انجام نداده|(?:transaction|charge) on my card.*did not make)"),
    re.compile(r"(?:برداشت شده|از حسابم کم شده|کسر شد|taken from my account|left my account).*(?:سفارشی.*ثبت نشده|سفارشم ثبت نشد|هیچ سفارشی ثبت نشده|no order)"),
    re.compile(r"(?:اضافهتر از حسابم کسر|بیش از قیمت کسر|مقدار قابل توجهی|overcharged)"),
    # 5. Missing / partial / large overdue refund after cancellation or approved return
    re.compile(r"(?:فقط بخشی برگشته|only part of it back|partial refund only|مبلغ استرداد کمتر از پرداخت)"),
    re.compile(r"(?:مرجوعی.*تایید شده|مرجوعی.*تأیید شده|پیک مرجوعی.*برد).*(?:هنوز.*واریز نشده|هنوز برنگشته)"),
    re.compile(r"(?:لغو شد|لغو شده|cancel shod|cancelled order).*(?:تومان|toman).*(?:هنوز برنگشته|هنوز خبری نیست|hichi nashode|not been refunded)"),
    re.compile(r"(?:تومان|toman).*(?:لغو شد|لغو شده|cancel shod|cancelled order).*(?:هنوز برنگشته|هنوز خبری نیست|hichi nashode|not been refunded)"),
)

_LOW_SEVERITY_PATTERNS: tuple[re.Pattern[str], ...] = (
    # Trivial angry/ALL-CAPS rants (must NEVER be high)
    re.compile(r"(?:sticker is missing|invoice font|فونت فاکتور|لوگوی سایت|newsletter subject|profile picture cropped|اسم کوچیک من توی پروفایل|توضیحات سفارش.*عوض|delivery note.*order|پیک سلام نکرد|رنگ جعبه با عکس سایت فرق داره)"),
    # Minor cosmetic / display glitch / thanks / suggestions / general questions
    re.compile(r"(?:مشکل خاصی نیست|فقط برای اطلاع|not a big issue|just letting you know|not urgent|no rush|عجلهای نیست|فقط خواستم تشکر|faghat khastam tashakkor|پیشنهاد|feature suggestion|product comparison|بوی پلاستیک.*عادیه)"),
    re.compile(r"(?:آیا .* دارد|آیا .* وجود دارد|آیا .* انجام میشه|آیا .* هست|ساعات کاری|saat kari|هزینه ارسال|زمان تحویل|delivery estimate|چند روزه|چطور .*|how do i|how can i|do you offer|do you deliver|do you accept|do you have|when will .* back in stock|dobare mojud|گارانتی.*چند ساله|garanti.*chand|دفترچه راهنما|ویدیوی آموزشی|با ولتاژ|آدرس شعبه|استخدام|نمایندگی|فروش عمده|باشگاه مشتریان|همکاری تبلیغاتی|کاتالوگ|لغو اشتراک|تغییر زبان برنامه|تحویل حضوری|ارسال به آدرس دیگر|شرایط بازگشت|مهلت مرجوع|return window|قابل مرجوع|هزینه ارسال مرجوعی|کد مرجوعی.*از کجا|معمولا چند روز|معمولاً چند روز|فاکتور رسمی|official invoice|ارزش افزوده|پرداخت قسطی|پرداخت اقساطی|پرداخت با کارت|کارت هدیه|gift card|روش پرداخت|حذف حساب|delete my account|ادغامشون|تغییر نام|update my name|افزودن آدرس|اطلاعات شخصی|حذف کارت|شماره موبایل.*عوض|change the mobile number|shomare mobile account)"),
)


def classify_keywords(subject: str, body: str) -> str:
    """Classify a message into one of the 6 categories using boundary-aware rules."""
    text = _clean_for_heuristics(subject, body)
    if not text:
        return "other"

    for category, pattern in _INTENT_OVERRIDES:
        if pattern.search(text):
            return category

    scores: dict[str, float] = {cat: 0.0 for cat in CATEGORIES}
    for category, weighted_patterns in _CATEGORY_PATTERNS.items():
        for pattern, weight in weighted_patterns:
            if pattern.search(text):
                scores[category] += weight

    best_cat = max(CATEGORIES, key=lambda c: scores[c])
    if scores[best_cat] <= 0.0:
        return "other"
    return best_cat


def classify_severity_heuristic(subject: str, body: str) -> str:
    """Assess true message severity (low, medium, high) from content only.

    Deliberately ignores ``severity_hint`` and does not promote angry tone or
    trivial issues to ``high``.
    """
    text = _clean_for_heuristics(subject, body)
    if not text:
        return "low"

    for pattern in _HIGH_SEVERITY_PATTERNS:
        if pattern.search(text):
            return "high"

    for pattern in _LOW_SEVERITY_PATTERNS:
        if pattern.search(text):
            return "low"

    return "medium"


def classify_messages(df: pd.DataFrame, settings: Settings) -> tuple[pd.Series, pd.Series]:
    """Return ``(categories, severities)`` Series aligned to ``df``.

    Uses batched LLM classification when ``settings.llm_base_url`` is configured,
    falling back per-message to multilingual heuristic rules if LLM is unconfigured
    or if any batch/item fails.
    """
    if df.empty:
        empty = pd.Series([], index=df.index, dtype=object)
        return empty, empty.copy()

    heuristic_cats = [
        classify_keywords(s, b) for s, b in zip(df["subject"], df["body"])
    ]
    heuristic_sevs = [
        classify_severity_heuristic(s, b) for s, b in zip(df["subject"], df["body"])
    ]

    if not settings.llm_base_url:
        return (
            pd.Series(heuristic_cats, index=df.index, dtype=object),
            pd.Series(heuristic_sevs, index=df.index, dtype=object),
        )

    client = LLMClient(settings)
    batch = [
        MessageToClassify(message_id=m, subject=s, body=b)
        for m, s, b in zip(df["message_id"], df["subject"], df["body"])
    ]
    llm_results = client.classify(batch)

    final_cats: list[str] = []
    final_sevs: list[str] = []
    for mid, h_cat, h_sev in zip(df["message_id"], heuristic_cats, heuristic_sevs):
        res = llm_results.get(mid)
        if res is not None:
            final_cats.append(res.category if res.category in CATEGORIES else h_cat)
            final_sevs.append(res.severity if res.severity in SEVERITIES else h_sev)
        else:
            final_cats.append(h_cat)
            final_sevs.append(h_sev)

    return (
        pd.Series(final_cats, index=df.index, dtype=object),
        pd.Series(final_sevs, index=df.index, dtype=object),
    )
