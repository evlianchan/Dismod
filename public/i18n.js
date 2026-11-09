(() => {
  const translations = {
    'مرحباً بك في مساحتك الخاصة':'Welcome to your private space',
    'تواصل بروعة.':'Connect beautifully.',
    'مكان دافئ وأنيق للتحدث مع أصدقائك بحرية وخصوصية.':'A warm, elegant place to chat with your friends freely and privately.',
    'تسجيل الدخول':'Log in','حساب جديد':'Create account','اسم الحساب (Handle - بأحرف صغيرة لإضافتك)':'Username (handle — lowercase, used to find you)',
    'مثال: panda_21':'e.g. panda_21','الاسم المعروض (Display Name - يظهر للجميع)':'Display name (visible to everyone)',
    'مثال: 🐼 PANDA':'e.g. 🐼 PANDA','كلمة المرور':'Password','إنشاء حساب':'Create account',
    'لا يلزم وجود بريد إلكتروني. اسمك المعروض يظهر في المحادثات وHandle للبحث.':'No email required. Your display name appears in chats; your handle is used for search.',
    'تصغير / إظهار قائمة الأصدقاء':'Collapse / show friends list','ملفك الشخصي':'Your profile','اسم العرض':'Display name','لا توجد سيرة ذاتية.':'No bio yet.',
    'تغيير الثيم':'Change theme','الرسائل والأصدقاء':'Messages & Friends','إدارة الأصدقاء والمحادثات':'Manage friends and conversations',
    'إرسال طلب صداقة':'Send friend request','الأصدقاء':'Friends','المجموعات':'Groups','أضف صديقاً لبدء المحادثة ✨':'Add a friend to start chatting ✨',
    '👥 إنشاء مجموعة':'👥 Create group','متصل في مساحتك الخاصة':'Online in your private space','لم يتم اختيار محادثة':'No conversation selected',
    'اختر صديقاً من القائمة الجانبية أو أرسل طلب صداقة جديد لبدء التحدث.':'Choose a friend from the sidebar or send a new friend request to start chatting.',
    'العودة للقائمة':'Back to list','اسم الصديق':'Friend name','إلغاء الرد':'Cancel reply','المستخدم':'User','محتوى الرسالة...':'Message content...',
    'إدراج إيموجي':'Insert emoji','صور متحركة GIFs':'GIFs','ابحث عن صورة متحركة...':'Search GIFs...','مسح':'Clear','🔥 رائج':'🔥 Trending',
    'أنمي':'Anime','ردود فعل':'Reactions','مضحك':'Funny','حب':'Love','حزين':'Sad','غاضب':'Angry','رقص':'Dance','قطط':'Cats',
    '😊 الإيموجي':'😊 Emoji','🖼️ الملصقات':'🖼️ Stickers','إيموجيات المجموعة':'Group emojis','إيموجيات هذه المجموعة':'Emojis for this group',
    'الطلبات الواردة':'Incoming requests','الطلبات المرسلة':'Sent requests','لا توجد مجموعات بعد. أنشئ مجموعتك الأولى 👥':'No groups yet. Create your first group 👥',
    'لا توجد محادثات أو أصدقاء. أضف صديقاً! ✨':'No chats or friends yet. Add a friend! ✨','في انتظار القبول...':'Waiting for approval...',
    'إلغاء الطلب':'Cancel request','إضافة أو إزالة التفاعل':'Add or remove reaction','إضافة تفاعل':'Add reaction','متصل الآن':'Online now','غير متصل':'Offline',
    '💬 بدء المحادثة':'💬 Start chat','✏️ تعديل البروفايل وبانر البطاقة والحالة':'✏️ Edit profile, card banner and status','🚪 تسجيل الخروج':'🚪 Log out',
    'تعديل البروفايل وبانر البطاقة والحالة':'Edit profile, card banner and status','تسجيل الخروج':'Log out','تعديل الملف الشخصي':'Edit profile',
    'السيرة الذاتية (Bio)':'Bio','السيرة الذاتية':'Bio','حفظ':'Save','إلغاء':'Cancel','إغلاق':'Close','حذف':'Delete','تأكيد':'Confirm',
    'إضافة صديق':'Add friend','اسم المستخدم':'Username','بحث':'Search','إرسال':'Send','إنشاء':'Create','اسم المجموعة':'Group name',
    'لم يتم العثور على نتائج':'No results found','جارٍ التحميل...':'Loading...','تم':'Done','الحالة':'Status','البانر':'Banner',
    'اختر صورة':'Choose image','رفع صورة':'Upload image','تغيير الصورة':'Change image','إزالة الصديق':'Remove friend',
    'هل أنت متأكد من إزالة الصديق':'Are you sure you want to remove this friend','أنت':'You','عضو':'Member','مستخدم':'User',
    'المرفق':'Attachment','[مرفق]':'[Attachment]','[رسالة]':'[Message]','(معدلة)':'(edited)','يكتب...':'is typing...',
    'لم يتم العثور على أصدقاء':'No friends found','الطلبات':'Requests','إعدادات':'Settings','عام':'General','خصوصية':'Privacy',
    'السيرة الذاتية (Bio)':'Bio','أرسل طلب صداقة جديد':'Send a new friend request','ابدأ محادثة':'Start a conversation',
    'انقر بزر الفأرة الأيمن / ضغطة مطولة على بطاقة الصديق للخيارات · Right-click على الرسائل للرد، التعديل أو الحذف':'Right-click / long-press a friend card for options · Right-click messages to reply, edit or delete',
    'المجموعة':'Group','⚙ إدارة المجموعة':'⚙ Manage group','＋ إضافة عضو':'＋ Add member','😊 رفع إيموجي':'😊 Upload emoji',
    'اكتب رسالتك أو اختر إيموجياً من القائمة':'Type a message or choose an emoji from the picker','الرسائل':'Messages','حسابي':'My account',
    'أدخل اسم الحساب (Handle) الخاص بصديقك لإرسال الطلب.':'Enter your friend’s username (handle) to send a request.',
    'اسم الحساب (Handle)':'Username (handle)','إرسال الطلب':'Send request','إعدادات الملف الشخصي وبانر البطاقة':'Profile and card banner settings',
    'قم بتخصيص بانر البطاقة، البانر، الـ Bio (حتى 2000 حرف)، وغيرها.':'Customize your card banner, profile banner, bio (up to 2,000 characters), and more.',
    'بانر الملف الشخصي العلوي':'Top profile banner','🖼️ رفع بانر رئيسي':'🖼️ Upload main banner',
    'بانر بطاقة قائمة الأصدقاء (يظهر خلف اسمك في القائمة)':'Friends-list card banner (shown behind your name in the list)',
    '🖼️ رفع بانر البطاقة':'🖼️ Upload card banner','تغيير الصورة الشخصية':'Change profile picture',
    'اسم الحساب الأساسي (Handle - بأحرف صغيرة)':'Username (handle — lowercase)','الاسم المعروض (Display Name)':'Display name',
    'الحالة القصيرة (Status - تظهر للأصدقاء في أعلى الدردشة)':'Short status (shown to friends at the top of chat)',
    'السيرة الذاتية (Bio - حتى 2000 حرف)':'Bio (up to 2,000 characters)','حفظ التغييرات':'Save changes','متصل':'Online',
    '💬 بدء المحادثة':'💬 Start conversation','تعديل الرسالة':'Edit message','قم بتحديث محتوى الرسالة النصية.':'Update the text message content.',
    'النص الجديد':'New text','حفظ التعديل':'Save edit','💬 الرد على الرسالة (Reply)':'💬 Reply to message',
    '✏️ تعديل الرسالة':'✏️ Edit message','🗑️ حذف الرسالة':'🗑️ Delete message','👤 عرض البروفايل (Profile)':'👤 View profile',
    '🗑️ إزالة الصديق (Remove Friend)':'🗑️ Remove friend','عنوان':'Title','اختر ثيم الألوان':'Choose a color theme','تغيير سريع':'Quick change',
    'عربي':'عربي','لا توجد سيرة ذاتية.':'No bio yet.',
    'تنبيه':'Notice','حسناً':'OK','حدث خطأ ما.':'Something went wrong.','انقر لعرض بروفايل':'Click to view profile',
    'لا توجد طلبات صداقة معلقة.':'No pending friend requests.','قبول الطلب':'Accept request','رفض الطلب':'Decline request',
    'صورة مرفقة':'Attached image','صورة متحركة GIF':'Animated GIF','الصديق':'Friend','حذف الرسالة':'Delete message',
    'هل أنت متأكد من حذف هذه الرسالة؟ لا يمكن التراجع عن هذا الإجراء.':'Are you sure you want to delete this message? This action cannot be undone.',
    'تعذر حذف الرسالة':'Could not delete message','يكتب...':'is typing...','توقف':'Stop','إزالة الإيموجي':'Remove emoji',
    'إنشاء مجموعة جديدة':'Create a new group','اختر اسماً واضحاً ليظهر لجميع أعضاء المجموعة.':'Choose a clear name visible to all group members.',
    'اسم المجموعة':'Group name','مثال: Gamers':'e.g. Gamers','إنشاء المجموعة':'Create group','تعذر إنشاء المجموعة':'Could not create group',
    'إدارة إعدادات المجموعة والأعضاء.':'Manage group settings and members.','تغيير اسم المجموعة':'Rename group',
    'تعديل الاسم الظاهر لجميع الأعضاء':'Change the name shown to all members','طرد عضو':'Remove member',
    'إزالة عضو من هذه المجموعة':'Remove a member from this group','حذف المجموعة':'Delete group',
    'حذف المجموعة ومحتواها نهائياً':'Permanently delete the group and its content',
    'سيظهر الاسم الجديد لجميع أعضاء المجموعة.':'The new name will be visible to all group members.',
    'الاسم الجديد':'New name','حفظ الاسم':'Save name','تعذر تغيير الاسم':'Could not change name','لا يوجد أعضاء':'No members',
    'لا يوجد أعضاء آخرون لطردهم من هذه المجموعة.':'There are no other members to remove from this group.',
    'اختر العضو الذي تريد إزالته من المجموعة.':'Choose the member you want to remove from the group.',
    'أعضاء المجموعة':'Group members','متابعة':'Continue','تأكيد طرد العضو':'Confirm member removal',
    'طرد العضو':'Remove member','تعذر طرد العضو':'Could not remove member','حذف المجموعة نهائياً':'Permanently delete group',
    'تعذر حذف المجموعة':'Could not delete group','إضافة عضو للمجموعة':'Add member to group',
    'أدخل Handle المستخدم لإضافته، مثلاً panda_21.':'Enter the user handle to add, e.g. panda_21.',
    'Handle المستخدم':'User handle','إضافة العضو':'Add member','تمت إضافة العضو':'Member added',
    'أصبح المستخدم عضواً في المجموعة ويمكنه المشاركة في الدردشة.':'The user is now a group member and can participate in the chat.',
    'تعذرت إضافة العضو':'Could not add member','يمكنك إرسال 10 صور أو فيديوهات كحد أقصى.':'You can send up to 10 images or videos.',
    'يمكنك إرسال بحد أقصى 10 صور أو فيديوهات في المرة الواحدة.':'You can send up to 10 images or videos at a time.',
    'جاري الحفظ...':'Saving...','تم حفظ التغييرات وبانر البطاقة بنجاح! ✨':'Changes and card banner saved successfully! ✨',
    'جارٍ التحميل...':'Loading...','تعذر الاتصال بمصادر GIF.':'Could not connect to GIF sources.',
    'لا توجد نتائج 😕 جرّب كلمة أخرى':'No results 😕 Try another search','تعذر تحميل الصور المتحركة.':'Could not load GIFs.',
    'إيموجيات المجموعة':'Group emojis','مثال: panda_21':'e.g. panda_21','إرسال طلب':'Send request'
  };
  const attrMap = {
    'تغيير الثيم':'Change theme','ملفك الشخصي':'Your profile','تصغير / إظهار قائمة الأصدقاء':'Collapse / show friends list',
    'إرسال طلب صداقة':'Send friend request','العودة للقائمة':'Back to list','إلغاء الرد':'Cancel reply',
    'إدراج إيموجي':'Insert emoji','صور متحركة GIFs':'GIFs','مسح':'Clear'
  };
  const normalize = s => (s || '').replace(/\s+/g, ' ').trim();
  function applyLanguage(lang) {
    const english = lang === 'en';
    document.documentElement.lang = english ? 'en' : 'ar';
    document.documentElement.dir = english ? 'ltr' : 'rtl';
    document.body.classList.toggle('lang-en', english);
    document.body.classList.toggle('lang-ar', !english);
    document.querySelectorAll('#dropdownBioText, #friendProfileBio, .profile-bio, .bio-text').forEach(el => {
      el.dir = 'ltr'; el.style.direction = 'ltr'; el.style.textAlign = 'left'; el.style.unicodeBidi = 'plaintext';
    });
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const raw = node.nodeValue, key = normalize(raw);
      if (!key) continue;
      if (english) {
        if (translations[key]) node.nodeValue = raw.replace(key, translations[key]);
      } else {
        const reverse = Object.entries(translations).find(([, value]) => value === key);
        if (reverse) node.nodeValue = raw.replace(key, reverse[0]);
      }
    }
    document.querySelectorAll('[placeholder],[title],[aria-label]').forEach(el => {
      ['placeholder','title','aria-label'].forEach(attr => {
        const value = el.getAttribute(attr); if (!value) return;
        if (english && attrMap[normalize(value)]) el.setAttribute(attr, attrMap[normalize(value)]);
        else if (!english) { const rev = Object.entries(attrMap).find(([,v]) => v === normalize(value)); if (rev) el.setAttribute(attr, rev[0]); }
      });
    });
    const toggle = document.getElementById('languageToggle');
    if (toggle) { toggle.textContent = english ? 'عربي' : 'English'; toggle.title = english ? 'Switch to Arabic' : 'Switch to English'; }
    try { localStorage.setItem('dismod-language', lang); } catch (_) {}
  }
  const initial = (() => { try { return localStorage.getItem('dismod-language') || 'en'; } catch (_) { return 'en'; } })();
  document.addEventListener('DOMContentLoaded', () => {
    applyLanguage(initial);
    const toggle = document.getElementById('languageToggle');
    toggle?.addEventListener('click', () => applyLanguage(document.documentElement.lang === 'en' ? 'ar' : 'en'));
    // Translate newly rendered UI text as app panels and dialogs are created.
    const observer = new MutationObserver(() => {
      if (document.documentElement.lang === 'en') applyLanguage('en');
    });
    observer.observe(document.body, {childList:true, subtree:true, characterData:true});
  });
})();
