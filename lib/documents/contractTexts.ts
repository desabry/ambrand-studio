import type { TemplateKey } from "./contracts";
import type { DocLang } from "./types";

/*
 * Starting texts, not legal advice: the pages ask for a lawyer's review. A blank line separates clauses and the
 * first line of each is its title. The figures in the employment contract follow Labour Law 14 of 2025 (probation,
 * hours, leave, notice, resignation). Transfers of rights name the rights, purpose, period and place, which
 * article 149 of Law 82 of 2002 asks for. "%" is flipped next to Arabic in the PDF, so it is spelled out.
 */
const RIGHTS_AR = "النسخ والتعديل والنشر والتوزيع والعرض والإتاحة للجمهور والاستغلال التجاري بأي وسيلة";
const LAW_AR = `القانون والخلافات
يخضع هذا الاتفاق لقوانين جمهورية مصر العربية. يسعى الطرفان إلى حل أي خلاف وديًا أولًا، ثم تختص به المحاكم المصرية.`;
const LAW_EN = `Law and disputes
This agreement is governed by the laws of the Arab Republic of Egypt. The parties try to settle any dispute amicably first, after which the Egyptian courts have jurisdiction.`;
const OWNERSHIP_AR = `الملكية الفكرية
بعد سداد كامل المقابل، تنتقل إلى الطرف الثاني الحقوق المالية على التصميمات النهائية المعتمدة، وتشمل ${RIGHTS_AR}، لأغراض نشاطه، في جميع الدول، وطوال مدة الحماية القانونية. تظل الأفكار والتصميمات غير المعتمدة ملكًا للطرف الأول.`;
const OWNERSHIP_EN = `Intellectual property
Once the full fees are paid, the economic rights in the approved final designs pass to the Second Party: to copy, adapt, publish, distribute, display, make available and use them commercially by any means, for its business, in all countries, for the whole period of legal protection. Ideas and designs that were not approved stay with the First Party.`;

export const CLAUSES: Record<TemplateKey, { ar: string } & Partial<Record<DocLang, string>>> = {
  service: {
    ar: `نطاق العمل
يلتزم الطرف الأول بتنفيذ الخدمات الموضحة في الجدول أعلاه فقط. أي عمل إضافي يُتفق عليه كتابةً ويُسعَّر بشكل منفصل.

بدء العمل ومدته
تبدأ مدة التنفيذ بعد استلام الدفعة المقدمة وجميع المواد المطلوبة من الطرف الثاني. أي تأخير في إرسال المواد أو الرد على التصميمات يُضاف إلى المدة.

المقابل والسداد
يسدد الطرف الثاني المقابل حسب المبلغ والدفعات الموضحة أعلاه. للطرف الأول إيقاف العمل إذا تأخر سداد أي دفعة، حتى يتم السداد.

التعديلات
يشمل المقابل جولتين من التعديلات لكل بند. تُحسب الجولات الإضافية، وأي تغيير في الفكرة بعد اعتمادها، بشكل منفصل.

المواد المقدمة من الطرف الثاني
الطرف الثاني مسؤول عن صحة النصوص والبيانات والصور التي يقدمها، وعن حقه في استخدامها.

${OWNERSHIP_AR}

عرض العمل
للطرف الأول عرض العمل النهائي ضمن أعماله بعد نشره أو تسليمه، ما لم يطلب الطرف الثاني غير ذلك كتابةً.

السرية
يحافظ كل طرف على سرية معلومات الطرف الآخر، ولا يشاركها إلا لغرض تنفيذ هذا العقد.

الإلغاء
لأي طرف إنهاء العقد بإخطار مكتوب. يسدد الطرف الثاني مقابل ما تم تنفيذه حتى تاريخ الإخطار، ولا تُرد الدفعة المقدمة إذا بدأ العمل.

${LAW_AR}`,
    en: `Scope of work
The First Party delivers only the services listed in the table above. Any extra work is agreed in writing and priced separately.

Start and duration
The work period starts once the deposit and all required materials from the Second Party are received. Delays in sending materials or feedback are added to it.

Fees and payment
The Second Party pays the fees as stated above. The First Party may pause the work while any payment is late.

Changes
The fees include two rounds of changes for each item. Further rounds, and any change of direction after approval, are priced separately.

Materials from the Second Party
The Second Party is responsible for the accuracy of the texts, data and images it provides, and for its right to use them.

${OWNERSHIP_EN}

Showing the work
The First Party may show the final work in its portfolio after it is published or delivered, unless the Second Party asks otherwise in writing.

Confidentiality
Each party keeps the other's information confidential and shares it only as needed to carry out this contract.

Cancellation
Either party may end this contract by written notice. The Second Party pays for the work done up to the date of the notice, and the deposit is not refunded once work has started.

${LAW_EN}`,
  },
  retainer: {
    ar: `الخدمات الشهرية
ينفذ الطرف الأول كل شهر الخدمات الموضحة أعلاه بالأعداد المذكورة. أي عمل زائد يُتفق عليه كتابةً ويُسعَّر بشكل منفصل، ولا تُرحَّل الأعداد غير المستخدمة إلى الشهر التالي ما لم يُتفق على غير ذلك.

المدة والتجديد
يسري العقد من تاريخ البداية إلى تاريخ الانتهاء الموضحين أعلاه، ويُجدَّد باتفاق مكتوب بين الطرفين. إذا لم يُذكر تاريخ انتهاء، يستمر العقد شهرًا بشهر.

المقابل والسداد
يسدد الطرف الثاني المقابل الشهري في الموعد الموضح أعلاه. للطرف الأول إيقاف العمل إذا تأخر السداد، حتى يتم السداد. لا يشمل المقابل ميزانية الإعلانات أو الطباعة أو الاشتراكات المدفوعة.

المواد والاعتماد
يرسل الطرف الثاني المعلومات والصور المطلوبة، ويرد على الأعمال المرسلة للاعتماد خلال ثلاثة أيام عمل. يُعدَّل موعد النشر بقدر أي تأخير منه.

التعديلات
يشمل المقابل جولة تعديلات واحدة لكل تصميم أو نص.

الحسابات
تظل حسابات الطرف الثاني وبيانات الدخول ملكًا له. يستخدمها الطرف الأول لتنفيذ هذا العقد فقط، ويتوقف عن استخدامها عند انتهائه.

${OWNERSHIP_AR.replace("بعد سداد كامل المقابل", "بعد سداد مقابل الشهر")}

السرية
يحافظ كل طرف على سرية معلومات الطرف الآخر أثناء العقد وبعد انتهائه.

إنهاء العقد
لأي طرف إنهاء العقد بإخطار مكتوب قبل الإنهاء بثلاثين يومًا، مع سداد مقابل المدة حتى تاريخ الانتهاء.

${LAW_AR}`,
    en: `Monthly services
Each month the First Party delivers the services and quantities listed above. Extra work is agreed in writing and priced separately. Unused quantities do not move to the next month unless both parties agree.

Period and renewal
The contract runs between the start and end dates above and is renewed by written agreement. If no end date is given, it continues month by month.

Fees and payment
The Second Party pays the monthly fee on the day stated above. The First Party may pause the work while a payment is late. The fee does not include advertising budgets, printing or paid subscriptions.

Materials and approval
The Second Party sends the information and images needed, and answers work sent for approval within three working days. Publishing dates move by the length of any delay on its side.

Changes
The fee includes one round of changes for each design or text.

Accounts
The Second Party's accounts and sign-in details remain its own. The First Party uses them only to carry out this contract and stops when it ends.

${OWNERSHIP_EN.replace("Once the full fees are paid", "Once the month's fee is paid")}

Confidentiality
Each party keeps the other's information confidential during the contract and after it ends.

Ending the contract
Either party may end the contract with thirty days' written notice. Fees are due up to the end date.

${LAW_EN}`,
  },
  client_nda: {
    ar: `المعلومات السرية
هي كل معلومة أو ملف أو تصميم أو بيانات مالية أو تجارية يقدمها أي طرف للآخر من أجل الغرض الموضح أعلاه، سواء كانت مكتوبة أو شفهية، ما لم تكن معلنة للجمهور.

الالتزام
يستخدم كل طرف المعلومات السرية للغرض الموضح أعلاه فقط، ويحفظها بعناية، ولا يطلع عليها إلا من يحتاجها من فريقه لتنفيذ هذا الغرض، بشرط التزامه بنفس السرية.

الاستثناءات
لا تشمل السرية ما كان معروفًا للطرف المستلم قبل استلامه، أو ما أصبح معلنًا دون خطأ منه، أو ما طلبته جهة رسمية بموجب القانون بعد إخطار الطرف الآخر متى أمكن.

إعادة المعلومات
عند طلب أي طرف كتابةً، يعيد الطرف الآخر الملفات والنسخ أو يحذفها ويؤكد ذلك كتابةً.

الملكية
لا تنقل هذه الاتفاقية أي حق ملكية في المعلومات أو التصميمات، ولا تُلزم أي طرف بإبرام عقد آخر.

المدة
تسري الاتفاقية من تاريخها، ويستمر الالتزام بالسرية طوال المدة الموضحة أعلاه.

المخالفة
للطرف المتضرر المطالبة بالتعويض عن الضرر الناتج عن أي إفشاء مخالف لهذه الاتفاقية.

${LAW_AR}`,
    en: `Confidential information
Any information, file, design, or financial or business data that one party gives the other for the purpose above, written or spoken, unless it is already public.

Duty
Each party uses the confidential information only for the purpose above, keeps it with care, and shares it only with members of its team who need it for that purpose and are bound by the same duty.

Exceptions
Confidentiality does not cover what the receiving party already knew, what became public through no fault of its own, or what an authority requires by law, after telling the other party where possible.

Returning information
When either party asks in writing, the other returns or deletes the files and copies and confirms it in writing.

Ownership
This agreement transfers no ownership of any information or design, and does not oblige either party to enter another contract.

Period
The agreement takes effect on its date, and the duty of confidentiality lasts for the period stated above.

Breach
The harmed party may claim compensation for damage caused by any disclosure that breaches this agreement.

${LAW_EN}`,
  },
  handover: {
    ar: `التسليم
سلّم الطرف الأول إلى الطرف الثاني الأعمال الموضحة أعلاه في تاريخ هذا المحضر، وأقر الطرف الثاني باستلامها.

الاعتماد
راجع الطرف الثاني الأعمال المسلَّمة واعتمدها بشكلها النهائي. أي تعديل بعد هذا التاريخ يُعد عملًا جديدًا يُسعَّر بشكل منفصل.

الملاحظات
للطرف الثاني إبلاغ الطرف الأول كتابةً بأي ملف ناقص أو به خطأ تقني خلال سبعة أيام، ويصححه الطرف الأول دون مقابل.

${OWNERSHIP_AR}

حفظ الملفات
الطرف الثاني مسؤول عن حفظ نسخة من الملفات المسلَّمة.

المبالغ المتبقية
لا يُعد هذا المحضر إقرارًا بسداد أي مبلغ متبقٍ بموجب العقد أو الفواتير.`,
    en: `Delivery
The First Party delivered the work listed above to the Second Party on the date of this record, and the Second Party confirms receiving it.

Approval
The Second Party has reviewed the delivered work and approved it as final. Any change after this date is new work, priced separately.

Notes
The Second Party may report a missing file or a technical fault in writing within seven days, and the First Party corrects it free of charge.

${OWNERSHIP_EN}

Keeping the files
The Second Party is responsible for keeping a copy of the delivered files.

Amounts still due
This record does not confirm payment of any amount still due under the contract or its invoices.`,
  },
  employment: {
    ar: `طبيعة العمل
يعمل الطرف الثاني لدى الطرف الأول في الوظيفة الموضحة أعلاه وتحت إشرافه، ويؤدي المهام المرتبطة بها.

مدة العقد
يسري العقد من تاريخ البداية الموضح أعلاه. إذا لم يُذكر تاريخ انتهاء، فالعقد غير محدد المدة.

فترة الاختبار
يخضع الطرف الثاني لفترة اختبار مدتها ثلاثة أشهر من تاريخ استلام العمل، ولا يجوز مدها أو تكرارها.

ساعات العمل والراحة
يعمل الطرف الثاني في المواعيد الموضحة أعلاه، بما لا يزيد على ثماني ساعات عمل فعلية في اليوم أو ثمانٍ وأربعين ساعة في الأسبوع، دون احتساب فترات الراحة. وله راحة أسبوعية مدفوعة الأجر لا تقل عن أربع وعشرين ساعة متصلة. يُحسب العمل الإضافي وأجره وفق قانون العمل.

الأجر
يصرف الطرف الأول الأجر في الموعد وبالطريقة الموضحين أعلاه، بعد خصم حصة الطرف الثاني في التأمينات الاجتماعية والضرائب المقررة قانونًا. ويستحق الطرف الثاني العلاوة السنوية وفق القانون.

التأمينات الاجتماعية
يسجل الطرف الأول الطرف الثاني في التأمينات الاجتماعية من تاريخ استلام العمل، وفق القانون رقم 148 لسنة 2019.

الإجازات
الإجازة السنوية بأجر كامل خمسة عشر يومًا في السنة الأولى، وواحد وعشرون يومًا من السنة الثانية، وتزيد في الحالات التي حددها القانون. وتُطبق أحكام القانون على الإجازات الأخرى والعطلات الرسمية.

واجبات الطرف الثاني
يؤدي عمله بعناية، ويحافظ على ما يتسلمه من أجهزة وملفات ويعيدها عند انتهاء العمل، ويلتزم بتعليمات العمل.

السرية
لا يفشي الطرف الثاني أسرار العمل أو بيانات العملاء أو الملفات أو كلمات المرور، أثناء العمل وبعد انتهائه.

الملكية الفكرية
يتنازل الطرف الثاني للطرف الأول عن الحقوق المالية على الأعمال التي ينفذها ضمن وظيفته بموجب هذا العقد، وتشمل ${RIGHTS_AR}، لأغراض نشاط الطرف الأول وعملائه، في جميع الدول، وطوال مدة الحماية القانونية. للطرف الثاني عرض الأعمال المنشورة ضمن أعماله الشخصية بعد موافقة مكتوبة.

انتهاء العقد
لأي طرف إنهاء العقد غير محدد المدة بإخطار مكتوب قبل الإنهاء بثلاثة أشهر، في الحالات وبالضوابط التي حددها قانون العمل. تُقدَّم الاستقالة كتابةً وتُعتمد من الجهة الإدارية المختصة. عند انتهاء العمل، يصرف الطرف الأول الأجر المستحق ومقابل رصيد الإجازات، ويسلم الطرف الثاني شهادة خبرة.

القانون
يخضع هذا العقد لقانون العمل رقم 14 لسنة 2025. إذا تعارض أي بند مع القانون، يُطبق الحكم الأفضل للطرف الثاني. وتختص المحاكم المصرية بأي خلاف.`,
  },
  freelance: {
    ar: `نطاق العمل
ينفذ الطرف الثاني العمل الموضح أعلاه ويسلمه في الموعد المذكور. أي عمل إضافي يُتفق عليه كتابةً قبل تنفيذه.

طبيعة العلاقة
ينفذ الطرف الثاني العمل باستقلال، وبأدواته، وفي الأوقات التي يحددها، وله العمل مع آخرين. لا ينشئ هذا العقد علاقة عمل بين الطرفين، والطرف الثاني مسؤول عن تأميناته وضرائبه.

المقابل
يسدد الطرف الأول المقابل بالطريقة الموضحة أعلاه بعد اعتماد العمل، مع خصم أي ضريبة يلزم القانون بخصمها عند السداد وتسليم ما يثبت ذلك.

التعديلات
يشمل المقابل جولتين من التعديلات ضمن نطاق العمل المتفق عليه.

أصالة العمل
يضمن الطرف الثاني أن العمل من تنفيذه، وأن أي صور أو خطوط أو عناصر من مصدر آخر مرخصة للاستخدام التجاري، ويسلم ما يثبت الترخيص عند الطلب.

الملكية الفكرية
بعد سداد المقابل، يتنازل الطرف الثاني للطرف الأول عن الحقوق المالية على العمل المسلَّم، وتشمل ${RIGHTS_AR}، لأغراض نشاط الطرف الأول وعملائه، في جميع الدول، وطوال مدة الحماية القانونية. ويسلم الملفات المفتوحة مع الملفات النهائية.

عرض العمل
للطرف الثاني عرض العمل ضمن أعماله بعد نشره، وبعد موافقة مكتوبة من الطرف الأول.

السرية
لا يفشي الطرف الثاني معلومات الطرف الأول أو عملائه، أثناء تنفيذ العمل وبعده.

التواصل مع العميل
يتواصل الطرف الثاني مع عميل المشروع من خلال الطرف الأول، ولا يتفق معه مباشرةً على عمل ضمن هذا المشروع أثناء تنفيذه.

التأخير والإلغاء
يبلغ الطرف الثاني الطرف الأول فورًا بأي تأخير متوقع. لأي طرف إنهاء العقد بإخطار مكتوب، ويُسدد مقابل ما نُفذ واعتُمد حتى تاريخ الإخطار.

${LAW_AR}`,
  },
  training: {
    ar: `الغرض
يتيح الطرف الأول للطرف الثاني تدريبًا عمليًا في المجال الموضح أعلاه، بهدف التعلم واكتساب الخبرة.

المدة والمواعيد
يبدأ التدريب وينتهي في التاريخين الموضحين أعلاه، وبالمواعيد المتفق عليها. ينتهي الاتفاق بانتهاء المدة، ولا يُجدَّد إلا كتابةً.

الإشراف
يتابع المشرف المذكور أعلاه المتدرب ويقدم له ملاحظات منتظمة. لا يحل المتدرب محل موظف، ولا يُكلَّف بعمل خارج مجال التدريب.

المكافأة
إذا ذُكرت مكافأة أعلاه، يصرفها الطرف الأول في نهاية كل شهر. لا يُعد هذا الاتفاق عقد عمل، ولا يُلزم أي طرف بالتوظيف بعد انتهائه.

التزامات المتدرب
يلتزم بالمواعيد وتعليمات المكان، ويحافظ على ما يتسلمه من أجهزة وملفات ويعيدها عند انتهاء التدريب.

السرية
لا يفشي المتدرب معلومات الطرف الأول أو عملائه، ولا ينسخ ملفات العمل، أثناء التدريب وبعده.

الملكية الفكرية
إذا استُخدم عمل نفذه المتدرب ضمن مشروع للطرف الأول، يتنازل له عن الحقوق المالية على هذا العمل، وتشمل ${RIGHTS_AR}، لأغراض نشاط الطرف الأول وعملائه، في جميع الدول، وطوال مدة الحماية القانونية. للمتدرب عرض العمل ضمن أعماله بعد موافقة مكتوبة.

الشهادة
يسلم الطرف الأول المتدرب شهادة بمدة التدريب ومجاله عند إتمامه.

إنهاء التدريب
لأي طرف إنهاء التدريب بإخطار مكتوب قبل الإنهاء بأسبوع.

${LAW_AR}`,
  },
  staff_nda: {
    ar: `المعلومات السرية
هي بيانات عملاء الطرف الأول ومشروعاتهم وملفاتهم، والأسعار والعقود وكلمات المرور وطرق العمل، وكل ما لم يُعلن للجمهور.

الالتزام
يستخدم الطرف الثاني هذه المعلومات لأداء عمله فقط، ولا يشاركها أو ينشرها أو يحتفظ بنسخة منها على أجهزته أو حساباته الخاصة إلا بإذن مكتوب.

الأعمال غير المنشورة
لا يعرض الطرف الثاني أي تصميم أو صورة أو فكرة لعميل على حساباته أو ضمن أعماله قبل نشرها رسميًا وبعد موافقة مكتوبة من الطرف الأول.

الملكية الفكرية
يتنازل الطرف الثاني للطرف الأول عن الحقوق المالية على الأعمال التي ينفذها ضمن العمل المكلف به، وتشمل ${RIGHTS_AR}، لأغراض نشاط الطرف الأول وعملائه، في جميع الدول، وطوال مدة الحماية القانونية.

إعادة الملفات
عند انتهاء العمل، يعيد الطرف الثاني الأجهزة والملفات، ويحذف أي نسخ لديه، ويسلم بيانات الدخول إلى الحسابات.

المدة
يبدأ الالتزام من تاريخ هذا الإقرار، ويستمر طوال المدة الموضحة أعلاه.

المخالفة
للطرف الأول المطالبة بالتعويض عن الضرر الناتج عن أي إفشاء مخالف لهذا الإقرار.

${LAW_AR}`,
  },
};
