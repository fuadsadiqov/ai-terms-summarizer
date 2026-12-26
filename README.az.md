# AI Terms Summarizer

**İstifadə şərtlərini, istifadəçi razılaşmalarını, lisenziyaları və məxfilik siyasətlərini AI ilə xülasə edən və "Qəbul edirəm" düyməsindən əvvəl bilməli olduğunuz yerləri göstərən Chrome extension.**

[English](README.md)

İstifadəçi razılaşmasını demək olar heç kim oxumur. Bu extension onu səhifədə özü tapır, seçdiyiniz AI modelinə bütöv oxutdurur və sizə qısasını göstərir: nəyə razılıq verirsiniz, nə sizə pula, məlumata və ya hüquqa başa gələ bilər və hər məqam mətnin harasından götürülüb.

<p align="center"><img src="docs/preview.png" width="380" alt="Xülasə paneli: qısa xülasə, diqqət ediləcək iki məqam və mətndən sitatlar"></p>
<p align="center"><sub>Uydurma razılaşma ilə xülasə paneli. Azərbaycan dilini ayarlarda seçə bilərsiniz.</sub></p>

## Nə edir

- **Razılaşmanı özü tapır.** Bütöv səhifələri, bölmələri, açılan pəncərələri və mətn qutularını, həmçinin qeydiyyat formasında "qəbul edirəm" yanındakı keçidləri.
- **Qısa izah edir.** Bir neçə sadə cümlə, sonra **Diqqət edin** (avtomatik yenilənmə, arbitraj, məlumatların paylaşılması, məzmununuza hüquqlar) və **Bilmək yaxşıdır**.
- **Sübutunu göstərir.** Hər məqamın yanında sitat var. Extension sitatın həqiqətən mətndə olduğunu yoxlayır, tapmasa, bunu yazır.
- **İşlətdiyiniz AI ilə işləyir.** OpenAI, Claude, Google Gemini, OpenRouter və ya OpenAI formatını qəbul edən istənilən xidmət, o cümlədən öz kompüterinizdəki model.
- **Sizin dilinizdə yazır.** Razılaşma hansı dildə olursa olsun, xülasə Azərbaycan, ingilis, türk, rus, alman, fransız və ya ispan dilində olur.
- **Serveri və izləməsi yoxdur.** Mətn brauzerinizdən birbaşa seçdiyiniz provayderə gedir.

## Quraşdırma

Extension Chrome Web Store-da yoxdur, ona görə onu bu repodan yükləyirsiniz. Chrome 116 və ya daha yenisi lazımdır. Edge, Brave və digər Chromium brauzerlərində də eyni cür işləməlidir.

1. Bu səhifədə **Code**, sonra **Download ZIP** düyməsini basın və faylı açın. Və ya reponu `git clone` ilə yükləyin.
2. Chrome-da `chrome://extensions` ünvanını açın.
3. Yuxarı sağ küncdə **Developer mode**-u yandırın.
4. **Load unpacked** düyməsini basıb açdığınız qovluğun içindəki **`extension`** qovluğunu seçin.
5. Ayarlar səhifəsi açılacaq. AI provayderinizi orada, aşağıda yazıldığı kimi qoşun.

Qovluğu yerində saxlayın, çünki Chrome extension-ı oradan işlədir. Əvvəldən açıq olan səhifələri yeniləyin.

## API açarını əlavə edin

Ayarlarda provayder seçin, açarı yapışdırın və **Yadda saxla və yoxla** düyməsini basın. Yoxlama pulsuzdur.

| Provayder | Açarı haradan almaq olar | Model sahəsi boş qalsa, işləyən model |
| --- | --- | --- |
| OpenAI | [platform.openai.com/api-keys](https://platform.openai.com/api-keys) | `gpt-6.2-sol` |
| Claude (Anthropic) | [platform.claude.com/keys/api-keys](https://platform.claude.com/keys/api-keys) | `claude-opus-5-6` |
| Google Gemini | [aistudio.google.com/apikey](https://aistudio.google.com/apikey) | `gemini-3.8-flash` |
| OpenRouter | [openrouter.ai/settings/keys](https://openrouter.ai/settings/keys) | `openrouter/auto` |
| Başqa | Öz provayderinizdən, lokal server üçün lazım deyil | Özünüz yazırsınız |

**Başqa** seçimi OpenAI-ın Chat Completions formatını qəbul edən istənilən xidmətlə işləyir: DeepSeek, Mistral, Groq, LM Studio və ya Ollama. Onun base URL-ini yazın, məsələn, Ollama üçün `http://localhost:11434/v1`. Ollama həm də extension-lardan gələn sorğulara icazə verməlidir: onu `OLLAMA_ORIGINS=chrome-extension://*` ilə işə salın.

API açarı ChatGPT, Claude və ya Gemini abunəsindən ayrıdır və istifadəsinin pulunu provayder sizdən alır. 2026-cı ilin dekabr qiymətləri ilə 8000 sözlük adi razılaşma OpenAI, Claude və Gemini-nin yuxarıdakı modelləri ilə təxminən 5-10 ABŞ sentinə, kiçik modellə isə xeyli ucuz başa gəlir. Bu, təxmindir, dəqiqini provayderinizin istifadə səhifəsində görün.

## İstifadə

- **Razılaşma tapılanda** səhifənin küncündə kiçik düymə çıxır. **Xülasə et** düyməsini basın. Bir neçə sənəd varsa, məsələn, şərtlər və məxfilik siyasəti, birini seçin.
- **Düymə çıxmasa**, brauzerin yuxarısındakı extension ikonunu basın. Oradan səhifəni yenə də xülasə edə bilərsiniz.
- **Ayarlarda** dili dəyişmək, düyməni gizlətmək və ya razılaşma səhifələrini avtomatik xülasə etdirmək olar. Avtomatik rejim əvvəlcə sönülüdür, çünki hər xülasənin pulu sizin açarınızdan çıxır.

Brauzer açıq qaldıqca eyni razılaşma ikinci dəfə göndərilmir.

## Məxfilik

- Razılaşmalar sizin kompüterinizdə axtarılır. Siz saytları gəzəndə heç nə göndərilmir.
- Xülasə istəyəndə həmin razılaşmanın mətni və başlığı seçdiyiniz AI provayderinə göndərilir. Səhifənin ünvanı, cookie-lər və digər məlumatlarınız göndərilmir. Provayder mətnlə öz şərtlərinə görə davranır. Məsələn, Google yazır ki, pulsuz Gemini açarı ilə göndərilən məzmun onun məhsullarını yaxşılaşdırmaq üçün istifadə oluna bilər.
- Razılaşma keçidin arxasındadırsa, extension həmin keçidi cookie-lərinizsiz, arxa fonda açır.
- API açarınız brauzer profilinizdə şifrələnmədən saxlanır, saytlar onu görə bilmir və yalnız provayderinizə göndərilir.
- Chrome xəbərdarlıq edir ki, extension bütün saytlardakı məlumatları oxuya və dəyişə bilər. Bu icazə razılaşmaları istənilən səhifədə axtarmaq və keçidləri açmaq üçün lazımdır.

## Məhdudiyyətlər

- AI mətni səhv başa düşə və ya nəyisə buraxa bilər. Xülasə nəyi diqqətlə oxumalı olduğunuzu seçməyə kömək edir, hüquqi məsləhət deyil.
- PDF razılaşmalar və səhifəyə yerləşdirilmiş çərçivələrin (iframe) içindəkilər hələ oxunmur.
- Bəzi saytlar keçiddəki razılaşmanı JavaScript ilə qurur. Onda extension onu ayrıca səhifədə açıb düyməni orada basmağınızı istəyir.
- 600 000 simvoldan uzun mətn kəsilir və panel nə qədərinin oxunduğunu yazır.
- Avtomatik axtarış Azərbaycan, ingilis, türk, rus, alman, fransız və ispan dillərini tanıyır. Başqa dillər üçün extension ikonunu işlədin.

## Kodla işləmək

Extension sadə JavaScript-dir, yığma mərhələsi və əlavə kitabxanası yoxdur. Dəyişiklikdən sonra `chrome://extensions` səhifəsində yeniləmə oxunu basın.

```sh
npm install   # yalnız testlər və tip yoxlaması üçün
npm test
npm run check
```

Qovluqların izahı və yeni provayder əlavə etmək qaydası [ingiliscə README-dədir](README.md#development).
